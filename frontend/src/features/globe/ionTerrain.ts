import { CesiumTerrainProvider, Credit, Resource } from 'cesium'
import { localIonRequest } from './localIon'

export async function createIonTerrain() {
  const endpoint = await localIonRequest('endpoint/1')
  if (
    endpoint?.type !== 'TERRAIN' ||
    typeof endpoint.url !== 'string' ||
    typeof endpoint.accessToken !== 'string' ||
    !Array.isArray(endpoint.attributions)
  )
    throw new Error('Unsupported terrain endpoint')
  const resource = new Resource({
    url: endpoint.url,
    headers: { Authorization: `Bearer ${endpoint.accessToken}` },
    retryAttempts: 1,
    retryCallback: async (failed, error) => {
      if (
        !failed ||
        !error ||
        !('statusCode' in error) ||
        error.statusCode !== 401 ||
        !navigator.onLine
      )
        return false
      try {
        const refreshed = await localIonRequest('endpoint/1')
        if (
          refreshed.url !== endpoint.url ||
          typeof refreshed.accessToken !== 'string'
        )
          return false
        failed.headers.Authorization = `Bearer ${refreshed.accessToken}`
        return true
      } catch {
        return false
      }
    },
  })
  return CesiumTerrainProvider.fromUrl(resource, {
    credit: new Credit(
      endpoint.attributions.map((c: { html: string }) => c.html).join(' '),
      true,
    ),
  })
}
