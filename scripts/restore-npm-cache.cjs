// Recover an offline cache from existing npm archives without changing the source.
// Uses the npm installation's cache and semver libraries during bootstrap only.
const { createRequire } = require('node:module')
const { resolve, join } = require('node:path')
const { readFileSync } = require('node:fs')
const { gunzipSync } = require('node:zlib')
const npmRequire = createRequire(
  resolve(process.execPath, '../../lib/node_modules/npm/package.json'),
)
const cacache = npmRequire('cacache')
const semver = npmRequire('semver')

async function main() {
  const source = process.argv[2]
  if (!source) throw new Error('Pass the existing npm cache directory as the first argument')
  const destination = resolve('.npm-cache/_cacache')
  if (resolve(source, '_cacache') === destination)
    throw new Error('Source and destination must differ')
  const entries = await cacache.ls(join(source, '_cacache'))
  const archives = new Map()
  for (const entry of Object.values(entries)) {
    const url = entry.metadata?.url
    const match = url?.match(/^https:\/\/registry\.npmjs\.org\/(.+)\/-\/([^/]+)\.tgz$/)
    if (!match) continue
    const name = decodeURIComponent(match[1])
    const version = match[2].slice(name.split('/').pop().length + 1)
    if (!semver.valid(version)) continue
    if (!archives.has(name)) archives.set(name, [])
    archives.get(name).push({ ...entry, url, version })
  }
  const queue = []
  for (const file of ['package.json', 'client/package.json', 'server/package.json']) {
    const manifest = JSON.parse(readFileSync(file, 'utf8'))
    queue.push(
      ...Object.entries({ ...manifest.dependencies, ...manifest.devDependencies }).map(
        ([name, range]) => ({ name, range }),
      ),
    )
  }
  const visited = new Set()
  const manifests = new Map()
  const missing = new Set()
  while (queue.length) {
    const { name, range, optional = false } = queue.shift()
    const candidates = (archives.get(name) || [])
      .filter((e) => semver.satisfies(e.version, range))
      .sort((a, b) => semver.rcompare(a.version, b.version))
    const entry = candidates[0]
    if (!entry) {
      if (!optional) missing.add(`${name}@${range}`)
      continue
    }
    const id = `${name}@${entry.version}`
    if (visited.has(id)) continue
    visited.add(id)
    const { data } = await cacache.get(join(source, '_cacache'), entry.key)
    const archive = gunzipSync(data)
    let manifest
    for (let offset = 0; offset + 512 <= archive.length;) {
      const name = archive
        .subarray(offset, offset + 100)
        .toString()
        .replace(/\0.*$/, '')
      const size =
        parseInt(
          archive
            .subarray(offset + 124, offset + 136)
            .toString()
            .replace(/\0.*$/, '')
            .trim(),
          8,
        ) || 0
      if (/^[^/]+\/package\.json$/.test(name)) {
        manifest = JSON.parse(archive.subarray(offset + 512, offset + 512 + size).toString())
        break
      }
      offset += 512 + Math.ceil(size / 512) * 512
    }
    if (!manifest) throw new Error(`No package manifest in ${id}`)
    if (manifest.name !== name || manifest.version !== entry.version)
      throw new Error(`Archive identity mismatch for ${id}`)
    await cacache.put(destination, entry.key, data, {
      integrity: entry.integrity,
      metadata: entry.metadata,
    })
    manifest.dist = { tarball: entry.url, integrity: entry.integrity }
    if (!manifests.has(name)) manifests.set(name, {})
    manifests.get(name)[manifest.version] = manifest
    const optionalDeps = manifest.optionalDependencies || {}
    for (const [dep, depRange] of Object.entries(manifest.dependencies || {})) {
      if (!(dep in optionalDeps)) queue.push({ name: dep, range: depRange })
    }
    for (const [dep, depRange] of Object.entries(optionalDeps))
      queue.push({ name: dep, range: depRange, optional: true })
    for (const [dep, depRange] of Object.entries(manifest.peerDependencies || {})) {
      if (!manifest.peerDependenciesMeta?.[dep]?.optional)
        queue.push({ name: dep, range: depRange })
    }
  }
  for (const [name, versions] of manifests) {
    const latest = Object.keys(versions).sort(semver.rcompare)[0]
    const url = `https://registry.npmjs.org/${name.replace('/', '%2f')}`
    const body = JSON.stringify({ name, versions, 'dist-tags': { latest } })
    await cacache.put(destination, `make-fetch-happen:request-cache:${url}`, body, {
      metadata: {
        time: Date.now(),
        url,
        reqHeaders: { accept: 'application/json' },
        options: { compress: true },
        resHeaders: {
          'content-type': 'application/json',
          'cache-control': 'public, max-age=31536000',
          date: new Date().toUTCString(),
        },
      },
    })
  }
  console.log(
    `Restored ${visited.size} verified archives and ${manifests.size} local metadata entries into .npm-cache`,
  )
  if (missing.size) {
    console.error('Required ranges without cached archives\n' + [...missing].sort().join('\n'))
    process.exitCode = 1
  }
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
