export type IonConfiguration = { configured: boolean; revision: string }

export async function localIonRequest(
  path: string,
  method = 'POST',
  body?: object,
  signal?: AbortSignal,
) {
  const response = await fetch(`/api/v1/local/ion/${path}`, {
    method,
    mode: 'same-origin',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'X-ATLAS-Local-Config': '1',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal,
  })
  if (!response.ok)
    throw Object.assign(new Error('Local ion configuration request failed.'), {
      statusCode: response.status,
    })
  return response.json()
}

export async function ionConfiguration(
  method = 'POST',
  token?: string,
  signal?: AbortSignal,
): Promise<IonConfiguration> {
  const value = await localIonRequest(
    method === 'POST' ? 'status' : 'credential',
    method,
    token ? { token } : undefined,
    signal,
  )
  if (
    typeof value?.configured !== 'boolean' ||
    typeof value?.revision !== 'string'
  )
    throw new Error('Local protected configuration is unavailable.')
  return { configured: value.configured, revision: value.revision }
}
