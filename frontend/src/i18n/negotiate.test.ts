import { describe, it, expect } from 'vitest'
import { countryFrom, isBlockedCountry, isBot } from './negotiate'

const headers = (init: Record<string, string>) => new Headers(init)

describe('countryFrom', () => {
  it('reads the Cloudflare header the site sits behind', () => {
    expect(countryFrom(headers({ 'cf-ipcountry': 'FR' }))).toBe('FR')
  })

  it('accepts the other CDN spellings and normalizes case', () => {
    expect(countryFrom(headers({ 'x-vercel-ip-country': 'ma' }))).toBe('MA')
    expect(countryFrom(headers({ 'x-country-code': 'us' }))).toBe('US')
  })

  it('ignores the placeholders a CDN sends when it cannot place the address', () => {
    expect(countryFrom(headers({ 'cf-ipcountry': 'XX' }))).toBeNull()
    expect(countryFrom(headers({ 'cf-ipcountry': 'T1' }))).toBeNull() // Tor
    expect(countryFrom(headers({ 'cf-ipcountry': 'FRA' }))).toBeNull()
  })

  it('is null when no CDN sits in front (local development)', () => {
    expect(countryFrom(headers({}))).toBeNull()
  })
})

describe('isBlockedCountry', () => {
  it('blocks Egypt from any country header', () => {
    expect(isBlockedCountry(headers({ 'x-country-code': 'EG' }))).toBe(true)
    expect(isBlockedCountry(headers({ 'cf-ipcountry': 'eg' }))).toBe(true)
  })

  it('lets other and unknown countries through', () => {
    expect(isBlockedCountry(headers({ 'x-country-code': 'FR' }))).toBe(false)
    expect(isBlockedCountry(headers({ 'cf-ipcountry': 'XX' }))).toBe(false)
    expect(isBlockedCountry(headers({}))).toBe(false)
  })
})

describe('isBot', () => {
  it('recognizes the crawlers that must see both languages', () => {
    expect(isBot('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')).toBe(true)
    expect(isBot('Mozilla/5.0 (compatible; bingbot/2.0)')).toBe(true)
    expect(isBot('facebookexternalhit/1.1')).toBe(true)
    expect(isBot('WhatsApp/2.19')).toBe(true)
  })

  it('leaves real browsers alone', () => {
    expect(
      isBot('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120 Safari/537.36'),
    ).toBe(false)
    expect(isBot('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1')).toBe(false)
    expect(isBot(null)).toBe(false)
  })
})
