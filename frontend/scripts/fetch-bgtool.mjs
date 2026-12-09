// Fetches the tool that removes backgrounds into public/bgtool/<version>/: the model isnet_quint8 and the
// WebAssembly of onnxruntime-web, as @imgly/background-removal asks for them (resources.json plus files named by their
// SHA-256). nexdesign serves them itself, so a browser never asks another server. Run once after
// "npm ci"; the Dockerfile runs it before the build. Every file is checked against its hash; what is there stays.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const VERSION = JSON.parse(readFileSync(new URL('../node_modules/@imgly/background-removal/package.json', import.meta.url))).version
const SOURCE = `https://staticimgly.com/@imgly/background-removal-data/${VERSION}/dist/`
const KEYS = ['/models/isnet_quint8', '/onnxruntime-web/ort-wasm-simd-threaded.wasm', '/onnxruntime-web/ort-wasm-simd-threaded.mjs']
const TARGET = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'bgtool', VERSION)

async function get(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const answer = await fetch(url)
      if (!answer.ok) throw new Error(`${answer.status} ${url}`)
      return Buffer.from(await answer.arrayBuffer())
    } catch (failure) {
      if (attempt >= 4) throw failure
      await new Promise((done) => setTimeout(done, 2000 * attempt))
    }
  }
}

const sha = (data) => createHash('sha256').update(data).digest('hex')

mkdirSync(TARGET, { recursive: true })
const all = JSON.parse((await get(SOURCE + 'resources.json')).toString('utf8'))
const kept = {}
for (const key of KEYS) {
  const entry = all[key]
  if (!entry) throw new Error(`missing ${key}`)
  kept[key] = entry
  for (const chunk of entry.chunks) {
    if (!/^[0-9a-f]{64}$/.test(chunk.name)) throw new Error(`odd chunk name ${chunk.name}`)
    const file = join(TARGET, chunk.name)
    if (existsSync(file) && sha(readFileSync(file)) === chunk.hash) continue
    const data = await get(SOURCE + chunk.name)
    if (sha(data) !== chunk.hash) throw new Error(`hash of ${key} does not match`)
    writeFileSync(file, data)
  }
}
writeFileSync(join(TARGET, 'resources.json'), JSON.stringify(kept))
console.log(`bgtool ${VERSION}: ${KEYS.length} parts in public/bgtool/${VERSION}`)
