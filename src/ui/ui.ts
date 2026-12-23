import { Machine } from '../core/primitives'
import { actions, decode, fresh, type Repository, type Settings, type Save } from '../core/save'
import { Input } from '../core/input'
import { Sound } from '../core/audio'
import { quest, rules } from '../game/data'
import type { World, Notice } from '../game/world'
import { element, button, navigate, touch } from './dom'
import { translate, type Key, plural } from './strings'
type Screen =
  | 'home'
  | 'levels'
  | 'settings'
  | 'controls'
  | 'access'
  | 'sound'
  | 'credits'
  | 'data'
  | 'confirm'
  | 'loading'
  | 'play'
  | 'pause'
  | 'bag'
  | 'dialogue'
  | 'won'
  | 'dead'
  | 'failed'
export interface Driver {
  launch: (save: Save) => void
  home: () => void
}
export class UI {
  root = document.querySelector<HTMLElement>('#ui')!
  flow = new Machine<Screen>('loading')
  input
  sound
  t
  world?: World
  save = fresh()
  private panel = this.root
  private previous: Screen = 'home'
  private back = () => {}
  private timer = 0
  private toast = 0
  private hud?: () => void
  private dialogue = new Machine<'typing' | 'choice' | 'closed'>('closed')
  constructor(
    public prefs: Settings,
    public repo: Repository,
    private driver: Driver,
  ) {
    this.input = new Input(prefs, (c) => navigate(this.root, c, this.back))
    this.sound = new Sound(prefs)
    this.t = translate(prefs)
    this.apply()
  }
  apply() {
    const p = this.prefs,
      doc = document.documentElement
    doc.lang = p.lang
    doc.classList.toggle('contrast', p.contrast)
    doc.classList.toggle('safe', p.safe)
    for (const key of ['scale', 'touch', 'text'] as const)
      doc.style.setProperty('--' + key, String(p[key] / 100))
    this.sound.mix()
  }
  notify(key: Key) {
    const o = document.querySelector('output')!
    o.textContent = this.t(key)
    clearTimeout(this.toast)
    this.toast = window.setTimeout(() => (o.textContent = ''), 1800)
  }
  dispose() {
    clearInterval(this.timer)
    clearTimeout(this.toast)
    this.sound.destroy()
  }
  private change(page: Screen, exit: () => void = () => {}) {
    clearInterval(this.timer)
    this.input.capture = undefined
    this.hud = undefined
    this.flow.go(page)
    this.back = exit
    this.root.replaceChildren()
    this.input.set(
      page === 'play'
        ? 'play'
        : page === 'dialogue'
          ? 'dialogue'
          : page === 'pause'
            ? 'pause'
            : 'menu',
    )
    this.sound.mix(
      !!this.world,
      page === 'pause' ||
        (!!this.world &&
          ['controls', 'settings', 'access', 'sound', 'bag', 'confirm'].includes(page)),
    )
    this.panel = this.root
    if (page !== 'play' && page !== 'home') {
      this.panel = element('section', '', 'panel')
      this.panel.setAttribute('role', 'dialog')
      this.root.append(element('div', '', 'veil'), this.panel)
    }
    queueMicrotask(() => {
      if (this.flow.state === page && page !== 'play')
        this.panel.querySelector('button')?.focus({ preventScroll: true })
    })
  }
  private title(k: Key) {
    this.panel.append(element('h2', this.t(k)))
  }
  private add(k: Key, fn: () => unknown, primary = false, suffix = '') {
    const b = button(this.t(k) + suffix, fn, primary ? 'primary' : '')
    this.panel.append(b)
    return b
  }
  private return() {
    this.add('back', this.back)
  }
  home() {
    this.world = undefined
    this.change('home')
    const section = element('section', '', 'home'),
      logo = element('h1', 'EMBER', 'logo')
    logo.append(element('span', 'WAKE'))
    logo.ariaLabel = 'Emberwake'
    this.panel = element('nav', '', 'nav')
    section.append(logo, element('div', this.t('coast'), 'eyebrow'), this.panel)
    this.root.append(section)
    this.add(this.progress() ? 'continue' : 'play', () => this.launch(), true)
    this.add('levels', () => this.levels())
    this.add('settings', () => this.settings('home'))
    this.add('credits', () => {
      this.change('credits', () => this.home())
      this.title('credits')
      this.panel.append(element('p', this.t('about')))
      this.add('licenses', () => window.open('./notices.html', '_blank', 'noopener'))
      this.return()
    })
    const tools = element('div', '', 'tools')
    const lang = button(this.prefs.lang.toUpperCase(), () => {
      this.language()
      this.home()
    })
    lang.title = this.t('lang')
    const mute = button(this.prefs.mute ? '×' : '♫', () => {
      this.prefs.mute = !this.prefs.mute
      this.persist()
      this.home()
    })
    mute.ariaLabel = this.t('mute')
    const full = button('⛶', () => this.full())
    full.ariaLabel = this.t('full')
    tools.append(lang, mute, full)
    this.root.append(tools)
  }
  private full() {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void document.documentElement.requestFullscreen?.().catch(() => {})
  }
  private progress() {
    return (
      !this.save.won &&
      (this.save.score > 0 ||
        this.save.checkpoint !== -1 ||
        this.save.quest !== 'new' ||
        this.save.removed.length > 0)
    )
  }
  private launch(s = this.save) {
    this.world = undefined
    if (!s.won && s.checkpoint === -1 && s.score === 0 && s.quest === 'new')
      this.save = structuredClone(s)
    this.change('loading')
    this.title('loading')
    this.driver.launch(structuredClone(s.won ? { ...fresh(), best: s.best } : s))
  }
  private levels() {
    this.change('levels', () => this.home())
    this.title('levels')
    this.add('coast', () => this.launch(), true, '  ·  01')
    this.panel.append(element('p', this.t('best') + '  ' + this.save.best))
    this.add(
      'slot',
      async () => {
        this.save = await this.repo.select((this.repo.slot % 3) + 1)
        this.levels()
      },
      false,
      '   ' + this.repo.slot + ' / 3',
    )
    this.add('data', () => this.files())
    this.return()
  }
  private confirm(fn: () => void, cancel: () => void) {
    this.change('confirm', cancel)
    this.title('confirm')
    this.add('cancel', cancel)
    this.add('yes', fn, true)
  }
  private files() {
    this.change('data', () => this.levels())
    this.title('data')
    this.add('export', () => {
      const a = element('a')
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(this.save)], { type: 'application/json' }),
      )
      a.download = 'emberwake-' + this.repo.slot + '.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    })
    const replace = (s: Save) =>
      this.confirm(
        async () => {
          if (await this.repo.save(s)) this.save = s
          this.levels()
        },
        () => this.files(),
      )
    this.add('import', () => {
      const f = element('input')
      f.type = 'file'
      f.accept = '.json'
      f.onchange = async () => {
        try {
          const file = f.files?.[0]
          if (!file || file.size > 65536) throw Error()
          replace(decode(JSON.parse(await file.text())))
        } catch {
          this.notify('error')
        }
      }
      f.click()
    })
    this.add('reset', () => replace(fresh()))
    this.return()
  }
  private persist() {
    this.apply()
    void this.repo.put('prefs', this.prefs)
  }
  private language() {
    this.prefs.lang = this.prefs.lang === 'en' ? 'vi' : 'en'
    this.persist()
  }
  private settings(from = this.previous) {
    this.previous = from
    this.change('settings', () => (from === 'home' ? this.home() : this.pause()))
    this.title('settings')
    this.add('lang', () => {
      this.language()
      this.settings()
    })
    for (const k of ['controls', 'sound', 'access'] as const) this.add(k, () => this.options(k))
    this.add(
      'difficulty',
      () => {
        this.prefs.difficulty = (this.prefs.difficulty + 1) % 3
        this.persist()
        this.settings()
      },
      false,
      '   ' + this.t((['easy', 'normal', 'hard'] as const)[this.prefs.difficulty]),
    )
    this.add('full', () => this.full())
    this.return()
  }
  private options(page: 'controls' | 'sound' | 'access') {
    this.change(page, () => this.settings())
    this.title(page)
    const p = this.prefs
    if (page === 'controls') {
      for (const k of actions) {
        const b = this.add(
          k === 'talk' ? 'interact' : k,
          () => {
            b.textContent = this.t('keybind')
            this.input.capture = (code) => {
              if (!/^[A-Za-z0-9]{1,32}$/.test(code)) return
              const other = actions.find((a) => p.keys[a] === code)
              if (other) p.keys[other] = p.keys[k]
              p.keys[k] = code
              this.persist()
              this.options(page)
            }
          },
          false,
          '   ·   ' + p.keys[k],
        )
      }
    } else {
      const fields =
        page === 'sound'
          ? (['mute', 'volume', 'music', 'effects'] as const)
          : ([
              'contrast',
              'safe',
              'motion',
              'shake',
              'flash',
              'subs',
              'scale',
              'text',
              'touch',
              'rotate',
            ] as const)
      for (const k of fields) {
        const label = () =>
          this.t(k) +
          '   ·   ' +
          (typeof p[k] === 'boolean' ? this.t(p[k] ? 'on' : 'off') : p[k] + '%')
        const b = button(label(), () => {
          const v = p[k],
            size = ['scale', 'text', 'touch'].includes(k)
          Object.assign(p, {
            [k]:
              typeof v === 'boolean'
                ? !v
                : v >= (size ? 150 : 100)
                  ? size
                    ? 75
                    : 0
                  : Math.min(size ? 150 : 100, v + (size ? 25 : 10)),
          })
          this.persist()
          b.textContent = label()
        })
        this.panel.append(b)
      }
    }
    this.return()
  }
  failed() {
    this.change('failed', () => this.driver.home())
    this.title('failed')
    this.add('menu', this.back)
  }
  begin(w: World) {
    this.world = w
    this.play()
  }
  play() {
    const w = this.world!,
      p = w.hero,
      t = this.t
    this.change('play')
    const row = element('div', '', 'hud'),
      stats = element('div', '', 'stats'),
      score = element('strong'),
      hp = element('meter'),
      energy = element('meter'),
      goal = element('div', '', 'goal'),
      prompt = element('div', '', 'prompt')
    hp.max = rules.hp
    hp.ariaLabel = t('health')
    energy.max = rules.energy
    energy.ariaLabel = t('energy')
    stats.append(score, hp, energy)
    row.append(
      stats,
      goal,
      button(t('bag'), () => this.inventory()),
      button('Ⅱ', () => this.pause()),
    )
    row.lastElementChild!.ariaLabel = t('pause')
    this.root.append(
      row,
      prompt,
      touch(this.input, [
        ['jump', '↑', t('jump')],
        ['dash', '»', t('dash')],
        ['attack', '╱', t('attack')],
        ['shoot', '◎', t('shoot')],
        ['talk', '!', t('interact')],
      ]),
    )
    if (this.prefs.rotate) this.root.append(element('div', t('hint'), 'hint'))
    const coarse = matchMedia('(pointer:coarse)').matches,
      keys = this.prefs.keys,
      short = (s: string) => s.replace('Key', '')
    let last = ''
    this.hud = () => {
      const id = [
        p.health.hp,
        Math.floor(p.energy),
        w.save.score,
        w.quest.state,
        w.prompt,
        w.bag.count('spark'),
        w.clock < 6,
      ].join()
      if (last === id) return
      last = id
      hp.value = p.health.hp
      energy.value = p.energy
      score.textContent = String(w.save.score).padStart(5, '0')
      goal.textContent =
        w.quest.state === 'active'
          ? t('goal') + ' ' + w.bag.count('spark') + '/' + quest.required
          : t(w.quest.state === 'done' ? 'finish' : 'find')
      prompt.hidden = !w.prompt && (w.clock > 6 || coarse)
      prompt.textContent = w.prompt
        ? (coarse ? '!' : short(keys.talk)) + '  ·  ' + t(w.prompt)
        : [short(keys.left) + ' / ' + short(keys.right), keys.jump, short(keys.attack)].join(
            '    •    ',
          ) +
          '   —   ' +
          t('controlsHint')
    }
    this.hud()
  }
  update() {
    this.hud?.()
  }
  private async store() {
    this.save = this.world!.snapshot()
    return this.repo.save(this.save)
  }
  pause() {
    this.change('pause', () => this.play())
    this.title('paused')
    this.add('resume', this.back, true)
    this.add('bag', () => this.inventory(-1, true))
    this.add('save', async () => {
      if (await this.store()) this.notify('saved')
    })
    this.add('settings', () => this.settings('pause'))
    this.add('restart', () =>
      this.confirm(
        () => this.launch({ ...fresh(), best: this.save.best }),
        () => this.pause(),
      ),
    )
    this.add('menu', async () => {
      await this.store()
      this.driver.home()
    })
  }
  inventory(selected = -1, paused = false) {
    this.change('bag', () => (paused ? this.pause() : this.play()))
    this.title('bag')
    const w = this.world!,
      bag = w.bag,
      grid = element('div', '', 'grid')
    this.panel.append(grid)
    bag.cells.forEach((s, i) =>
      grid.append(
        button(
          s ? this.t(s.id) + ' ×' + s.n : this.t('empty'),
          () => {
            if (selected >= 0) {
              bag.move(selected, i)
              this.inventory(-1, paused)
            } else if (s) this.inventory(i, paused)
          },
          selected === i ? 'selected' : '',
        ),
      ),
    )
    const slot = bag.cells[selected]
    if (slot) {
      this.panel.append(
        element(
          'p',
          this.t((slot.id + 'Tip') as Key) + ' · ' + slot.n + ' ' + plural(this.prefs, slot.n),
        ),
        element('p', this.t('move')),
      )
      if (slot.n > 1)
        this.add('split', () => {
          bag.move(selected, bag.cells.indexOf(null), true)
          this.inventory(-1, paused)
        })
      if (slot.id === 'blade' || slot.id === 'tea')
        this.add(
          'use',
          () => {
            bag.use(selected, () => {
              const h = w.hero.health
              if (h.hp === rules.hp) return false
              h.hp = Math.min(rules.hp, h.hp + rules.heal)
              return true
            })
            void this.store()
            this.inventory(-1, paused)
          },
          true,
        )
    }
    this.return()
  }
  private talk() {
    const w = this.world!,
      q = w.quest
    const close = () => {
      this.dialogue.go('closed')
      void this.store()
      this.play()
    }
    this.change('dialogue', close)
    this.dialogue.go('typing')
    this.panel.classList.add('dialogue')
    this.title('speaker')
    const line = element('p'),
      portrait = element('img')
    portrait.src = './assets/sage.png'
    portrait.alt = ''
    const msg = element('span')
    line.append(portrait, msg)
    this.panel.append(line)
    const text = this.t(q.state)
    const finish = () => {
      clearInterval(this.timer)
      this.dialogue.go('choice')
      msg.textContent = text
      skip.remove()
      if (q.state === 'new') {
        this.add(
          'accept',
          () => {
            q.accept()
            if (q.state === 'ready') this.talk()
            else close()
          },
          true,
        )
        this.add('later', close)
      } else if (q.state === 'ready')
        this.add(
          'claim',
          () => {
            w.save.score += q.claim()
            this.notify('key')
            close()
          },
          true,
        )
      else this.add('leave', close)
      this.panel.querySelector('button')?.focus()
    }
    const skip = this.add('skip', finish)
    let i = 0
    if (this.prefs.motion) finish()
    else
      this.timer = window.setInterval(() => {
        msg.textContent = text.slice(0, ++i)
        if (i >= text.length) finish()
      }, 28)
  }
  event(e: Notice) {
    const w = this.world!
    switch (e.kind) {
      case 'save':
        void this.store()
        return
      case 'dialogue':
        this.talk()
        return
      case 'won':
      case 'dead': {
        const won = e.kind === 'won'
        if (won) void this.store()
        this.change(e.kind, () => this.driver.home())
        this.title(e.kind)
        this.panel.append(element('p', this.t('score') + '   ' + w.save.score))
        if (!won) this.add('retry', () => this.launch({ ...this.save, hp: rules.hp }), true)
        this.add('restart', () => this.launch({ ...fresh(), best: this.save.best }), won)
        this.add('menu', this.back)
        break
      }
      case 'jump':
      case 'strike':
      case 'shot':
      case 'hurt':
        if (this.prefs.subs && e.kind !== 'strike') this.notify(e.kind)
        break
      default:
        this.notify(e.kind === 'lever' ? 'pulled' : e.kind)
    }
    this.sound.fx(
      e.kind === 'hurt' ? 95 : e.kind === 'jump' ? 320 : e.kind === 'strike' ? 175 : 830,
      (e.x - w.hero.x) / 240,
    )
  }
}
