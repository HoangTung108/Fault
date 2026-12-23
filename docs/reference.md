# Fault 2D · Tra cứu API TypeScript

Tra cứu theo tên hàm hoặc thao tác. Mỗi mục ghi cú pháp, kiểu trả về, tác dụng và trường hợp cần lưu ý. Các ví dụ độc lập dùng đường dẫn import tính từ thư mục docs. Khi đặt ví dụ ở nơi khác, chỉnh đường dẫn đến `src/api.ts`.

Thông số thời gian dùng giây, khoảng cách dùng pixel logic và chỉ số mảng bắt đầu từ 0. Dấu ? chỉ tham số tùy chọn. Giá trị sau dấu = là mặc định. Cú pháp rút gọn ghép cách gọi với kiểu trả về. Chép phần ví dụ để chạy trong TypeScript.

## 01 · Runtime và vòng đời

Dùng `Runtime<S, C, E>` để điều phối trạng thái S, lệnh C và sự kiện E. Phaser truyền delta theo mili giây nên cần chia 1000 trước khi gọi frame.

### Runtime
`new Runtime<S, C, E>(config: GameConfig<S, C, E>)`

Sắp xếp các module theo phụ thuộc trước khi khởi tạo. Ném Error nếu trùng id, thiếu phụ thuộc hoặc có chu trình. Tần số hoặc giới hạn bước sai gây RangeError.

### GameConfig
`GameConfig<S, C, E> = { create: () => S, modules: readonly GameModule<S, C, E>[], hz?: number, maxSteps?: number }`

create tạo state mới cho mỗi phiên. hz mặc định 60. maxSteps mặc định 6 và phải là số nguyên dương an toàn. Mỗi khung giữ tối đa maxSteps / hz giây để tránh việc xử lý bù kéo dài.

### Status
`type Status = 'idle' | 'running' | 'paused' | 'disposed'`

Phiên mới là idle. Sau start có thể chuyển giữa running và paused. stop đưa phiên về idle. disposed là trạng thái kết thúc.

### Runtime.status
`runtime.status: Status`

Đọc trạng thái vòng đời, kể cả khi chưa khởi tạo hoặc đã hủy.

### Runtime.state
`runtime.state: Readonly<S>`

Đọc trạng thái khi running hoặc paused. Truy cập ngoài phiên gây Error. Readonly chỉ áp dụng ở cấp ngoài. Đưa thay đổi qua lệnh và các pha mô phỏng.

### Runtime.start
`runtime.start(): void`

Chỉ gọi ở idle. Tạo state, Bus và Scope riêng, chạy setup theo thứ tự phụ thuộc. Khi setup lỗi, runtime đóng scope rồi báo lỗi.

### Runtime.dispatch
`runtime.dispatch(command: C): boolean`

Trả true khi đã xếp lệnh vào hàng đợi ở trạng thái running. Ngoài trạng thái này trả false. Lệnh phát sinh giữa một tick được xử lý từ tick kế tiếp. Không sửa đối tượng lệnh sau khi gửi.

### Runtime.frame
`runtime.frame(seconds: number): void`

Trong running, chạy 0 hoặc nhiều tick cố định rồi gọi present một lần. Thứ tự mỗi tick là input → simulate → resolve. Số âm, NaN hoặc vô cực gây RangeError. Ngoài running, lời gọi được bỏ qua.

### Runtime.pause
`runtime.pause(): void`

Khi đang chạy, chuyển sang paused, xóa lệnh chờ và thời gian tích lũy, sau đó gọi hook pause. Module điều khiển nên xóa trạng thái phím đang giữ.

### Runtime.resume
`runtime.resume(): void`

Từ paused, chuyển sang running rồi gọi hook resume. Giữ nguyên state của phiên.

### Runtime.stop
`runtime.stop(): void`

Bỏ phiên hiện hành, xóa hàng đợi và đóng scope. Không có tác dụng khi chưa có phiên.

### Runtime.restart
`runtime.restart(): void`

Thực hiện stop rồi start. Hàm create quyết định dữ liệu ban đầu. Các instance module được dùng lại, vì vậy nên để dữ liệu theo phiên trong state.

### Runtime.dispose
`runtime.dispose(): void`

Kết thúc phiên và chuyển sang disposed kể cả khi dọn tài nguyên gặp lỗi. Có thể gọi nhiều lần. Tạo Runtime mới nếu cần chạy lại.

### Ví dụ · Cộng điểm trong một tick
```ts
import { Runtime, type GameModule } from '../src/api'

type State = { score: number }
type Command = { points: number }
type Event = { score: number }
const scoring: GameModule<State, Command, Event> = {
  id: 'score',
  setup({ scope, events }) {
    scope.own(events.on(e => console.log(e.score)))
  },
  input({ commands, state, events }) {
    for (const c of commands) {
      state.score += c.points
      events.emit({ score: state.score })
    }
  }
}
const game = new Runtime<State, Command, Event>({
  create: () => ({ score: 0 }), modules: [scoring]
})
game.start()
game.dispatch({ points: 10 })
game.frame(1 / 60) // In 10
game.dispose()
```

## 02 · Module và dữ liệu mỗi tick

Trong một pha, module được gọi sau các phụ thuộc của nó. Tất cả module hoàn thành input trước khi bắt đầu simulate. Các hook là đồng bộ và tùy chọn.

### GameModule
`GameModule<S, C, E> = { id: string, requires?: readonly string[], ...hooks }`

id là tên duy nhất trong runtime. requires liệt kê id cần có. Đăng ký qua config.modules trước khi tạo Runtime.

### Context
`Context<S, E> = { state: S, events: Bus<E>, scope: Scope }`

state là dữ liệu chung của phiên. events phát thông báo đồng bộ. scope quản lý các hàm dọn tài nguyên.

### Step
`Step<S, C, E> = Context<S, E> & { commands: readonly C[], dt: number, tick: number }`

commands là lô lệnh dùng chung cho ba pha. dt bằng 1 / hz. tick bắt đầu từ 0 và đặt lại sau restart.

### GameModule.setup
`setup?(ctx: Context<S, E>): void`

Đăng ký listener và tài nguyên một lần cho mỗi phiên. Dùng ctx.scope.own để đăng ký hàm hủy.

### GameModule.pause
`pause?(ctx: Context<S, E>): void`

Đặt lại các thao tác tạm thời như giữ phím, kéo chuột hoặc chuyển trạng thái âm thanh sang tạm dừng.

### GameModule.resume
`resume?(ctx: Context<S, E>): void`

Khôi phục tài nguyên đã tạm dừng trước khi nhận tick mới.

### GameModule.input
`input?(step: Step<S, C, E>): void`

Đọc lệnh theo thứ tự nhận. Chuyển thao tác thiết bị thành trạng thái điều khiển của tick.

### GameModule.simulate
`simulate?(step: Step<S, C, E>): void`

Tính vận tốc, AI, bộ đếm và vị trí dự kiến theo step.dt.

### GameModule.resolve
`resolve?(step: Step<S, C, E>): void`

Xử lý va chạm, giới hạn tọa độ và phát sự kiện sau khi mô phỏng.

