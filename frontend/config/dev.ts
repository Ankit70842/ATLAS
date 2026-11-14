export function apiTarget(value: string | undefined): string {
  const target = value ?? 'http://127.0.0.1:8001'
  let url: URL
  try {
    url = new URL(target)
  } catch {
    throw new Error(
      'ATLAS_API_TARGET must be an HTTP(S) origin, e.g. http://127.0.0.1:8001',
    )
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      'ATLAS_API_TARGET must be an HTTP(S) origin without credentials, path, query or fragment',
    )
  }
  return url.origin
}
