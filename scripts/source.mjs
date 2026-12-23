import { readFileSync, writeFileSync, readdirSync, lstatSync } from 'node:fs'
import { zipSync } from 'fflate'
const files = {}
for (const f of [
  'LICENSE',
  'README.md',
  'index.html',
  'package.json',
  'package-lock.json',
  '.prettierrc',
  '.gitignore',
  'eslint.config.js',
  'tsconfig.json',
  'vite.config.ts',
  'vitest.config.ts',
])
  files[f] = readFileSync(f)
for (const folder of ['src', 'tests', 'scripts', 'public', 'docs'])
  for (const name of readdirSync(folder, { recursive: true })) {
    const key = folder + '/' + name.replaceAll('\\', '/')
    if (lstatSync(key).isFile() && !key.split('/').some((p) => p.startsWith('.')))
      files[key] = readFileSync(key)
  }
writeFileSync('emberwake-source.zip', zipSync(files, { level: 9 }))
console.log(Object.keys(files).length + ' editable files')