### GameModule.present
`present?(state: Readonly<S>, alpha: number, seconds: number): void`

Vẽ kết quả mỗi khung hình. seconds là thời lượng khung đầu vào, tính bằng giây. alpha là phần thời gian dư chia cho dt. Muốn nội suy, module cần giữ cả trạng thái trước và sau tick.

### Ví dụ · Bộ đếm thời gian
```ts
import type { GameModule } from '../src/api'

export const clock: GameModule<{ elapsed: number }, never, never> = {
  id: 'clock',
  simulate({ state, dt }) { state.elapsed += dt },
  present(state) { console.log(state.elapsed.toFixed(2)) }
}
```

## 03 · Chuột và kéo thả

Màn kiểm thử dùng nhấp trái để đi tới tọa độ X, kéo nhân vật để đổi X và Y. Cách xử lý đích đến, vùng bắt nhân vật và trọng lực nằm trong `src/starter/simulation.ts`.

### bindMouse
`bindMouse(canvas: HTMLCanvasElement, size: { width: number, height: number }, emit: (command: MouseCommand) => void, options: { signal: AbortSignal, enabled: () => boolean, threshold?: number }): () => void`

canvas là phần tử nhận sự kiện. size là kích thước logic, ví dụ 960 × 480. emit nhận lệnh đã đổi từ tọa độ trình duyệt. enabled cho phép nhận thao tác. threshold mặc định 4 pixel CSS, tính theo khoảng cách từ điểm nhấn. Chỉ nhận nút trái của chuột.

Hàm trả về hủy thao tác hiện tại và giữ listener cho lần tiếp theo. Gọi abort() trên AbortController để gỡ các listener. Khi camera cuộn hoặc zoom, cần tự chuyển tọa độ canvas sang tọa độ thế giới. Con trỏ ra ngoài khung vẫn có thể cho giá trị âm hoặc lớn hơn size.

### MouseCommand
`type MouseCommand = { type: 'click' | 'dragStart' | 'drag' | 'dragEnd', x: number, y: number } | { type: 'dragCancel' }`

Kiểm tra type trước khi đọc x, y. Một thao tác kéo không phát thêm click khi thả.

### MouseCommand.click
`{ type: 'click', x, y }`

Nhả chuột khi chưa từng đạt ngưỡng kéo. x và y là tọa độ lúc nhả.

### MouseCommand.dragStart
`{ type: 'dragStart', x, y }`

Phát một lần khi đạt ngưỡng. Tọa độ là điểm nhấn ban đầu, phù hợp để kiểm tra vật thể và ghi độ lệch giữa con trỏ với tâm vật thể.

### MouseCommand.drag
`{ type: 'drag', x, y }`

Phát khi con trỏ di chuyển trong lúc kéo. Cộng độ lệch đã lưu để tránh vật thể nhảy về tâm con trỏ.

### MouseCommand.dragEnd
`{ type: 'dragEnd', x, y }`

Điểm thả cuối cùng. Cập nhật vị trí lần cuối trước khi bỏ trạng thái kéo. Có thể nhận ngay sau dragStart nếu con trỏ đạt ngưỡng lúc nhả.

### MouseCommand.dragCancel
`{ type: 'dragCancel' }`

Phát khi thao tác kéo đang hoạt động bị hủy, mất pointer capture, hoặc trình xử lý phát hiện enabled trả false. Xóa vật thể đang giữ. Gọi hàm hủy chủ động khi tạm dừng để khỏi chờ sự kiện tiếp theo.

### Ví dụ · Bắt chuột và dọn listener
```ts
import { bindMouse } from '../src/api'

export function attach(canvas: HTMLCanvasElement) {
  const controller = new AbortController()
  const cancel = bindMouse(canvas, { width: 960, height: 480 }, command => {
    if (command.type === 'dragCancel') return
    console.log(command.type, command.x, command.y)
  }, { signal: controller.signal, enabled: () => true, threshold: 4 })
  return { cancel, dispose: () => controller.abort() }
}
```


## 04 · Bàn phím, tay cầm và thiết lập

Bắt cả keydown và keyup. Gọi poll trước khi đọc hành động rồi gọi end sau khi chuyển các thay đổi vào hàng đợi của runtime.

### Action
`type Action = keyof typeof defaults`

Tên hành động chung cho thiết bị. Một hành động có thể được giữ bởi nhiều nguồn.

### defaults
`defaults: Record<Action, string>`

Ánh xạ theo KeyboardEvent.code. left = KeyA, right = KeyD, jump = Space, run = ShiftLeft, dash = KeyK, attack = KeyJ, shoot = KeyL, talk = KeyE, bag = KeyI, pause = Escape.

### actions
`actions: Action[]`

Danh sách khóa của defaults để dựng giao diện gán phím. Màn kiểm thử chỉ kết nối di chuyển, chạy, nhảy, lướt và tạm dừng.

### Settings
`type Settings = z.infer<typeof settings>`

Kiểu cấu hình người chơi gồm ngôn ngữ, âm lượng, trợ năng, độ khó và keys. Các trường cấu hình cần được ứng dụng sử dụng để có hiệu lực.

### settings
`settings.parse(value: unknown): Settings`

Schema Zod yêu cầu lang là en hoặc vi. volume, music, effects, flash từ 0 đến 100. scale, text, touch từ 75 đến 150. difficulty từ 0 đến 2. Các giá trị số phải nguyên. keys phải đủ hành động, mã không trùng, gồm 1–32 chữ cái ASCII hoặc chữ số. Dùng safeParse khi cần kiểm tra lỗi mà không ném ngoại lệ.

### initial
`initial(): Settings`

Tạo cấu hình mới với bản sao keys độc lập. Mặc định tiếng Anh, volume 60, music 45, effects 75, difficulty 1 và tỷ lệ 100%.

### mapKey
`mapKey(code: string, keys: Settings['keys']): Action | undefined`

Ưu tiên cấu hình đã gán rồi mới xét ArrowLeft, ArrowRight và ArrowUp tương ứng trái, phải, nhảy. Nếu không khớp, lúc chạy có thể nhận undefined.

### InputContext
`type InputContext = 'play' | 'menu' | 'pause' | 'dialogue'`

play đọc hành động gameplay. Các ngữ cảnh còn lại chuyển thao tác điều hướng cho callback navigate.

### Command
`type Command = 'next' | 'prev' | 'accept' | 'back'`

Lệnh điều hướng của Input. Kiểu lệnh C của Runtime do dự án tự định nghĩa.

### Input
`new Input(prefs: Settings, navigate: (command: Command) => void, player = 0)`

Khởi tạo ở menu. player là chỉ số tay cầm trong navigator.getGamepads(). prefs và player có thể đọc trực tiếp. Tạo instance riêng cho từng người chơi.

### Input.context
`input.context: InputContext`

Ngữ cảnh hiện tại. Dùng set khi chuyển ngữ cảnh để xóa các phím cũ.

### Input.held
`input.held: Map<string, Action>`

Ánh xạ mã nguồn đến hành động đang giữ. Dùng down để kiểm tra theo hành động.

