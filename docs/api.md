# API module của Fault

[Tra cứu API ngoại tuyến](index.html) · [Cú pháp và mô tả](reference.md)

## Luồng thực thi

```text
Thiết bị → Input → dispatch(command) → hàng đợi
                                         ↓
                input → simulate → resolve    mỗi tick
                                         ↓
                                      present mỗi khung hình
```

Các pha chạy tuần tự trên luồng chính của trình duyệt. Phaser truyền thời lượng theo mili giây. Hàm `Runtime.frame` nhận giây. Mặc định mô phỏng 60 tick/giây và giới hạn 6 tick mỗi khung hình. Khi tab bị treo lâu, thời gian dư bị bỏ để tránh lặp bù vô hạn.

Một module khai báo `id` duy nhất và `requires` nếu phụ thuộc module khác. Runtime kiểm tra tên trùng, thiếu phụ thuộc và chu trình trước khi khởi tạo. Thứ tự phụ thuộc áp dụng bên trong từng pha. Mọi module hoàn tất input trước khi bắt đầu simulate. Module cùng mức được duyệt theo thứ tự đăng ký nếu không có ràng buộc khác.

## Ví dụ module

```ts
import { Runtime, type GameModule } from '../src/api'

type State = { score: number }
type Command = { type: 'award', points: number }
type Event = { type: 'scoreChanged', score: number }

const scoring: GameModule<State, Command, Event> = {
  id: 'scoring',
  input({ state, commands, events }) {
    for (const command of commands) {
      if (!Number.isSafeInteger(command.points) || command.points <= 0) continue
      state.score += command.points
      events.emit({type: 'scoreChanged', score: state.score})
    }
  }
}

const runtime = new Runtime<State, Command, Event>({
  create: () => ({score: 0}),
  modules: [scoring]
})
runtime.start()
runtime.dispatch({ type: 'award', points: 10 })
runtime.frame(1 / 60)
console.log(runtime.state.score)
runtime.dispose()
```

## Hợp đồng vòng đời

| API | Hành vi |
|---|---|
| `start()` | Từ idle, tạo state và scope mới, gọi setup. Nếu setup lỗi, dọn tài nguyên đã đăng ký |
| `dispatch(command)` | Trả true khi đang chạy. Lệnh phát sinh trong một tick được xử lý ở tick sau |
| `frame(seconds)` | Chia thời gian thành các bước cố định. Mỗi tick có cùng danh sách lệnh cho ba pha. present nhận state, hệ số nội suy và thời lượng khung đầu vào theo giây |
| `pause() / resume()` | Ngừng hoặc chạy tiếp, xóa lệnh chờ khi dừng, gọi hook của module |
| `stop()` | Thu hồi scope theo thứ tự ngược rồi trở về idle |
| `restart()` | Stop rồi start, tạo lại state qua create |
| `dispose()` | Kết thúc vĩnh viễn instance, có thể gọi nhiều lần |

Trong `setup({scope,events})`, đăng ký bằng `scope.own(events.on(handler))`. Callback do Bus trả về hủy đăng ký. Bus phát đồng bộ. Đặt trạng thái thay đổi theo phiên trong state hoặc tạo lại khi setup. Hàm `present` chỉ đọc state. TypeScript Readonly ở đây chỉ bảo vệ cấp ngoài. Tránh ghi trực tiếp dữ liệu lồng nhau. Đăng ký tài nguyên DOM bằng AbortController như trong app.ts. Tách I/O bất đồng bộ khỏi tick và gửi kết quả vào dispatch.

## Module có sẵn

- `bindMouse(canvas, size, emit, options)` nhận kích thước logic `{width,height}` và phát `MouseCommand` theo tọa độ canvas, kể cả khi CSS co giãn. Truyền `{signal, enabled, threshold}` với AbortSignal, hàm kiểm tra trạng thái và ngưỡng kéo mặc định 4 pixel CSS. Thả chuột trái dưới ngưỡng tạo `click`. Vượt ngưỡng tạo `dragStart` tại điểm nhấn, tiếp theo là `drag` và `dragEnd`. Mất quyền bắt con trỏ tạo `dragCancel`. Gọi hàm trả về để hủy thao tác hiện tại hoặc abort để gỡ listener. Module mô phỏng quyết định vật thể nào được kéo.

