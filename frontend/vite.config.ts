import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { apiTarget } from './config/dev'

// Release builds deliberately ignore local .env files and browser-public tokens.
const envDir = fileURLToPath(
  new URL(
    process.env.ATLAS_RELEASE_BUILD === 'true' ? './config/release-env/' : '..',
    import.meta.url,
  ),
)

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, envDir, 'ATLAS_')
  return {
    plugins: [react()],
    define: { CESIUM_BASE_URL: JSON.stringify('/cesium/') },
    envDir,
    server: {
      proxy: {
        '^/api(?:/|$)': {
          target: apiTarget(env.ATLAS_API_TARGET),
          rewrite: (path) =>
            path.startsWith('/api/v1/')
              ? path
              : path.replace(/^\/api(?=\/|$)/, ''),
        },
      },
    },
  }
})