### Input.pressed
`input.pressed: Set<Action>`

Hành động vừa chuyển từ không có nguồn giữ sang có nguồn giữ. Đọc trước end().

### Input.released
`input.released: Set<Action>`

Hành động vừa mất nguồn giữ cuối cùng. Một lần nhấn rất nhanh có thể xuất hiện trong cả pressed và released.

### Input.capture
`input.capture?: (code: string) => void`

Gán callback để thu mã phím khi đổi cấu hình. Đặt lại undefined sau khi thu để tiếp tục xử lý bình thường.

### Input.set
`input.set(context: InputContext): void`

Chuyển ngữ cảnh và xóa held, pressed, released kể cả khi truyền lại ngữ cảnh cũ.

### Input.press
`input.press(id: string, a: Action): void`

Ghi nhận một nguồn nhấn, ví dụ touch-1. Nhả id trước khi dùng lại cho hành động khác.

### Input.up
`input.up(id: string): void`

Nhả nguồn theo id. Nếu không còn nguồn giữ hành động tương ứng, hành động đi vào released.

### Input.down
`input.down(a: Action): boolean`

Trả true nếu còn ít nhất một nguồn đang giữ hành động.

### Input.key
`input.key(e: KeyboardEvent): void`

Nhận cả keydown và keyup. Bỏ qua keydown kèm Ctrl, Meta hoặc Alt. Ngoài play, các phím mũi tên và Escape điều hướng. Bàn phím dùng Enter trên nút HTML có focus để xác nhận.

### Input.poll
`input.poll(): void`

Đọc tay cầm một lần mỗi khung. Các nút 0–5 lần lượt là jump, dash, attack, talk, run, shoot. Nút 8 mở túi, 9 tạm dừng. Stick trái hoặc D-pad điều hướng. Rút tay cầm sẽ nhả các nguồn tương ứng ở lần poll tiếp theo.

### Input.end
`input.end(): void`

Xóa pressed và released sau khi xử lý, giữ nguyên held.

### Input.clear
`input.clear(): void`

Xóa cả ba tập trạng thái hành động. Dùng khi mất focus để tránh giữ phím ngoài ý muốn.

### Ví dụ · Nhiều nguồn giữ cùng một phím
```ts
import { Input, initial } from '../src/api'
const input = new Input(initial(), console.log)
input.set('play')
input.press('KeyA', 'left')
input.press('touch-1', 'left')
input.up('KeyA')
console.log(input.down('left')) // true
input.up('touch-1')
console.log(input.released.has('left')) // true
input.end()
```

## 05 · Sự kiện, trạng thái và vòng đời tài nguyên

### Machine
`new Machine<S extends string>(state: S, edges?: Partial<Record<S, readonly S[]>>)`

Cung cấp trạng thái đầu và bảng đích hợp lệ theo trạng thái nguồn. Nếu bỏ edges, tất cả chuyển đổi đều được phép. Khi có bảng, trạng thái thiếu trong bảng không có đường đi ra.

### Machine.state
`machine.state: S`

Đọc trạng thái hiện tại. Gọi go thay vì gán trực tiếp để áp dụng kiểm tra cạnh.

### Machine.go
`machine.go(next: S): boolean`

Trả true khi trạng thái thay đổi, false nếu đã ở next. Ném Error khi chuyển trái với edges.

### Bus
`new Bus<E>()`

Tạo kênh sự kiện đồng bộ cho dữ liệu E. Mỗi instance có tập listener riêng.

### Bus.on
`bus.on(f: (event: E) => void): () => boolean`

Đăng ký hàm và trả về hàm hủy. Hủy trả true nếu listener đã được xóa. Đăng ký cùng tham chiếu hàm hai lần chỉ tạo một listener.

### Bus.emit
`bus.emit(event: E): void`

Gọi các listener ngay tại nơi phát. Lỗi trong listener được truyền về bên gọi và có thể ngắt các listener sau.

### Bus.size
`bus.size: number`

Số listener hiện tại. So sánh trước và sau khi đóng phiên để phát hiện đăng ký bị sót.

### Scope
`new Scope()`

Nhóm các hàm dọn tài nguyên theo vòng đời. Runtime tạo sẵn một scope cho mỗi phiên.

### Scope.own
`scope.own(...jobs: (() => unknown)[]): void`

Ghi nhận một hoặc nhiều hàm dọn. Truyền chính hàm cần gọi khi đóng, ví dụ giá trị trả về từ bus.on.

### Scope.close
`scope.close(): void`

Gọi từng hàm theo thứ tự ngược đăng ký. Tiếp tục dọn nếu một hàm ném lỗi đồng bộ rồi ném AggregateError. Không chờ Promise. Gọi lại không chạy lại các hàm đã dọn.

### Pool
`new Pool<T extends { active: boolean }>(n: number, make: () => T)`

Tạo trước n phần tử bằng make. Mỗi lần make cần trả về một đối tượng riêng với active ban đầu bằng false.

### Pool.all
`pool.all: T[]`

Danh sách đối tượng dùng lại. Duyệt phần tử active để cập nhật. Đặt active = false khi trả đối tượng về pool.

### Pool.take
`pool.take(): T | undefined`

Chọn phần tử chưa hoạt động đầu tiên và đặt active = true. Nếu hết chỗ, trả undefined. Bên gọi cần đặt lại các trường còn sót của lần dùng trước.

### clamp
`clamp(x: number, a: number, b: number): number`

Chặn x trong khoảng đóng từ a đến b. Truyền a nhỏ hơn hoặc bằng b.

### Ví dụ · Hủy đăng ký và trả đạn về pool
```ts
import { Bus, Machine, Pool, Scope } from '../src/api'
const mode = new Machine<'idle' | 'fire'>('idle', { idle: ['fire'], fire: ['idle'] })
const pool = new Pool<{ active: boolean, x: number }>(4, () => ({ active: false, x: 0 }))
const events = new Bus<number>()
const scope = new Scope()
scope.own(events.on(x => {
  const shot = pool.take()
  if (shot) shot.x = x
}))
if (mode.go('fire')) events.emit(24)
pool.all[0].active = false
scope.close()
console.log(events.size) // 0
```

## 06 · Nhân vật, sát thương và AI

### rules
`rules.step, rules.gravity, rules.walk, rules.run, rules.jump, rules.dash, rules.weapons, rules.camera, rules.limits`

Cấu hình chung được Zod kiểm tra khi nạp module. Mặc định mỗi bước 1/60 giây, trọng lực 720 px/s², đi 91 px/s, chạy 146 px/s, nhảy 292 px/s. Xem đầy đủ trong src/modules/tuning.ts. Các giá trị camera và giới hạn chỉ có hiệu lực khi được module sử dụng.

### Controls
`interface Controls { readonly pressed: ReadonlySet<string>, down(action: 'left' | 'right' | 'run' | 'jump'): boolean }`

Dữ liệu tối thiểu để move đọc trạng thái nhấn và giữ. pressed còn nhận dash. Có thể dùng instance Input hoặc đối tượng giả cho kiểm thử.

