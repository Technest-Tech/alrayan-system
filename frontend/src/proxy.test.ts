import { beforeAll, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { LOCALE_COOKIE } from '@/i18n/config'

const SITE = 'azharyfr.test'
const APP = 'system.azharyfr.test'

let proxy: typeof import('./proxy').proxy

beforeAll(async () => {
  // The proxy reads these once, when the module loads.
  vi.stubEnv('NEXT_PUBLIC_SITE_HOST', SITE)
  vi.stubEnv('NEXT_PUBLIC_APP_HOST', APP)
  proxy = (await import('./proxy')).proxy
})

function visit(path: string, headers: Record<string, string> = {}, host = SITE) {
  return proxy(new NextRequest(`https://${host}${path}`, { headers: { host, ...headers } }))
}

describe('Egypt block', () => {
  it('refuses the public site, including the French pages', () => {
    expect(visit('/', { 'x-country-code': 'EG' }).status).toBe(403)
    expect(visit('/fr/courses', { 'x-country-code': 'EG' }).status).toBe(403)
  })

  it('leaves the admin console open', () => {
    expect(visit('/login', { 'x-country-code': 'EG' }, APP).status).toBe(200)
  })

  it('serves the site when the country is unknown', () => {
    expect(visit('/fr').status).toBe(200)
  })
})

describe('French by default', () => {
  it('sends a first visit to the French twin of the URL, whatever the country or browser', () => {
    const res = visit('/courses', { 'x-country-code': 'US', 'accept-language': 'en-US' })
    expect(res.status).toBe(307)
    expect(new URL(res.headers.get('location')!).pathname).toBe('/fr/courses')
    expect(res.cookies.get(LOCALE_COOKIE)?.value).toBe('fr')
  })

  it('serves the French pages directly', () => {
    expect(visit('/fr/courses').status).toBe(200)
  })

  it('respects a visitor who picked English', () => {
    const res = visit('/courses', { cookie: `${LOCALE_COOKIE}=en` })
    expect(res.status).toBe(200)
    expect(res.headers.get('location')).toBeNull()
  })

  it('ignores the old cookie, which also held detected English', () => {
    expect(visit('/courses', { cookie: 'azhary.locale=en' }).status).toBe(307)
  })

  it('lets crawlers read the English page at its own URL', () => {
    const res = visit('/courses', { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' })
    expect(res.status).toBe(200)
    expect(res.headers.get('location')).toBeNull()
  })
})
