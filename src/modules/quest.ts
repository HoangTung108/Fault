import { Machine } from '../engine/primitives'
export type QuestState = 'new' | 'active' | 'ready' | 'done'
export interface Objective {
  complete(): boolean
  reward(): boolean
}
export class Quest {
  private flow: Machine<QuestState>
  constructor(
    private objective: Objective,
    state: QuestState = 'new',
  ) {
    this.flow = new Machine<QuestState>(state, {
      new: ['active'],
      active: ['ready'],
      ready: ['done', 'active'],
    })
  }
  get state() {
    return this.flow.state
  }
  accept() {
    if (this.state === 'new') {
      this.flow.go('active')
      this.check()
    }
  }
  check() {
    if (this.state === 'active' || this.state === 'ready')
      this.flow.go(this.objective.complete() ? 'ready' : 'active')
  }
  claim() {
    this.check()
    if (this.state !== 'ready' || !this.objective.reward()) return false
    this.flow.go('done')
    return true
  }
}