### Motion
`type Motion = 'idle' | 'walk' | 'rise' | 'fall' | 'dash' | 'strike' | 'hurt' | 'dead'`

Trạng thái chuyển động. Đọc hero.mode.state để đồng bộ hoạt ảnh với mô phỏng.

### Hero
`type Hero = ReturnType<typeof player>`

Chứa vị trí chân x, y, vận tốc vx, vy, hướng dir, trạng thái ground, energy, health, mode và các bộ đếm. Trục Y tăng từ trên xuống.

### player
`player(x: number, y: number, hp: number): Hero`

Khởi tạo nhân vật với số máu hp, vận tốc bằng 0 và trạng thái chạm đất. Khi sinh trên không, đặt ground = false.

### move
`move(p: Hero, input: Controls, dt: number): void`

Cập nhật vận tốc, năng lượng, hướng, nhảy, lướt và bộ đếm trực tiếp lên p. Bên gọi tích phân vị trí bằng vận tốc nhân dt, rồi giải quyết va chạm và đặt ground.

### Team
`type Team = 'player' | 'hostile' | 'world'`

Phe của chủ thể gây hoặc nhận sát thương. Hai bên cùng phe không gây mất máu qua Health.hit.

### Damage
`interface Damage { team: Team, power: number, kind: 'impact' | 'fire' | 'spike', direction: number }`

team là phe tấn công, power là sát thương gốc. kind và direction là thông tin cho hệ thống hiệu ứng hoặc đẩy lùi. Health.hit chỉ dùng team và power.

### Health
`new Health(hp: number, team: Team)`

Tạo thành phần máu với đồng hồ miễn sát thương bằng 0. Truyền hp dương hữu hạn.

### Health.hp
`health.hp: number`

Máu còn lại. Khi bằng 0, hệ thống gameplay tự quyết định chết, hồi sinh hoặc loại thực thể.

### Health.team
`health.team: Team`

Phe của thực thể nhận sát thương, chỉ đọc sau khởi tạo.

### Health.immune
`health.immune: number`

Thời gian miễn sát thương còn lại tính theo giây. Hệ thống người chơi cần giảm mỗi tick. Hàm think đã giảm bộ đếm của kẻ địch.

### Health.hit
`health.hit(d: Damage, crit = false): number`

Trả lượng máu thực tế bị trừ, tối đa bằng hp. Chí mạng nhân đôi power. Trả 0 khi cùng phe, đã hết máu, đang miễn sát thương hoặc power không dương hữu hạn. Khi trúng đòn, miễn sát thương trong rules.iframes cho người chơi và 0,15 giây cho phe khác.

### enemyTypes
`enemyTypes: readonly ['melee', 'ranged', 'flying']`

Danh sách định danh loại địch hợp lệ.

### Enemy
`type Enemy = typeof enemyTypes[number]`

Kiểu tên loại địch dùng làm khóa tra cấu hình và tham số spawn.

### enemies
`enemies[type: Enemy]`

Mỗi cấu hình có hp, speed, reach, aggro, cooldown và damage. Khoảng cách tính theo pixel logic, hồi chiêu tính theo giây.

### AI
`type AI = 'idle' | 'patrol' | 'alert' | 'chase' | 'attack' | 'retreat' | 'hurt' | 'stunned' | 'dead'`

Trạng thái hành vi. Hệ thống chiến đấu chịu trách nhiệm đặt hurt, stunned hoặc dead và ngừng gọi think khi địch chết.

### Foe
`type Foe = ReturnType<typeof spawn>`

Đối tượng địch gồm vị trí, home, alt, cấu hình spec, hướng, timer, cool, mode và health.

### spawn
`spawn(type: Enemy, x: number, y: number, scale: number): Foe`

Tạo địch ở vị trí cho trước. scale là hệ số máu dương. Máu ban đầu bằng hp cấu hình nhân scale rồi làm tròn lên.

### think
`think(f: Foe, p: Hero, dt: number, visible: boolean): true | undefined`

Cập nhật vị trí, trạng thái và bộ đếm của f. visible do hệ thống tầm nhìn cung cấp. Trả true khi có thể ra đòn, còn lại trả undefined. Bên gọi tạo đạn hoặc áp sát thương và kiểm tra va chạm.

### Ví dụ · Cập nhật chuyển động và trừ máu
```ts
import { player, move, rules, spawn, think } from '../src/api'
const hero = player(100, 360, rules.hp)
const enemy = spawn('melee', 112, 360, 1)
const dt = rules.step
move(hero, { pressed: new Set(['jump']), down: a => a === 'jump' }, dt)
hero.x += hero.vx * dt
hero.y += hero.vy * dt
hero.health.immune = Math.max(0, hero.health.immune - dt)
if (think(enemy, hero, dt, true)) {
  hero.health.hit({ team: 'hostile', power: enemy.spec.damage, kind: 'impact', direction: enemy.dir })
}
```


## 07 · Túi đồ và nhiệm vụ

### Stack
`Stack<I extends string> = { readonly id: I, readonly count: number }`

Một chồng vật phẩm. Ô trống có giá trị null. I là tập tên vật phẩm của dự án.

### Inventory
`new Inventory<I extends string>(limits: Readonly<Record<I, number>>, size: number)`

limits quy định số lượng tối đa mỗi chồng theo id. size là số ô. Các giá trị phải là số nguyên dương an toàn, nếu sai sẽ có RangeError.

### Inventory.changed
`inventory.changed: Bus<void>`

Phát khi túi đồ thay đổi thành công. Trong listener, đọc lại snapshot để cập nhật giao diện.

### Inventory.snapshot
`inventory.snapshot(): (Stack<I> | null)[]`

Trả bản sao sâu của tất cả ô theo đúng thứ tự để hiển thị hoặc lưu.

### Inventory.restore
`inventory.restore(data: unknown): void`

Kiểm tra độ dài, id, số lượng nguyên dương và giới hạn chồng trước khi thay dữ liệu. Ném Error nếu dữ liệu sai. Khi thành công sẽ phát changed.

### Inventory.count
`inventory.count(id: I): number`

Cộng số lượng của id trong mọi ô. Trả 0 khi chưa có vật phẩm đó.

### Inventory.add
`inventory.add(id: I): boolean`

Thêm một đơn vị vào chồng còn chỗ đầu tiên hoặc ô trống đầu tiên. Trả false nếu id lạ hoặc hết chỗ.

### Inventory.use
`inventory.use(i: number, apply: (id: I) => boolean): boolean`

Gọi apply cho vật phẩm ở ô i. Chỉ trừ một đơn vị khi apply trả true. Ô trống hoặc hiệu ứng bị từ chối trả false.

### Inventory.remove
`inventory.remove(i: number): boolean`

Bỏ một đơn vị. Khi hết chồng, ô trở về null. Trả false nếu không có vật phẩm.

### Inventory.move
`inventory.move(i: number, j: number, split = false): boolean`

Đổi chỗ hai ô hoặc chuyển cả chồng sang ô trống. Khi split là true, chuyển một nửa làm tròn xuống vào ô trống. Trả false nếu nguồn trống, đích sai, trùng ô hoặc không thể tách.

