import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import widgets from '../trilium-widget/widgets.json' with { type: 'json' }

const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
const rule = (source) => vercel.headers.find((entry) => entry.source === source)
const header = (entry, key) => entry.headers.find((h) => h.key === key)?.value

describe('framing rules (vercel.json)', () => {
  // https://localhost is the inside of the Trilium phone app (v4.4), not a website
  it('only Trilium and its phone app may show /embed.html in a frame', () => {
    const embed = rule('/embed.html')
    expect(header(embed, 'Content-Security-Policy')).toContain(`frame-ancestors ${widgets.triliumOrigin} https://localhost;`)
    expect(header(embed, 'X-Frame-Options')).toBeUndefined()
  })

  it('every other address still refuses all frames', () => {
    const all = rule('/((?!embed\\.html).*)')
    expect(all).toBeDefined()
    expect(header(all, 'Content-Security-Policy')).toContain("frame-ancestors 'none'")
    expect(header(all, 'X-Frame-Options')).toBe('DENY')
    expect(vercel.headers.some((entry) => entry.source === '/(.*)')).toBe(false)
  })

  it('both pages share the rest of the security policy', () => {
    const strip = (csp) => csp.replace(/frame-ancestors [^;]+;/, '')
    expect(strip(header(rule('/embed.html'), 'Content-Security-Policy'))).toBe(
      strip(header(rule('/((?!embed\\.html).*)'), 'Content-Security-Policy')),
    )
  })

  it('pictures may come from the app and from Supabase only (v4.2 habit pictures)', () => {
    for (const source of ['/embed.html', '/((?!embed\\.html).*)']) {
      expect(header(rule(source), 'Content-Security-Policy')).toContain("img-src 'self' data: https://*.supabase.co;")
    }
  })

  it('the service worker never answers /embed.html with the app', () => {
    const sw = readFileSync(new URL('./sw.js', import.meta.url), 'utf8')
    expect(sw).toContain('denylist: [/^\\/embed\\.html/]')
  })
})
