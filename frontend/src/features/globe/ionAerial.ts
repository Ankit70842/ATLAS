import { BingMapsImageryProvider, Credit } from 'cesium'
import { localIonRequest } from './localIon'

export function ionFailureMessage(error: unknown): string {
  const code =
    error && typeof error === 'object' && 'statusCode' in error
      ? error.statusCode
      : undefined
  if (code === 401 || code === 403)
    return 'Cesium ion access rejected. Check the public token, asset 2 entitlement and allowed origins.'
  if (code === 429)
    return 'Cesium ion rate or quota limit reached. Check account usage before retrying.'
  return 'Cesium ion unavailable. Check the account and connection before retrying.'
}

// Use ion-issued credentials, never a shared Bing key or Cesium default token.
// Explicit HTTPS is necessary for the loopback HTTP Windows preview.
export async function createIonAerial(signal?: AbortSignal) {
  const endpoint = await localIonRequest(
    'endpoint/2',
    'POST',
    undefined,
    signal,
  )
  signal?.throwIfAborted()
  if (
    endpoint?.type !== 'IMAGERY' ||
    endpoint.externalType !== 'BING' ||
    typeof endpoint.options?.url !== 'string' ||
    !endpoint.options.url.startsWith('https://') ||
    typeof endpoint.options.key !== 'string' ||
    !Array.isArray(endpoint.attributions)
  )
    throw new Error('Unsupported ion aerial endpoint')
  const provider = await BingMapsImageryProvider.fromUrl(endpoint.options.url, {
    key: endpoint.options.key,
    mapStyle: endpoint.options.mapStyle,
    culture: endpoint.options.culture,
    tileProtocol: 'https',
  })
  const credits = endpoint.attributions.map(
    (entry: { html: string; collapsible: boolean }) =>
      new Credit(entry.html, entry.collapsible === false),
  )
  const tileCredits = provider.getTileCredits.bind(provider)
  provider.getTileCredits = (x, y, level) => [
    ...credits,
    ...(tileCredits(x, y, level) ?? []),
  ]
  return provider
}