### Objective
`interface Objective { complete(): boolean, reward(): boolean }`

complete kiểm tra điều kiện hiện tại. reward chỉ trả true sau khi cấp thưởng thành công. Giữ complete không có tác dụng phụ vì hàm được gọi lại trước khi nhận.

### QuestState
`type QuestState = 'new' | 'active' | 'ready' | 'done'`

Nhiệm vụ mới, đang thực hiện, đủ điều kiện nhận thưởng và đã nhận thưởng.

### Quest
`new Quest(objective: Objective, state: QuestState = 'new')`

Gắn điều kiện và phần thưởng. Truyền state đã kiểm tra để khôi phục từ bản lưu.

### Quest.state
`quest.state: QuestState`

Đọc trạng thái hiện tại để hiển thị hoặc lưu.

### Quest.accept
`quest.accept(): void`

Chỉ kích hoạt từ new và kiểm tra ngay điều kiện đã có.

### Quest.check
`quest.check(): void`

Đánh giá lại mục tiêu. Có thể chuyển từ ready về active nếu không còn đủ điều kiện. Không tác động khi new hoặc done.

### Quest.claim
`quest.claim(): boolean`

Kiểm tra lại mục tiêu và thực hiện reward nếu ready. Khi thành công chuyển sang done và trả true. Nếu túi đầy và reward trả false, có thể thử lại sau.

### Ví dụ · Hoàn thành nhiệm vụ bằng vật phẩm
```ts
import { Inventory, Quest } from '../src/api'
const bag = new Inventory({ coin: 20, key: 1 }, 4)
const quest = new Quest({
  complete: () => bag.count('coin') >= 2,
  reward: () => bag.add('key')
})
const off = bag.changed.on(() => quest.check())
quest.accept()
bag.add('coin')
bag.add('coin')
console.log(quest.claim(), quest.claim(), bag.count('key')) // true false 1
off()
```

## 08 · Bản đồ, di chuyển và câu đố

### tileSchema
`tileSchema.parse(value: unknown)`

Kiểm tra bản đồ hữu hạn có ô 16 × 16, rộng 1–2048 cột, cao 1–256 hàng và ít nhất một tileset có tên. Mỗi layer cần name và mảng data với ID nguyên 0–3. Cần một layer Ground có đủ width × height phần tử. Dùng safeParse nếu muốn nhận kết quả kiểm tra thay vì ngoại lệ.

### Surface
`type Surface = { x: number, y: number, width: number, height: number, oneWay: boolean }`

Hình chữ nhật va chạm lấy góc trên trái làm gốc. oneWay báo nền chỉ va chạm một chiều. Module vật lý quyết định cách chặn.

### surfaces
`surfaces(data: number[], width: number): Surface[]`

Đổi mảng ID theo hàng thành các hình chữ nhật 16 × 16. width là số cột. ID 0 là ô trống, 1 và 2 là ô đặc, 3 là nền một chiều.

### Point
`type Point = { x: number, y: number }`

Cặp tọa độ hoặc vector hai chiều.

### overhead
`overhead(position: Point, axis: Point, speed: number, seconds: number, open: (x: number, y: number) => boolean): void`

Sửa trực tiếp position. Giới hạn độ dài vector đầu vào ở 1 để không tăng tốc khi đi chéo. Kiểm tra đích trên trục X rồi trục Y qua open. Chia nhỏ bước khi chuyển động nhanh qua vật cản mỏng.

### aim
`aim(from: Point, to: Point, speed: number): { vx: number, vy: number }`

Tính vận tốc hướng từ from tới to với độ lớn speed. Với hai điểm trùng nhau, kiểm tra khoảng cách trước khi gọi nếu muốn đứng yên.

### tapTarget
`tapTarget(x: number, y: number, columns: number, rows: number, cellSize: number): number`

Đổi tọa độ cục bộ thành chỉ số ô theo hàng, chặn về biên khi vượt bảng. Dùng số hàng, số cột và kích thước ô dương.

### PushBoard
`new PushBoard(width: number, height: number, actor: number, walls: Set<number>, boxes: Set<number>, goals: Set<number>)`

Tạo bảng đẩy hộp. Ô được đánh số bằng y × width + x. Cung cấp trạng thái ban đầu hợp lệ. Bảng dùng trực tiếp các Set truyền vào và cập nhật boxes khi đẩy.

### PushBoard.step
`board.step(dx: number, dy: number): boolean`

Di chuyển đúng một ô ngang hoặc dọc. Trả false nếu sai hướng, vượt biên, vướng tường hoặc phải đẩy hai hộp. Bước thành công được ghi vào lịch sử.

### PushBoard.undo
`board.undo(): boolean`

Khôi phục người chơi và hộp của bước thành công gần nhất. Trả false khi hết lịch sử.

### PushBoard.solved
`board.solved: boolean`

True khi có ít nhất một đích và tất cả đích đều có hộp.

### Ví dụ · Dùng tọa độ chuột và giải một lượt đẩy
```ts
import { PushBoard, tapTarget, surfaces, aim } from '../src/api'
const goal = tapTarget(34, 2, 3, 1, 16)
const board = new PushBoard(3, 1, 0, new Set(), new Set([1]), new Set([goal]))
console.log(board.step(1, 0), board.solved) // true true
console.log(board.undo(), board.actor) // true 0
console.log(surfaces([0, 1, 3], 3).length) // 2
console.log(aim({ x: 0, y: 0 }, { x: 1, y: 0 }, 80)) // vx = 80, vy = 0
```

## 09 · Lưu trữ và kiểm tra dữ liệu

### Store
`interface Store { read(key: string): Promise<string | null>, write(key: string, value: string): Promise<void> }`

Hợp đồng lưu chuỗi bất đồng bộ. Có thể triển khai bằng bộ nhớ, IndexedDB hoặc dịch vụ riêng. Khóa chưa có phải trả null.

### Codec
`interface Codec<T> { parse(value: unknown): T }`

Xác thực dữ liệu và trả đúng kiểu T. Ném lỗi khi không hợp lệ. Có thể dùng schema Zod hoặc chuyển phiên bản cũ trước khi kiểm tra phiên bản mới.

### LocalStore
`new LocalStore()`

Adapter dùng localStorage của origin hiện tại. Quyền truy cập bị chặn hoặc vượt hạn mức có thể làm Promise bị từ chối.

### LocalStore.read
`store.read(key: string): Promise<string | null>`

Đọc chuỗi gốc. Trả null nếu khóa không tồn tại.

### LocalStore.write
`store.write(key: string, value: string): Promise<void>`

Ghi đè chuỗi tại key. Dùng Repository nếu cần kiểm tra cấu trúc, slot và bản sao.

### Repository
`new Repository<T>(store: Store, namespace: string, codec: Codec<T>, fresh: () => T)`

namespace gồm chữ ASCII, số, dấu gạch ngang hoặc gạch dưới. Ví dụ namespace demo với slot 2 dùng khóa demo.2 và demo.2.bak. Mỗi instance có hàng đợi ghi riêng. Dùng chung instance nếu nhiều nơi cùng ghi một slot.

