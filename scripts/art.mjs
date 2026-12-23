import { PNG } from 'pngjs'
import fs from 'node:fs'
let im,
  seed = 829
function rand(n) {
  seed = (seed * 16807) % 2147483647
  return Math.floor((seed / 2147483647) * n)
}
function init(width, height) {
  im = new PNG({ width, height })
}
function save(name) {
  fs.writeFileSync('public/' + name + '.png', PNG.sync.write(im))
}
function rect(x, y, w, h, c) {
  let color = parseInt(c, 16)
  for (let i = Math.max(0, Math.floor(x)); i < Math.min(im.width, Math.floor(x + w)); i++)
    for (let j = Math.max(0, Math.floor(y)); j < Math.min(im.height, Math.floor(y + h)); j++)
      im.data.writeUInt32BE(color * 256 + 255, (j * im.width + i) * 4)
}
function disc(x, y, r, c) {
  for (let i = -r; i <= r; i++) {
    let w = Math.round(Math.sqrt(r * r - i * i))
    rect(x - w, y + i, w * 2 + 1, 1, c)
  }
}
function pine(x, y, h, c) {
  rect(x - 1, y - h, 2, h, c)
  for (let i = 0; i < h * 0.9; i++) {
    let w = Math.floor(i * 0.21 * (1 + (i % 9) / 18))
    rect(x - w, y - h + i, 2 * w + 1, 1, c)
    if (w > 2) rect(x + rand(w * 2) - w, y - h + i, 2, 3, c)
  }
}
const dark = '12172c',
  ink = '23213a',
  gold = 'ffcc76'
