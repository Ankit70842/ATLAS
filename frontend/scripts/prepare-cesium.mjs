import { cp, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

// Keep Cesium's version-matched workers, shaders, widgets and bundled imagery local.
// Vite serves public/ in development and copies it to dist/ for production.
const source = new URL('../node_modules/cesium/Build/Cesium/', import.meta.url)
const destination = new URL('../public/cesium/', import.meta.url)
await mkdir(destination, { recursive: true })
for (const directory of ['Assets', 'Workers', 'ThirdParty', 'Widgets']) {
  await cp(new URL(directory, source), new URL(directory, destination), {
    recursive: true,
    force: true,
  })
}
for (const name of ['LICENSE.md', 'ThirdParty.json', 'ThirdParty.extra.json']) {
  await cp(
    new URL(`../node_modules/cesium/${name}`, import.meta.url),
    new URL(name, destination),
  )
}
console.log(`Cesium assets prepared in ${fileURLToPath(destination)}`)
