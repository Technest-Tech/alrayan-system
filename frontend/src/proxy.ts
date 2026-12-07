import { NextResponse, type NextRequest } from 'next/server'
import {
  LOCALE_COOKIE,
  LOCALE_COOKIE_MAX_AGE,
  LOCALE_HEADER,
  defaultLocale,
  isLocale,
  unprefixedLocale,
  type Locale,
} from '@/i18n/config'
import { isBlockedCountry, isBot } from '@/i18n/negotiate'

// Next 16 renamed the `middleware` convention to `proxy`. This file also owns
// locale routing for the public marketing site: French lives under a `/fr`
// prefix, English stays unprefixed. The `/fr` prefix is stripped and the target
// route is served with an `x-locale` request header that server code reads
// (see src/i18n/getLocale.ts).
//
// Language is resolved in this order, first hit wins:
//   1. the `/fr` prefix — always French;
//   2. the language cookie — what the visitor last browsed in or picked with
//      the switcher;
//   3. the default language — French, whatever their country or browser says.
// A visitor who lands on an un-prefixed URL without having chosen English is
// redirected to its French twin, so the address bar always agrees with the page.

const APP_HOST = process.env.NEXT_PUBLIC_APP_HOST!   // app.azharyfr.com OR app.localhost:3000
const SITE_HOST = process.env.NEXT_PUBLIC_SITE_HOST! // alrayan-academy.com OR localhost:3000

function isAppHost(host: string) {
  return (
    host === APP_HOST ||
    host === `app-staging.${SITE_HOST}` ||
    host.startsWith('app.localhost')
  )
}

const MARKETING_PATHS = [
  '/about', '/courses', '/pricing', '/faq', '/contact', '/blog', '/countries',
  '/privacy', '/terms', '/legal-notice', '/join-us',
]

const SYSTEM_PATHS = [
  '/dashboard', '/students', '/teachers', '/leads',
  '/calendar', '/payments', '/quality',
  '/billing', '/payroll', '/accounting', '/certificates',
  '/notifications', '/whatsapp-groups', '/whatsapp', '/settings', '/audit-log',
  '/users', '/teacher', '/analytics', '/salary-tiers', '/site',
]

/** Forward the request to `pathname`, tagging it with the active locale. */
function serve(req: NextRequest, pathname: string, locale: Locale, mode: 'next' | 'rewrite') {
  const headers = new Headers(req.headers)
  headers.set(LOCALE_HEADER, locale)
  if (mode === 'next' && pathname === req.nextUrl.pathname) {
    return NextResponse.next({ request: { headers } })
  }
  const url = req.nextUrl.clone()
  url.pathname = pathname
  return NextResponse.rewrite(url, { request: { headers } })
}

/**
 * Persist the active language, but only when it actually changed — an
 * unnecessary `Set-Cookie` on every page view would keep the CDN from caching
 * responses that are otherwise identical for everyone.
 *
 * Readable by the browser on purpose: the switcher writes it before navigating
 * so that leaving French is not undone on the next request.
 */
function remember<T extends NextResponse>(res: T, locale: Locale, current: Locale | null): T {
  if (current === locale) return res
  res.cookies.set(LOCALE_COOKIE, locale, {
    path: '/',
    maxAge: LOCALE_COOKIE_MAX_AGE,
    sameSite: 'lax',
    httpOnly: false,
  })
  return res
}

const BLOCKED_PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Not available</title></head>
<body style="font-family:system-ui,sans-serif;text-align:center;padding:4rem 1rem;color:#0b1f3a">
<p>This website is not available in your country.</p>
<p lang="ar" dir="rtl">هذا الموقع غير متاح في بلدك.</p>
</body></html>`

/** `/sitemap.xml`, `/robots.txt`, `/og-default.jpg` — never language-routed. */
function isFile(path: string) {
  return path.slice(path.lastIndexOf('/')).includes('.')
}

export function proxy(req: NextRequest) {
  const host = req.headers.get('host') ?? ''
  const { pathname } = req.nextUrl

  if (pathname.startsWith('/api/') || pathname.startsWith('/_next/')) {
    return NextResponse.next()
  }

  const matchesPath = (list: string[], path: string) =>
    list.some(p => path === p || path.startsWith(p + '/'))

  if (isAppHost(host)) {
    // The app host is the admin console — English only, no marketing site.
    if (pathname === '/' || matchesPath(MARKETING_PATHS, pathname)) {
      return NextResponse.redirect(new URL('/login', req.url))
    }
    return serve(req, pathname, 'en', 'next')
  }

  // ── Public marketing site (site host) ──
  if (isBlockedCountry(req.headers)) {
    return new NextResponse(BLOCKED_PAGE, {
      status: 403,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    })
  }

  // Resolve locale from the `/fr` prefix, then run the rest of the routing on
  // the un-prefixed path.
  const stored = req.cookies.get(LOCALE_COOKIE)?.value
  const chosen = isLocale(stored) ? stored : null

  let locale: Locale = unprefixedLocale
  let basePath = pathname
  let prefixed = false
  if (pathname === '/fr' || pathname.startsWith('/fr/')) {
    locale = 'fr'
    prefixed = true
    basePath = pathname.slice(3) || '/' // drop '/fr'
    if (!basePath.startsWith('/')) basePath = '/' + basePath
  }

  // System paths are not part of the public site — hide them behind the 404.
  if (matchesPath(SYSTEM_PATHS, basePath)) {
    return serve(req, '/not-found', locale, 'rewrite')
  }

  // An un-prefixed URL is English only for a visitor who chose English; everyone
  // else goes to the French twin. Crawlers and static files are left alone: both
  // languages must stay reachable at their own URL for the hreflang pair in
  // src/lib/seo.ts to hold.
  if (!prefixed) {
    if (isFile(basePath) || isBot(req.headers.get('user-agent'))) {
      return serve(req, basePath, locale, 'next')
    }

    const preferred = chosen ?? defaultLocale
    if (preferred === 'fr') {
      const url = req.nextUrl.clone()
      url.pathname = basePath === '/' ? '/fr' : `/fr${basePath}`
      const res = remember(NextResponse.redirect(url, 307), 'fr', chosen)
      // Keep this hop out of every cache in front of us: it is decided per
      // visitor, from their cookie.
      res.headers.set('Cache-Control', 'no-store')
      return res
    }
    locale = preferred
  }

  return remember(serve(req, basePath, locale, 'next'), locale, chosen)
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|images|logo).*)'],
}