### Repository.encode
`repo.encode(data: T): string`

Gọi codec.parse rồi chuyển thành JSON. Chuỗi phải có độ dài không quá 1.048.576 đơn vị UTF-16 theo String.length. Dữ liệu không hợp lệ hoặc không thể tuần tự hóa gây lỗi.

### Repository.decode
`repo.decode(raw: string): T`

Kiểm tra chiều dài, đọc JSON và xác thực qua codec. Bắt ngoại lệ khi nhập tệp ngoài.

### Repository.save
`repo.save(data: T, slot = 1): Promise<void>`

Slot là số nguyên an toàn từ 1. Ghi bản chính rồi ghi cùng nội dung vào bản sao. Đây là bản sao của lần lưu hiện tại, không lưu lịch sử phiên bản. Dùng await và bắt lỗi ghi.

### Repository.load
`repo.load(slot = 1): Promise<T>`

Chờ các lần ghi trước. Đọc bản chính rồi bản sao nếu thiếu hoặc không giải mã được. Nếu cả hai không dùng được, trả fresh đã qua codec. Lỗi I/O của Store vẫn truyền về nơi gọi.

### Ví dụ · Lưu và đọc trong bộ nhớ
```ts
import { Repository, type Store } from '../src/api'
import { z } from 'zod'

const memory = new Map<string, string>()
const store: Store = {
  async read(key) { return memory.get(key) ?? null },
  async write(key, value) { memory.set(key, value) }
}
const schema = z.object({ score: z.int().nonnegative() })
const repo = new Repository(store, 'demo', schema, () => ({ score: 0 }))
await repo.save({ score: 125 }, 2)
console.log((await repo.load(2)).score) // 125
console.log((await repo.load(1)).score) // 0
```

## 10 · Âm thanh Web Audio

### Sound
`new Sound(prefs: Settings, tracks: readonly [readonly number[], readonly number[]] = [[], []], interval = 0.4)`

tracks gồm hai dãy tần số Hz cho menu và gameplay. Giá trị không dương tạo khoảng nghỉ. interval là số giây giữa các nốt. Mặc định cả hai dãy trống. Dùng một instance cho mỗi phiên âm thanh.

### Sound.unlock
`sound.unlock(): void`

Gọi từ thao tác người dùng để tạo hoặc tiếp tục AudioContext. Khi Web Audio không dùng được, game vẫn có thể tiếp tục mà không phát tiếng.

### Sound.mix
`sound.mix(game?: boolean, paused?: boolean): void`

game bằng true chọn kênh gameplay, false chọn menu. paused bằng true yêu cầu tạm dừng AudioContext. Tham số bỏ qua giữ giá trị hiện tại. Gọi lại sau khi đổi mute, volume, music hoặc effects trên prefs.

### Sound.fx
`sound.fx(hz = 610, x = 0): void`

Phát hiệu ứng ngắn từ nhóm tám giọng. hz là tần số. x được chặn từ −1 bên trái tới 1 bên phải, 0 ở giữa.

### Sound.tick
`sound.tick(): void`

Gọi mỗi khung hình. Bộ lập lịch dùng đồng hồ AudioContext để phát nốt kế tiếp khi đến hạn.

### Sound.destroy
`sound.destroy(): void`

Yêu cầu đóng AudioContext và xóa các kênh, giọng, bộ đếm nhịp. Gọi khi kết thúc vòng đời ứng dụng âm thanh.

### Ví dụ · Phát hiệu ứng khi nhấn nút
```ts
import { Sound, initial } from '../src/api'
export function attachAudio(button: HTMLButtonElement) {
  const sound = new Sound(initial())
  const play = () => {
    sound.unlock()
    sound.fx(660, 0)
  }
  button.addEventListener('click', play)
  return () => {
    button.removeEventListener('click', play)
    sound.destroy()
  }
}
```


## 11 · Vector2, Mathf và Transform

Fault dùng pixel logic, trục Y hướng xuống và góc theo độ. Các phép toán Vector2 trả vector mới. Transform hỗ trợ tỉ lệ đồng nhất trên hai trục.

### Mathf
`Mathf.clamp01(value), Mathf.lerp(a, b, t), Mathf.moveTowards(a, b, maxDelta)`

Nhóm hàm tĩnh cho số thực. Gọi trực tiếp trên lớp.

### Mathf.clamp01
`Mathf.clamp01(value: number): number`

Chặn giá trị vào khoảng từ 0 đến 1.

### Mathf.lerp
`Mathf.lerp(a: number, b: number, t: number): number`

Nội suy từ a đến b với t được chặn trong khoảng 0–1.

### Mathf.moveTowards
`Mathf.moveTowards(a: number, b: number, maxDelta: number): number`

Tiến từ a tới b tối đa maxDelta, không vượt đích. Bước âm gây RangeError.

### Vector2
`new Vector2(x = 0, y = 0)`

Tạo cặp tọa độ chỉ đọc. Truyền số hữu hạn cho x và y.

### Vector2.magnitude
`v.magnitude: number`

Độ dài Euclid của vector.

### Vector2.normalized
`v.normalized: Vector2`

Cùng hướng, độ dài 1. Đầu vào bằng 0 trả vector 0.

### Vector2.add
`v.add(other: Point): Vector2`

Cộng tọa độ theo từng trục.

### Vector2.sub
`v.sub(other: Point): Vector2`

Trừ tọa độ theo từng trục.

### Vector2.scale
`v.scale(value: number): Vector2`

Nhân cả hai thành phần với value.

### Vector2.rotate
`v.rotate(degrees: number): Vector2`

Xoay quanh gốc. Góc dương quay theo chiều kim đồng hồ trên màn hình của Fault.

### Vector2.dot
`Vector2.dot(a: Point, b: Point): number`

Tích vô hướng, dùng để tính thành phần vận tốc theo pháp tuyến va chạm.

### Vector2.distance
`Vector2.distance(a: Point, b: Point): number`

Khoảng cách giữa hai điểm.

### Vector2.lerp
`Vector2.lerp(a: Point, b: Point, t: number): Vector2`

Nội suy từng trục với t giới hạn trong khoảng 0–1.

### Transform
`new Transform()`

Tạo hệ tọa độ 2D ở gốc, góc 0 và tỉ lệ 1. Mỗi GameObject đã có sẵn một transform.

### Transform.localPosition
`transform.localPosition: Vector2`

Vị trí trong hệ tọa độ của cha.

### Transform.localRotation
`transform.localRotation: number`

Góc tương đối so với cha, tính bằng độ.

### Transform.parent
`transform.parent: Transform | null`

Đọc cha trực tiếp. Dùng setParent để thay đổi.

### Transform.localScale
`transform.localScale: number`

Tỉ lệ cục bộ dương hữu hạn. Gán 0, số âm hoặc vô cực gây RangeError.

### Transform.worldScale
`transform.worldScale: number`

Tích tỉ lệ trên toàn bộ chuỗi cha.

### Transform.rotation
`transform.rotation: number`

Đọc hoặc đặt góc trong thế giới. Khi gán, góc cục bộ được tính lại.

### Transform.position
`transform.position: Vector2`

