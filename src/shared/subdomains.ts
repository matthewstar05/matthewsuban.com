export type SiteVariant = 'simple' | 'prodev' | 'portfolio'

export type SubdomainHost =
  | 'prodev.matthewsuban.com'
  | 'pro.matthewsuban.com'
  | 'portfolio.matthewsuban.com'

export interface SubdomainConfig {
  host: SubdomainHost
  variant: Exclude<SiteVariant, 'simple'>
  canonicalUrl: string
  robots: 'index, follow' | 'noindex, follow'
  htmlPath: string
  seoKey: 'prodev' | 'portfolio'
}

export const SUBDOMAINS: readonly SubdomainConfig[] = [
  {
    host: 'prodev.matthewsuban.com',
    variant: 'prodev',
    canonicalUrl: 'https://prodev.matthewsuban.com/',
    robots: 'index, follow',
    htmlPath: '/sites/prodev.html',
    seoKey: 'prodev',
  },
  {
    // Temporary alias of prodev until Matthew picks a dedicated template (task 120).
    // Kept noindex and canonicalized to prodev. so search engines do not treat them as duplicates.
    host: 'pro.matthewsuban.com',
    variant: 'prodev',
    canonicalUrl: 'https://prodev.matthewsuban.com/',
    robots: 'noindex, follow',
    htmlPath: '/sites/pro.html',
    seoKey: 'prodev',
  },
  {
    host: 'portfolio.matthewsuban.com',
    variant: 'portfolio',
    canonicalUrl: 'https://portfolio.matthewsuban.com/',
    robots: 'index, follow',
    htmlPath: '/sites/portfolio.html',
    seoKey: 'portfolio',
  },
]

export function getSubdomainConfig(rawHost?: string | null): SubdomainConfig | null {
  if (!rawHost) return null
  const host = rawHost.trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '')
  return SUBDOMAINS.find((s) => s.host === host) ?? null
}
