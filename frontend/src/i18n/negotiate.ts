// Request inspection for the public marketing site: which country a visitor is
// in (for the Egypt block) and whether the request comes from a crawler.

/**
 * Country headers, in the order they are trusted. Mirrors the list in
 * App\Services\Site\VisitRecorder so both ends read the same signal.
 */
const COUNTRY_HEADERS = ['cf-ipcountry', 'x-vercel-ip-country', 'x-country-code'] as const

/** Read the visitor's country from whichever CDN header is present. */
export function countryFrom(headers: Headers): string | null {
  for (const name of COUNTRY_HEADERS) {
    const value = headers.get(name)?.trim().toUpperCase()
    // Cloudflare answers "XX" when it cannot place the address, and "T1" for Tor.
    if (value && value.length === 2 && /^[A-Z]{2}$/.test(value) && value !== 'XX') {
      return value
    }
  }
  return null
}

/** Countries the public site is not served in. The admin console is unaffected. */
const BLOCKED_COUNTRIES = new Set(['EG'])

/** False when the country is unknown, so a missing header never takes the site down. */
export function isBlockedCountry(headers: Headers): boolean {
  const country = countryFrom(headers)
  return !!country && BLOCKED_COUNTRIES.has(country)
}

/**
 * Crawlers and link previewers are never redirected to the default language:
 * each language has to stay reachable at its own stable URL for the hreflang
 * pair in src/lib/seo.ts to mean anything. Googlebot must still see the English
 * site at the English URL.
 */
const BOT_AGENT =
  /bot|crawler|spider|crawling|slurp|bingpreview|facebookexternalhit|whatsapp|telegram|discord|embedly|preview|lighthouse|pingdom|headlesschrome/i

export function isBot(userAgent: string | null): boolean {
  return !!userAgent && BOT_AGENT.test(userAgent)
}