- `player`, `move`, `Health`, `spawn` và `think` xử lý chuyển động, sát thương và hành vi cận chiến, tầm xa hoặc bay. Điều chỉnh thông số trong `modules/tuning.ts`. `Controls` chỉ yêu cầu pressed và down.
- `tileSchema` kiểm tra map Tiled 16 px với lớp Ground, ID 0–3. `surfaces` tạo hình chữ nhật, ID 3 là nền một chiều. `overhead`, `aim`, `tapTarget` và `PushBoard` hỗ trợ di chuyển từ trên xuống, ngắm, chọn ô và hoàn tác đẩy hộp.
- `Inventory({coin:99,key:1},8)` dùng giới hạn chồng do dự án cấp. Tạo bằng new. `add`, `move`, `remove`, `use` trả boolean. Truyền true ở đối số thứ ba của move để tách chồng. `snapshot` trả bản sao và `restore` kiểm tra dữ liệu trước khi thay.
- `Quest` nhận hai hàm `complete` và `reward` trả boolean. Gọi `accept`, `check` khi điều kiện thay đổi và `claim` khi nhận thưởng. Nếu phần thưởng chưa cấp được, có thể thử lại.
- `Sound` nhận thiết lập và hai dãy tần số tùy chọn. Gọi `unlock` từ thao tác người dùng, `tick` khi cập nhật và `destroy` khi đóng ứng dụng. Mặc định không có bản nhạc.
- `Repository<T>` nhận Store, namespace, codec có `parse(unknown)` và hàm tạo mặc định. `load(slot)` đọc bản chính, thử bản sao khi dữ liệu hỏng, rồi dùng mặc định. `save(data,slot)` xếp hàng ghi theo từng instance. Slot bắt đầu từ 1. `encode` và `decode` dùng chung codec. Để đổi phiên bản, kiểm tra schema cũ, chuyển đổi và kiểm tra schema mới trong parse. Xem `starter/simulation.ts` để lấy ví dụ schema Zod.

## Tích hợp Scene2D

1. Tạo `scene: new Scene2D()` trong hàm tạo state. Mỗi lần restart cần một scene mới.
2. Dùng `scene.create(name)` và `obj.addComponent(MyScript)`. Tránh truy cập chủ sở hữu trong constructor. Dùng `awake()` sau khi gắn.
3. Đăng ký `sceneModule<State, Command, Event>()` sau module nhận lệnh và trước module vẽ. Component xử lý lực trong `fixedUpdate`. Sau đó Physics2D xử lý tích phân và tiếp xúc. Mỗi khung gọi `update` rồi `lateUpdate` trước khi view đọc tọa độ.
4. Với vật động, chỉ gắn một Rigidbody2D và một BoxCollider2D. Sàn tĩnh chỉ cần collider. Khi kéo, đặt `isKinematic = true` và xóa vận tốc. Khi thả hoặc hủy kéo, trả về false. Xem `src/starter/simulation.ts` và `src/starter/view.ts`.
5. Lưu hàm hủy từ `scene.physics.contacts.on(...)` và gọi trong `onDestroy`. Runtime tự dispose scene qua Scope. Khi tự chạy Scene2D ngoài Runtime, chủ động gọi dispose.

Fault dùng các khái niệm từ [Unity 6000.7 Script Reference](https://docs.unity.com/en-us/engine/6000.7/script-reference), gồm [GameObject](https://docs.unity.com/en-us/engine/6000.7/script-reference/unityengine/gameobject), [MonoBehaviour](https://docs.unity.com/en-us/engine/6000.7/script-reference/unityengine/monobehaviour), [Transform](https://docs.unity.com/en-us/engine/6000.7/script-reference/unityengine/transform) và [Physics2D](https://docs.unity.com/en-us/engine/6000.7/script-reference/unityengine/physics2d). Đây là API TypeScript riêng, dùng camelCase và trục Y hướng xuống. Transform truyền vị trí, góc và tỉ lệ đồng nhất. Quan hệ cha con không truyền trạng thái bật hoặc hủy. Vật lý dùng hộp thẳng trục và một lượt xét từng cặp, phù hợp cảnh nhỏ. Chưa hỗ trợ va chạm liên tục, mô men xoắn hoặc nhập script C#.

## Tích hợp dự án

Đặt kiểu state, command và event của dự án trong một thư mục riêng. Thay phần đăng ký module ở app.ts và đổi namespace lưu. Giữ mô phỏng độc lập với DOM, Phaser và thiết bị. ESLint kiểm tra hướng import giữa các tầng. Bổ sung test mô phỏng bằng cách tạo Runtime với các module logic, gọi dispatch và frame trực tiếp. File `tests/runtime.test.ts` kiểm tra phụ thuộc, khởi tạo lỗi, tạm dừng, restart, lưu trữ và giới hạn số bước.

