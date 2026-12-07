function pathnameOf(value) {
  if (!value) return ''
  try {
    return new URL(value, 'http://local').pathname
  } catch {
    return String(value).split('?')[0]
  }
}

/**
 * Normalize whatever Netlify put on the request into `/api/...`.
 * Prefer the original browser path when headers still carry it.
 */
export function requestPathFromParts(pathname, headerPathnames = []) {
  const candidates = [...headerPathnames, pathname]
  for (const candidate of candidates) {
    if (!candidate) continue
    const idx = candidate.indexOf('/api/')
    if (idx >= 0) return candidate.slice(idx)
    if (candidate === '/api') return '/api'
  }

  const marker = '/.netlify/functions/api'
  if (pathname === marker || pathname === `${marker}/`) return '/api'
  if (pathname.startsWith(`${marker}/`)) {
    return `/api/${pathname.slice(marker.length + 1)}`
  }
  return pathname.startsWith('/api') ? pathname : '/api'
}

export function requestPath(req) {
  const url = new URL(req.url)
  return requestPathFromParts(url.pathname, [
    pathnameOf(req.headers.get('x-nf-request-uri')),
    pathnameOf(req.headers.get('x-forwarded-uri')),
  ])
}