Đọc hoặc gán vị trí thế giới. Khi có cha, hệ thống tự chuyển sang tọa độ cục bộ.

### Transform.transformPoint
`transform.transformPoint(local: Vector2): Vector2`

Chuyển điểm cục bộ ra thế giới theo thứ tự tỉ lệ, xoay và dịch chuyển.

### Transform.inverseTransformPoint
`transform.inverseTransformPoint(world: Vector2): Vector2`

Đổi điểm thế giới về tọa độ cục bộ.

### Transform.setParent
`transform.setParent(parent: Transform | null, worldPositionStays = true): void`

Gán cha hoặc truyền null để tách. Mặc định giữ vị trí, góc và tỉ lệ thế giới. Truyền false để giữ thông số cục bộ. Chu trình bị từ chối. Quan hệ này chỉ truyền biến đổi hình học.

### Transform.translate
`transform.translate(delta: Vector2): void`

Dịch chuyển theo trục thế giới.

### Ví dụ · Gắn điểm phát đạn lên nhân vật
```ts
import { Transform, Vector2 } from '../src/api'
const hero = new Transform()
hero.position = new Vector2(100, 80)
const muzzle = new Transform()
muzzle.setParent(hero, false)
muzzle.localPosition = new Vector2(20, 0)
hero.rotation = 90
console.log(muzzle.position) // x = 100, y = 100
muzzle.setParent(null) // Giữ vị trí thế giới
```

## 12 · GameObject và Component

Mỗi GameObject chứa một Transform và các Component. Kế thừa Component để viết hành vi. Fault gọi các hook bằng tên camelCase, không cần Unity Editor.

### GameObject
`new GameObject(name: string, tag = 'Untagged')`

Tạo đối tượng độc lập có tên và nhãn. Dùng scene.create để tự tham gia vòng lặp của Scene2D.

### GameObject.transform
`obj.transform: Transform`

Transform riêng của đối tượng, luôn tồn tại.

### GameObject.activeSelf
`obj.activeSelf: boolean`

True khi đối tượng được bật và chưa bị hủy. Không kế thừa trạng thái bật của cha hình học.

### GameObject.destroyed
`obj.destroyed: boolean`

True sau khi gọi destroy.

### GameObject.setActive
`obj.setActive(value: boolean): void`

Bật hoặc tắt xử lý của toàn bộ component. Giữ nguyên lựa chọn enabled riêng của từng component.

### GameObject.addComponent
`obj.addComponent(ComponentClass, ...args): T`

Khởi tạo lớp T kế thừa Component, truyền các đối số vào constructor, gắn chủ sở hữu rồi chạy awake. Nếu hook khởi tạo ném lỗi, đối tượng bị hủy để dọn các thành phần liên quan.

### GameObject.getComponent
`obj.getComponent(ComponentClass): T | undefined`

Tìm instance đầu tiên phù hợp kể cả khi bị tắt. Trả undefined nếu thiếu.

### GameObject.destroy
`obj.destroy(): void`

Hủy ngay một lần, dọn component theo thứ tự ngược đăng ký và tách transform khỏi cha. Lỗi dọn dẹp được gộp thành AggregateError.

### Component
`class MyScript extends Component`

Lớp nền trừu tượng. Các hook đều tùy chọn. Truy cập gameObject từ awake trở đi.

### Component.gameObject
`component.gameObject: GameObject`

Đối tượng sở hữu. Truy cập trước khi gắn hoặc sau khi tách gây lỗi.

### Component.transform
`component.transform: Transform`

Truy cập nhanh transform của chủ sở hữu.

### Component.enabled
`component.enabled: boolean`

Bật hoặc tắt riêng component bằng phép gán.

### Component.isActiveAndEnabled
`component.isActiveAndEnabled: boolean`

Cho biết component đang hoạt động trên một đối tượng đang bật.

### Component.awake
`awake?(): void`

Chạy một lần ngay khi gắn, trước onEnable, kể cả khi đối tượng đang tắt.

### Component.onEnable
`onEnable?(): void`

Chạy mỗi lần trạng thái hiệu lực chuyển sang hoạt động.

### Component.start
`start?(): void`

Chạy một lần trước pha cập nhật đầu tiên khi component hoạt động.

### Component.fixedUpdate
`fixedUpdate?(time: Time): void`

Chạy mỗi bước mô phỏng trước khi tích phân vật lý. Dùng cho lực và vận tốc.

### Component.update
`update?(time: Time): void`

Chạy một lần mỗi khung hiển thị, kể cả khi chưa đủ thời gian cho bước vật lý.

### Component.lateUpdate
`lateUpdate?(time: Time): void`

Chạy sau nhóm update. Phù hợp với đối tượng bám theo mục tiêu.

### Component.onDisable
`onDisable?(): void`

Chạy khi mất trạng thái hoạt động, kể cả khi hủy một component đang bật.

### Component.onDestroy
`onDestroy?(): void`

Chạy khi chủ sở hữu bị hủy. Dùng để hủy đăng ký sự kiện và giải phóng tài nguyên ngoài scene.

### Ví dụ · Tạo component xoay theo thời gian
```ts
import { Component, Scene2D, type Time } from '../src/api'
class Spin extends Component {
  update(time: Time) {
    this.transform.rotation += 90 * time.deltaTime
  }
}
const scene = new Scene2D()
const obj = scene.create('rotor')
const spin = obj.addComponent(Spin)
scene.update(0.5)
console.log(obj.transform.rotation) // 45
spin.enabled = false
scene.dispose()
```

## 13 · Scene2D và thời gian

Đăng ký sceneModule trước module hiển thị. Tạo Scene2D mới trong create của mỗi phiên. Khi runtime đã điều phối scene, không gọi fixedUpdate hoặc update lần thứ hai.

### Time
`Time = { deltaTime: number, fixedDeltaTime: number, frameCount: number, fixedTime: number }`

Đồng hồ chỉ đọc của từng scene, đơn vị giây. deltaTime là thời lượng pha hiện hành. fixedDeltaTime là bước vật lý gần nhất. fixedTime cộng dồn các bước. frameCount đếm số lần update. Các giá trị khởi đầu bằng 0. Chép từng số nếu cần lưu lịch sử.

### Scene2D
`new Scene2D()`

Quản lý danh sách GameObject, đồng hồ và Physics2D riêng.

### Scene2D.physics
`scene.physics: Physics2D`

Thế giới vật lý gắn với các đối tượng trong scene.

### Scene2D.time
`scene.time: Time`

Tham chiếu tới đồng hồ hiện tại.

### Scene2D.create
`scene.create(name: string, tag = 'Untagged'): GameObject`

Tạo và đăng ký đối tượng. Ném lỗi nếu scene đã dispose.

### Scene2D.find
`scene.find(name: string): GameObject | undefined`

Trả đối tượng đang hoạt động đầu tiên có tên khớp chính xác.

### Scene2D.fixedUpdate
`scene.fixedUpdate(dt: number): void`

Nhận số giây dương hữu hạn. Tăng đồng hồ cố định, chạy component, mô phỏng vật lý và loại đối tượng đã hủy.

