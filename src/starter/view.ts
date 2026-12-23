import type Phaser from 'phaser'
import { stage, type Module } from './simulation'
export function view(scene: Phaser.Scene): Module {
  const g = scene.add.graphics()
  for (let i = 0; i < stage.width; i += 24)
    for (let j = 0; j < stage.floor; j += 24) g.fillStyle(0x354453).fillCircle(i, j, 1)
  g.fillStyle(0x15212b).fillRect(0, stage.floor, stage.width, 120)
  g.lineStyle(2, 0x567080).lineBetween(0, stage.floor, stage.width, stage.floor)
  for (let x = 0; x < stage.width; x += 24) {
    const major = x % 120 === 0
    g.lineBetween(x, stage.floor, x, stage.floor + (major ? 18 : 7))
    if (major)
      scene.add.text(x + 6, stage.floor + 24, String(x), {
        font: '15px monospace',
        color: '#8aa2ad',
      })
  }
  const target = scene.add.container(0, 0, [
    scene.add.rectangle(0, -16, 28, 32, 0x55e7bb),
    scene.add.rectangle(7, -20, 6, 6, 0x102027),
  ])
  const marker = scene.add
    .triangle(0, stage.floor + 10, 0, 10, 7, 0, 14, 10, 0xffc461)
    .setVisible(false)
  const readout = document.querySelector('output')!
  const face = scene.add.rectangle(0, 0, 40, 40, 0xffac47)
  const box = scene.add.container(0, 0, [
    face,
    scene.add.rectangle(0, 0, 24, 24).setStrokeStyle(2, 0x572f16),
    scene.add.rectangle(0, 0, 6, 6, 0x572f16),
  ])
  const shadow = scene.add.ellipse(0, stage.floor, 38, 5, 0xf5a744, 0.55)
  const boxReadout = document.getElementById('box-position')!
  return {
    id: 'view',
    requires: ['bounds'],
    setup({ scope, events }) {
      scope.own(
        events.on(() => {
          target.scaleY = 0.82
        }),
        () => {
          target.scaleY = 1
        },
      )
    },
    pause() {
      box.setAlpha(1)
      marker.setVisible(false)
      target.setAlpha(1)
    },
    present({ body: p, grab, destination, collider, boxGrab, impact }) {
      const pos = collider.center
      box.setPosition(pos.x, pos.y)
      face.setFillStyle(impact.glow > 0.4 ? 0xffde88 : 0xffac47)
      box.setAlpha(boxGrab ? 0.75 : 1)
      shadow.x = pos.x
      const label = 'X ' + Math.round(pos.x) + '   Y ' + Math.round(pos.y)
      if (boxReadout.textContent !== label) boxReadout.textContent = label
      marker.setVisible(destination !== null).setX(destination ?? 0)
      target.setAlpha(grab ? 0.75 : 1)
      scene.game.canvas.style.cursor = grab || boxGrab ? 'grabbing' : 'crosshair'
      target.setPosition(p.x, p.y)
      target.scaleX = p.dir
      target.scaleY += 0.18 * (1 - target.scaleY)
      const text = 'X ' + Math.round(p.x) + '   Y ' + Math.round(p.y)
      if (readout.textContent !== text) readout.textContent = text
    },
  }
}