init(480, 270)
function blend(a, b, t) {
  return [0, 2, 4]
    .map((i) =>
      Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
}
for (let i = 0; i < 180; i += 3)
  rect(
    0,
    i,
    480,
    3,
    i < 95 ? blend('493662', 'ff7861', i / 95) : blend('ff7861', 'ffd682', (i - 95) / 85),
  )
for (let i = 0; i < 100; i++) rect(rand(480), rand(70), 1, 1, 'ffc59a')
for (let r of [63, 56, 49]) disc(351, 112, r, { 63: 'ff9560', 56: 'ffb363', 49: 'fff2ac' }[r])
for (let i = 0; i < 33; i++) {
  let x = rand(500) - 40,
    y = rand(130) + 12
  if (x > 269 && x < 385) continue
  for (let k = 0; k < 14; k++)
    rect(x + rand(54), y - rand(7), rand(41), rand(4) + 1, y > 90 ? 'ffab74' : 'bd5873')
  rect(x - 10, y, 80, 1, y > 90 ? 'ffd384' : 'fc836e')
}
for (let i = 0; i < 12; i++) rect(285 + rand(90), 123 + rand(32), rand(58), 1 + rand(2), 'ffba70')
for (let l = 0; l < 3; l++) {
  let c = ['d26568', '934567', '51345a'][l],
    noise = 0
  for (let x = 0; x < 480; x++) {
    noise = noise * 0.94 + rand(3) - 1
    let y =
      139 +
      l * 16 +
      Math.sin(x / 28 + l) * 11 +
      Math.cos(x / 14 + l) * 7 +
      noise +
      Math.max(0, 30 - Math.abs(x - 350) * 0.45)
    rect(x, y, 1, 185 - y, c)
    if (l && rand(6) == 0) pine(x, y, rand(14), c)
  }
}
for (let i = 0; i < 95; i++) rect(0, 175 + i, 480, 1, blend('c66070', '29244a', i / 95))
for (let i = 0; i < 1300; i++) {
  let x = rand(480),
    y = rand(95)
  rect(
    x,
    175 + y,
    rand(17) + 1,
    1,
    Math.abs(x - 345) < rand(25 + y / 2)
      ? [gold, 'ff9663', 'ffdf91'][rand(3)]
      : blend('fd886b', '503056', y / 95),
  )
}
for (let i = 0; i < 10; i++) {
  let x = 269 + rand(60),
    y = 60 + rand(51)
  rect(x, y, 2, 1, ink)
  rect(x + 2, y + 1, 2, 1, ink)
  rect(x + 4, y - 1, 2, 2, ink)
}
save('assets/sunset')
init(480, 270)
for (let x = 0; x < 480; x++) {
  let y = Math.min(220, 156 + Math.sin(x / 14) * 6 + Math.min(x, 480 - x) * 0.53)
  if (y < 206) {
    rect(x, y, 1, 206 - y, '39264a')
    if (rand(4) == 0) pine(x, y, 10 + rand(47), '39264a')
  }
}
for (let x = 370; x < 480; x++) {
  let y = 159 + Math.abs(x - 413) * 0.65 + rand(4)
  rect(x, y, 1, 193 - y, ink)
}
for (let i = 0; i < 60; i++) {
  let x = 388 + rand(80)
  pine(x, 166 + Math.abs(x - 413) * 0.5, 10 + rand(28), ink)
}
for (let i = 0; i < 50; i++) {
  let w = 5 + Math.floor(i / 13)
  rect(412 - w, 109 + i, w * 2, 1, ink)
  rect(412 - w, 109 + i, 3, 1, i % 18 < 8 ? 'b45259' : 'f79764')
}
rect(402, 108, 20, 4, ink)
rect(406, 97, 12, 11, ink)
rect(408, 99, 8, 7, 'ffb54f')
rect(409, 100, 5, 5, 'fffaca')
for (let i = 0; i < 8; i++) rect(411 - i, 90 + i, 2 * i + 2, 1, ink)
rect(411, 83, 1, 10, ink)
rect(412, 84, 8, 3, 'fa5138')
save('assets/island')
init(480, 270)
for (let x = 0; x < 480; x++) {
  let y =
    x < 245 ? 201 + x * 0.31 : 204 + Math.max(0, 328 - x) * 0.96 + Math.sin(x / 12) * 4 + rand(3)
  rect(x, y, 1, 280, dark)
  rect(x, y, 1, 3 + rand(5), '542940')
  rect(x, y, 1, 2, 'ef6944')
  if (rand(2)) rect(x, y - rand(6), 1, 6, 'ffa74f')
  if (x > 310 && rand(8) == 0) rect(x, y + 7, rand(11), rand(27), ink)
}
for (let i = 0; i < 42; i++) {
  let x = rand(150)
  pine(x, 230 + x * 0.31, rand(70) + 78, dark)
  if (i < 14) pine(479 - rand(44), 227, 45 + rand(124), dark)
}
for (let x of [4, 30, 475]) pine(x, 234, 190 + rand(50), '0d1326')
save('assets/cliff')
const colors = {
  o: '16162c',
  a: '363454',
  b: '65517a',
  w: 'fff0b4',
  r: 'f43e29',
  g: 'ffa33c',
  t: '54dfcc',
  p: '8952a6',
}
const hero = [
  '     ooooo',
  '    orgggro',
  '   orgwgrrro',
  '   ogrroooooo',
  '   orroowoowo',
  '   orroooooo',
  '  oorrrrrrro',
  ' orrogggroo',
  ' oroaoaaobo',
  ' o oabggoro',
  '   ooooooo',
  '    oo  oo',
]
function sprite(lines, x, y, s = 1, palette = colors) {
  lines.forEach((l, i) =>
    [...l].forEach((v, j) => {
      if (palette[v]) rect(x + j * s, y + i * s, s, s, palette[v])
    }),
  )
}
init(16 * 8, 16)
for (let i = 0; i < 8; i++) {
  let y = i === 0 ? 3 : 2
  sprite(hero.slice(0, 11), 16 * i, y)
  rect(i * 16 + (i % 2 ? 3 : 5), y + 11, 3, 2, dark)
  rect(i * 16 + (i % 2 ? 10 : 8), y + 11, 3, 2, dark)
  rect(i * 16, y + 6 + (i % 2), 5, 2, 'f43e29')
  if (i >= 4 && i < 6) rect(i * 16 + 11, y + 8, 5, 2, 'ffffff')
}
save('assets/runner')
for (let size of [192, 512]) {
  init(size, size)
  rect(0, 0, size, size, ink)
  sprite(hero, 0, size / 8, size / 16)
  save('icons/' + size)
}
const frames = {}
const art = {
  crab: [
    ' o      o',
    ' oro  oro',
    '  oooooo',
    ' orrrrrro',
    'orrooooorr',
    'oowwoowwoo',
    ' oooooooo',
    'oo      oo',
  ],
  mage: [
    '    p',
    '   pp',
    '  pppo',
    ' pppppo',
    'ooooooo',
    ' owtwo',
    ' pooop',
    'pppgppp',
    'pooooop',
  ],
  bat: ['oo       oo', ' opo   opo', '  ooooooo', '  otototo', '   ooooo', '    o o'],
  sage: [
    '   www',
    '  wwtww',
    ' wwooooo',
    ' woototo',
    ' wwgggo',
    ' otwwto',
    'otttttto',
    'ooogggoo',
    ' oo  oo',
  ],
  spark: ['   g', '  gwg', ' gwwgg', 'gwwwggg', ' ggwgg', '  ggg', '   g'],
  tea: ['  ggg', '  owo', ' otwto', 'otwttoo', 'ottttto', ' ooooo'],
  key: ['  ggg', ' gwowo', '  ggg', '   g', '   gg', '   g', '   gg'],
  crate: [
    'gggggggggg',
    'gbbbbbbbrg',
    'grgbbbgbrg',
    'gbrgbgbbrg',
    'gbbrgbbbrg',
    'gbrgbgbbrg',
    'grgbbbgbrg',
    'gbbbbbbbbg',
    'gggggggggg',
  ],
  flag: ['oggggggg', 'orrrrrr', 'orrrr', 'orrrrrr', 'o', 'o', 'o', 'o', 'o', 'o'],
  lever: ['      gg', '     ogg', '    o', '   o', '  o', 'oooooo', 'ott tto'],
}
init(16 * Object.keys(art).length, 16)
Object.entries(art).forEach(([name, lines], i) => {
  sprite(lines, i * 16 + Math.floor((16 - lines[0].length) / 2), 16 - lines.length)
  frames[name] = {
    frame: { x: i * 16, y: 0, w: 16, h: 16 },
    sourceSize: { w: 16, h: 16 },
    spriteSourceSize: { x: 0, y: 0, w: 16, h: 16 },
    rotated: false,
    trimmed: false,
  }
})
save('assets/objects')
fs.writeFileSync('public/assets/objects.json', JSON.stringify({ frames, meta: { scale: '1' } }))
init(48, 16)
rect(0, 0, 32, 16, dark)
for (let i = 0; i < 38; i++) rect(rand(28), rand(15), 4, 2, ink)
for (let x of [0, 32]) {
  rect(x, 0, 16, 5, '97404a')
  rect(x, 0, 16, 2, 'ffae58')
  for (let i = 0; i < 6; i++) rect(x + rand(15), 2, 1, rand(6), 'd35b40')
}
save('assets/tiles')
let data = Array.from({ length: 90 * 17 }, (_, i) => {
  let x = i % 90,
    y = Math.floor(i / 90)
  return y >= 13
    ? y === 13
      ? 1
      : 2
    : y === 10 && [15, 16, 17, 18, 19, 20, 21, 22, 41, 42, 43, 66, 67, 68].includes(x)
      ? 3
      : 0
})
fs.writeFileSync(
  'public/assets/coast.json',
  JSON.stringify({
    width: 90,
    height: 17,
    tilewidth: 16,
    tileheight: 16,
    orientation: 'orthogonal',
    version: 1.1,
    layers: [
      {
        name: 'Ground',
        type: 'tilelayer',
        width: 90,
        height: 17,
        x: 0,
        y: 0,
        opacity: 1,
        visible: true,
        data,
      },
    ],
    tilesets: [
      {
        firstgid: 1,
        name: 'Coast',
        image: 'tiles.png',
        imagewidth: 48,
        imageheight: 16,
        tilewidth: 16,
        tileheight: 16,
        columns: 3,
        tilecount: 3,
        margin: 0,
        spacing: 0,
      },
    ],
  }),
)
init(16, 16)
sprite(art.sage, 4, 3)
save('assets/sage')