### Scene2D.update
`scene.update(seconds: number): void`

Nhận số giây hữu hạn không âm. Cập nhật đồng hồ khung hình, gọi update rồi lateUpdate.

### Scene2D.dispose
`scene.dispose(): void`

Hủy mọi đối tượng theo thứ tự ngược tạo. Sau đó scene ngừng cập nhật và không nhận thêm đối tượng.

### sceneModule
`sceneModule<S extends { scene: Scene2D }, C, E>(): GameModule<S, C, E>`

Tạo module có id scene2d. Nối pha simulate với fixedUpdate, present với update và đóng scene qua Scope khi restart, stop hoặc dispose. Runtime tạm dừng cả hai pha khi pause.

### Ví dụ · Đăng ký scene trong Runtime
```ts
import { Runtime, sceneModule, Scene2D } from '../src/api'
type State = { scene: Scene2D }
const game = new Runtime<State, never, never>({
  create: () => ({ scene: new Scene2D() }),
  modules: [sceneModule<State, never, never>()],
  hz: 60
})
game.start()
game.frame(1 / 30)
console.log(game.state.scene.time.frameCount) // 1 khung, 2 bước vật lý
game.dispose()
```

## 14 · Vật lý 2D và truy vấn

Mỗi đối tượng dùng tối đa một Rigidbody2D và một BoxCollider2D. Hộp song song với trục thế giới (AABB). Bộ giải rời rạc xét từng cặp hộp một lượt mỗi bước. Vật quá nhanh có thể xuyên qua nền mỏng. Dùng bước nhỏ và kiểm thử theo tốc độ thực tế.

### Rigidbody2D
`new Rigidbody2D(mass = 1)`

Gắn bằng addComponent. Khối lượng phải dương hữu hạn. Không có Rigidbody2D thì collider là vật cản tĩnh.

### Rigidbody2D.linearVelocity
`body.linearVelocity: Vector2`

Vận tốc theo trục thế giới, đơn vị px/s.

### Rigidbody2D.gravityScale
`body.gravityScale: number`

Hệ số nhân trọng lực, mặc định 1. Đặt 0 để bỏ trọng lực.

### Rigidbody2D.isKinematic
`body.isKinematic: boolean`

Khi true, mã ứng dụng điều khiển vị trí. Vật không chịu lực hoặc hiệu chỉnh va chạm. Đặt vận tốc về 0 khi bắt đầu kéo nếu muốn thả từ trạng thái đứng yên.

### Rigidbody2D.restitution
`body.restitution: number`

Độ nảy mặc định 0. Khi va chạm, chọn giá trị lớn hơn của các vật động và chặn trong 0–1.

### Rigidbody2D.addForce
`body.addForce(force: Vector2, mode: 'force' | 'impulse' = 'force'): void`

force cộng lực cho bước kế tiếp rồi xóa. impulse đổi vận tốc ngay theo xung lượng chia khối lượng. Vật kinematic bỏ qua cả hai chế độ.

### Rigidbody2D.integrate
`body.integrate(gravity: Vector2, dt: number): void`

Tính gia tốc, cập nhật vận tốc rồi dịch vị trí theo dt. Physics2D đã gọi hàm này trong simulate.

### BoxCollider2D
`new BoxCollider2D(size: Vector2)`

Kích thước đầy đủ theo X và Y, hai chiều dương hữu hạn. Cạnh hộp không xoay. Góc transform có ảnh hưởng tới vị trí offset.

### BoxCollider2D.offset
`box.offset: Vector2`

Độ lệch tâm trong tọa độ cục bộ, mặc định bằng 0.

### BoxCollider2D.isTrigger
`box.isTrigger: boolean`

True để nhận sự kiện chồng lấn mà không đẩy hai vật ra khỏi nhau.

### BoxCollider2D.center
`box.center: Vector2`

Tâm thế giới sau khi áp dụng transform cho offset.

### BoxCollider2D.halfSize
`box.halfSize: Vector2`

Nửa kích thước sau khi nhân worldScale.

### BoxCollider2D.contains
`box.contains(point: Vector2): boolean`

Kiểm tra một điểm trong hoặc trên cạnh hộp. Dùng để chọn vật khi kéo chuột.

### Physics2D
`new Physics2D(objects: readonly GameObject[])`

Tạo bộ mô phỏng tham chiếu danh sách đối tượng đã cấp. Nếu dùng Scene2D, truy cập scene.physics.

### Physics2D.gravity
`physics.gravity: Vector2`

Gia tốc mặc định (0, 720) px/s², hướng xuống.

### Physics2D.contacts
`physics.contacts: Bus<Contact2D>`

Đăng ký bằng on, giữ hàm trả về để hủy. Thông báo phát sau khi giải các cặp va chạm.

### Contact2D
`Contact2D = { a: BoxCollider2D, b: BoxCollider2D, phase: 'enter' | 'stay' | 'exit', trigger: boolean }`

enter khi bắt đầu tiếp xúc, stay khi tiếp tục chạm và exit khi tách. Cả hai hộp phải còn hoạt động để nhận exit. trigger đúng khi ít nhất một hộp là vùng kích hoạt.

### Physics2D.overlapPoint
`physics.overlapPoint(point: Vector2): BoxCollider2D | undefined`

Trả hộp đang bật đầu tiên chứa điểm, theo thứ tự đăng ký. Bao gồm cả trigger.

### Physics2D.raycast
`physics.raycast(origin: Vector2, direction: Vector2, distance = Infinity): RaycastHit2D | undefined`

Tìm hộp gần nhất dọc hướng đã chuẩn hóa. Tia bắt đầu trong hộp cho khoảng cách 0. Hướng bằng 0, khoảng cách âm hoặc không trúng trả undefined.

### RaycastHit2D
`RaycastHit2D = { collider: BoxCollider2D, point: Vector2, distance: number }`

Hộp trúng tia, điểm trúng trong thế giới và khoảng cách tính theo pixel logic.

### Physics2D.simulate
`physics.simulate(dt: number): void`

Tích phân các vật động, xử lý chồng lấn và phát sự kiện. dt phải dương hữu hạn. Scene2D tự gọi một lần mỗi bước cố định.

### Ví dụ · Thả hộp xuống nền và dò bằng tia
```ts
import { Scene2D, Vector2, Rigidbody2D, BoxCollider2D } from '../src/api'
const scene = new Scene2D()
const ground = scene.create('ground')
ground.transform.position = new Vector2(100, 200)
ground.addComponent(BoxCollider2D, new Vector2(200, 20))
const box = scene.create('box')
box.transform.position = new Vector2(100, 50)
box.addComponent(BoxCollider2D, new Vector2(20, 20))
box.addComponent(Rigidbody2D)
const off = scene.physics.contacts.on(e => {
  if (e.phase === 'enter') console.log('Chạm nền')
})
for (let i = 0; i < 60; i++) scene.fixedUpdate(1 / 60)
const hit = scene.physics.raycast(new Vector2(100, 0), new Vector2(0, 1))
console.log(hit?.collider.gameObject.name) // box
off()
scene.dispose()
```
