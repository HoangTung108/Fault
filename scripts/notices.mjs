import { readFileSync, writeFileSync } from 'node:fs'
const licenses = [
  'LICENSE',
  'node_modules/phaser/LICENSE.md',
  'node_modules/zod/LICENSE',
  'node_modules/eventemitter3/LICENSE',
  'node_modules/@fontsource/black-han-sans/LICENSE',
]
const text = licenses
  .map((p) => p + '\n\n' + readFileSync(p, 'utf8'))
  .join('\n\n')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
writeFileSync(
  'public/notices.html',
  '<!doctype html><html lang="en"><meta charset="UTF-8"><title>Emberwake licenses</title><pre>' +
    text +
    '</pre></html>',
)
