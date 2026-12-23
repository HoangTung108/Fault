import ts from 'typescript'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { zipSync } from 'fflate'
const read = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n')
const source = read('docs/reference.md')
const esc = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const paragraphs = (s) =>
  s
    .trim()
    .split(/\n\n+/)
    .filter(Boolean)
    .map((p) => '<p>' + esc(p).replace(/`([^`]+)`/g, '<code>$1</code>') + '</p>')
    .join('')
const examples = new Map()
const entries = new Set()
const [intro, ...parts] = source.split(/^## /m)
const chapters = parts.map((part) => {
  const [head, ...items] = part.split(/^### /m)
  const [name, ...desc] = head.split('\n')
  const id = 'chapter-' + name.slice(0, 2)
  const cards = items.map((item) => {
    const [key, ...lines] = item.trim().split('\n')
    const content = lines.join('\n').trim()
    const example = content.match(/^```ts\n([\s\S]+)\n```$/)
    if (example) {
      const path = resolve('docs', 'snippet-' + id + '.ts')
      if (examples.has(path)) throw Error('Duplicate example ' + id)
      examples.set(path, example[1])
      return (
        '<article class="example" id="example-' +
        id +
        '"><h3>' +
        esc(key) +
        '</h3><pre><code>' +
        esc(example[1]) +
        '</code></pre></article>'
      )
    }
    const match = content.match(/^`(.+)`\n\n([\s\S]+)$/)
    if (!match || entries.has(key) || !/^[\w.]+$/.test(key)) throw Error('Invalid API entry ' + key)
    entries.add(key)
    return (
      '<article id="' +
      key +
      '"><h3><a href="#' +
      key +
      '">' +
      key +
      '</a></h3><pre><code>' +
      esc(match[1]) +
      '</code></pre>' +
      paragraphs(match[2]) +
      '</article>'
    )
  })
  return {
    id,
    name,
    html:
      '<section id="' +
      id +
      '"><h2>' +
      esc(name) +
      '</h2>' +
      paragraphs(desc.join('\n')) +
      cards.join('') +
      '</section>',
  }
})
// Type-check code blocks as independent modules located beside the reference.
const config = ts.readConfigFile('tsconfig.json', ts.sys.readFile).config
const { options } = ts.parseJsonConfigFileContent(config, ts.sys, process.cwd())
const host = ts.createCompilerHost(options)
const load = host.readFile.bind(host)
host.readFile = (path) => examples.get(resolve(path)) ?? load(path)
const entry = resolve('src/api.ts')
const program = ts.createProgram([entry, ...examples.keys()], options, host)
const errors = ts.getPreEmitDiagnostics(program)
if (errors.length) throw Error(ts.formatDiagnostics(errors, host))
const checker = program.getTypeChecker()
const symbols = checker.getExportsOfModule(
  checker.getSymbolAtLocation(program.getSourceFile(entry)),
)
const required = new Set()
for (const symbol of symbols) {
  const key = symbol.name
  required.add(key)
  const original = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol
  for (const d of original.declarations ?? []) {
    if (!ts.isClassDeclaration(d) && key !== 'GameModule') continue
    for (const m of d.members) {
      if (m.name && ts.isComputedPropertyName(m.name)) continue
      if (
        m.modifiers?.some(
          (v) =>
            v.kind === ts.SyntaxKind.PrivateKeyword || v.kind === ts.SyntaxKind.ProtectedKeyword,
        )
      )
        continue
      if (
        ts.isMethodDeclaration(m) ||
        ts.isMethodSignature(m) ||
        ts.isGetAccessor(m) ||
        ts.isPropertyDeclaration(m)
      )
        required.add(key + '.' + m.name.getText())
    }
  }
}
const missing = [...required].filter((key) => !entries.has(key))
if (missing.length) throw Error('Missing documentation: ' + missing.join(', '))
const template = read('scripts/reference.html')
const html = template
  .replace('<!--nav-->', () =>
    chapters.map((c) => '<a href="#' + c.id + '">' + esc(c.name) + '</a>').join(''),
  )
  .replace('<!--intro-->', () => paragraphs(intro.slice(intro.indexOf('\n'))))
  .replace('<!--chapters-->', () => chapters.map((c) => c.html).join(''))
  .replace(
    '<!--counts-->',
    chapters.length + ' chương · ' + entries.size + ' mục · ' + examples.size + ' ví dụ',
  )
writeFileSync('docs/index.html', html)
const files = {}
for (const name of ['index.html', 'reference.md', 'api.md'])
  files[name] = readFileSync('docs/' + name)
writeFileSync('fault-api.zip', zipSync(files, { level: 9 }))
console.log(
  symbols.length + ' exports, ' + entries.size + ' entries, ' + examples.size + ' examples checked',
)
