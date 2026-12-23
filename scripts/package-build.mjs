import { zipSync, unzipSync } from 'fflate'
import { readFileSync, writeFileSync } from 'node:fs'
import { validate } from './validate-build.mjs'
const files = validate(),
  archive = zipSync(files, { level: 9 })
const size = Object.values(files).reduce((n, f) => n + f.length, 0)
console.log(
  Object.keys(files).length +
    ' runtime files, ' +
    size +
    ' bytes uncompressed, ' +
    archive.length +
    ' bytes compressed',
)
if (archive.length >= 200_000_000) throw Error('Upload must be below 200 MB')
writeFileSync('game.zip', archive)
const packed = unzipSync(readFileSync('game.zip'))
if (!packed['index.html'] || Object.keys(packed).length !== Object.keys(files).length)
  throw Error('Invalid ZIP root or file count')
for (const name in files)
  if (!packed[name] || !files[name].equals(packed[name])) throw Error('ZIP mismatch: ' + name)
console.log('Verified game.zip with root index.html')
