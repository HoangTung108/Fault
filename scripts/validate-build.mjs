import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import { posix } from 'node:path'
const safe = /^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*$/
const allowed = /\.(?:html|css|js|webmanifest|json|svg|png|webp|avif|woff2?|ogg|aac|wav|wasm)$/i
const forbidden = /\.(?:php\d*|phtml|cgi|pl|exe|so|dll|dylib|cmd|bat|map|ts|key|pem|env)(?:\.|$)/i
export function validate(base = 'dist') {
  const files = Object.create(null)
  function walk(path) {
    const abs = path ? base + '/' + path : base,
      s = lstatSync(abs)
    if (s.isSymbolicLink()) throw Error('Symbolic link: ' + abs)
    if (s.isDirectory()) {
      for (const name of readdirSync(abs)) {
        if (!safe.test(name) || name === 'node_modules' || forbidden.test(name))
          throw Error('Forbidden path: ' + name)
        walk(path ? path + '/' + name : name)
      }
      return
    }
    if (!s.isFile() || !allowed.test(path)) throw Error('Unsupported runtime file: ' + path)
    const data = readFileSync(abs)
    if (
      /^(4d5a|7f454c46|cffaedfe|cefaedfe|feedface|feedfacf|cafebabe|2321)/.test(
        data.subarray(0, 4).toString('hex'),
      )
    )
      throw Error('Native binary or script: ' + path)
    files[path] = data
  }
  walk('')
  function check(url, from = 'index.html') {
    if (!url || url.startsWith('/') || url.includes(':') || url.includes('\\'))
      throw Error('Non-relative asset: ' + url)
    const name = posix.join(posix.dirname(from), url.split(/[?#]/)[0])
    if (!files[name]) throw Error(from + ' references missing ' + name)
  }
  for (const required of [
    'index.html',
    'service-worker.js',
    'manifest.webmanifest',
    'notices.html',
    'assets/objects.json',
    'assets/objects.png',
    'assets/tiles.png',
    'assets/coast.json',
    'assets/runner.png',
    'assets/sage.png',
    'assets/sunset.png',
    'assets/island.png',
    'assets/cliff.png',
  ])
    check(required)
  for (const [name, bytes] of Object.entries(files)) {
    if (name.endsWith('.json')) JSON.parse(bytes)
    if (name.endsWith('.js') && bytes.includes('sourceMappingURL=data:'))
      throw Error('Inline source map: ' + name)
  }
  for (const m of files['index.html'].toString().matchAll(/(?:src|href)=["']([^"']+)/gi))
    check(m[1])
  for (const icon of JSON.parse(files['manifest.webmanifest']).icons) check(icon.src)
  for (const [path, data] of Object.entries(files))
    if (path.endsWith('.css'))
      for (const match of data.toString().matchAll(/url\(["']?([^"')]+)/g))
        if (!match[1].startsWith('data:')) check(match[1], path)
  return files
}
