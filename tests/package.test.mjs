import { it, expect, afterEach } from 'vitest'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { validate } from '../scripts/validate-build.mjs'
const dirs = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})
it.each([
  'x.php',
  'x.php5.png',
  'run.cgi',
  'x.pl',
  'hack.exe',
  'main.js.map',
  '.env',
  'a.dll',
  'a.ts',
  'bin.js',
])('rejects %s in a release', (name) => {
  const dir = mkdtempSync(join(tmpdir(), 'emberwake-test-'))
  dirs.push(dir)
  writeFileSync(join(dir, name), 'MZ')
  expect(() => validate(dir)).toThrow(/Forbidden|Unsupported|Native/)
})
