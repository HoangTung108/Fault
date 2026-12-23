import type { Store } from '../engine/storage'
export class LocalStore implements Store {
  async read(key: string) {
    return localStorage.getItem(key)
  }
  async write(key: string, value: string) {
    localStorage.setItem(key, value)
  }
}
