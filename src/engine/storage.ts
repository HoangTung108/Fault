export interface Store {
  read(key: string): Promise<string | null>
  write(key: string, value: string): Promise<void>
}
export interface Codec<T> {
  parse(value: unknown): T
}
export class Repository<T> {
  private pending = Promise.resolve()
  constructor(
    private store: Store,
    private namespace: string,
    private codec: Codec<T>,
    private fresh: () => T,
  ) {
    if (!/^[a-z0-9_-]+$/i.test(namespace)) throw Error('Invalid namespace')
  }
  private key(slot: number) {
    if (!Number.isSafeInteger(slot) || slot < 1) throw RangeError('Invalid slot')
    return this.namespace + '.' + slot
  }
  decode(raw: string) {
    if (raw.length > 1048576) throw Error('Save exceeds limit')
    return this.codec.parse(JSON.parse(raw))
  }
  encode(data: T) {
    const raw = JSON.stringify(this.codec.parse(data))
    if (!raw || raw.length > 1048576) throw Error('Invalid save size')
    return raw
  }
  async load(slot = 1) {
    const key = this.key(slot)
    await this.pending
    for (const path of [key, key + '.bak']) {
      const raw = await this.store.read(path)
      if (raw !== null) {
        try {
          return this.decode(raw)
        } catch {
          continue
        }
      }
    }
    return this.codec.parse(this.fresh())
  }
  async save(data: T, slot = 1) {
    const key = this.key(slot),
      raw = this.encode(data)
    const job = this.pending.then(async () => {
      await this.store.write(key, raw)
      await this.store.write(key + '.bak', raw)
    })
    this.pending = job.catch(() => {})
    await job
  }
}
