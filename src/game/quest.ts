import { Machine } from '../core/primitives'
import type { Save } from '../core/save'
import { quest } from './data'
import type { Bag } from './bag'
export class Quest extends Machine<Save['quest']> {
  constructor(
    state: Save['quest'],
    private bag: Bag,
  ) {
    super(state, { new: ['active'], active: ['ready'], ready: ['done'] })
  }
  check() {
    if (this.state === 'active' && this.bag.count('spark') >= quest.required) this.go('ready')
  }
  accept() {
    this.go('active')
    this.check()
  }
  claim() {
    if (this.state !== 'ready' || !this.bag.add(quest.reward)) return 0
    this.go('done')
    return quest.score
  }
}
