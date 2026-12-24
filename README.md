# Lot Inventory

Quản lý kho theo lô, quét QR. Nhiều người xuất cùng một lô cùng lúc thì tồn kho vẫn không âm, và mọi thay đổi đều truy lại được trong sổ.

[Quy tắc và yêu cầu](docs/DAC-TA.md) | [Triển khai](docs/DEPLOY.md) | [Kết quả đo](docs/BENCHMARK.md)

![Màn hình tồn kho](docs/anh/ton-kho.png)

## Làm được gì

- Nhập, xuất, hủy hàng theo lô. Phiếu sai thì lập phiếu đảo, không sửa hay xóa lịch sử.
- Gợi ý lô hết hạn trước để xuất trước (FEFO). Nhắc khi chọn lô không phải lô gần hết hạn nhất, và chặn xuất lô đã hết hạn.
- In nhãn QR cho lô và quét bằng camera điện thoại để thêm vào phiếu.
- Báo cáo nhập, xuất, tồn theo ngày. Đối soát sổ với tồn. Cảnh báo hàng dưới mức tối thiểu.
- Hai vai trò: thủ kho và quản lý.

## Cách giải quyết các vấn đề khó

| Vấn đề | Cách làm | Test |
| --- | --- | --- |
| Hai người cùng xuất những hộp cuối cùng | Khóa dòng tồn bằng `SELECT ... FOR UPDATE` rồi mới kiểm tra, thêm `CHECK (quantity >= 0)` | T-01 |
| Hai phiếu khóa chéo nhau gây deadlock | Mọi phiếu khóa lô theo cùng thứ tự id | T-04 |
| Mạng lỗi, bấm nút hai lần | Header `Idempotency-Key` và ràng buộc UNIQUE | T-05 |
| Lưu phiếu xong nhưng không gửi được tin sang RabbitMQ | Ghi sự kiện vào bảng outbox trong cùng transaction, worker gửi sau | worker tắt, lập 100 phiếu, bật lại |
| RabbitMQ giao một tin hai lần | Ghi `processed_events` cùng transaction với kết quả | nhận trùng một tin |
| Tin lỗi làm kẹt hàng đợi | Thử 3 lần rồi chuyển sang dead-letter queue | tin không xử lý được |

```text
Trình duyệt ── Next.js
     │
     └─ /api ── NestJS ── PostgreSQL ── (outbox) ── worker ── RabbitMQ
                                                       │          │
                                                       └──────────┘
                                                 cảnh báo, số liệu báo cáo
```

API không gọi thẳng RabbitMQ. RabbitMQ hoặc worker dừng thì kho vẫn nhập xuất bình thường, chỉ báo cáo và cảnh báo cập nhật chậm.

## Mô hình dữ liệu

```mermaid
erDiagram
    products ||--o{ lots : "có"
    warehouses ||--o{ stock_documents : "lập tại"
    users ||--o{ stock_documents : "lập"
    stock_documents ||--|{ stock_movements : "gồm"
    lots ||--o{ stock_movements : "thay đổi"
    lots ||--o{ stock_balances : "tồn"
    warehouses ||--o{ stock_balances : "chứa"
    stock_documents |o--o| stock_documents : "đảo"
```

`stock_movements` là sổ gốc, chỉ được thêm dòng (trigger chặn sửa và xóa). `stock_balances` là số tồn tính sẵn để đọc nhanh và để khóa. Đối soát kiểm tra hai bảng luôn khớp nhau.

## Ba quyết định kỹ thuật

- **Khóa dòng trong PostgreSQL thay vì Redis lock.** Khóa nằm cùng chỗ với dữ liệu và tự nhả khi transaction kết thúc. Đổi lại, nhiều người cùng xuất một lô phải chờ nhau.
- **Lưu cả sổ và tồn.** Đọc tồn nhanh mà vẫn truy được lịch sử. Đổi lại, hai nơi có thể lệch nếu code sai, nên có đối soát.
- **Tách báo cáo và cảnh báo ra worker.** Lập phiếu không phải chờ chúng. Đổi lại, số liệu báo cáo trễ một chút, và phải xử lý tin trùng, tin lỗi.

## Chạy trên máy

Cần Node.js 22 trở lên và Docker Desktop. Các lệnh dưới đây dùng cho PowerShell.

```powershell
docker compose up -d --wait

cd api
npm ci
Copy-Item .env.example .env
npm run migration:run
npm run seed
npm run start:dev
```

Mở cửa sổ thứ hai cho worker, và cửa sổ thứ ba cho web:

```powershell
cd api
npm run worker:dev
```

```powershell
cd web
npm ci
npm run dev
```

Mở http://localhost:3000. Hai tài khoản mẫu là `thukho@demo.vn` và `quanly@demo.vn`, mật khẩu là `DEMO_PASSWORD` trong `api/.env`.

| Dịch vụ | Địa chỉ |
| --- | --- |
| Web | http://localhost:3000 |
| API | http://localhost:4000/api/health |
| PostgreSQL | 127.0.0.1:5440, `app` / `app` |
| Trang quản trị RabbitMQ | http://localhost:15673, `app` / `app` |

### Thử quét QR bằng điện thoại

Trình duyệt chỉ cho dùng camera qua HTTPS. Chạy `npm run dev:https` thay cho `npm run dev`, rồi mở `https://<địa chỉ IP của máy tính>:3000` trên điện thoại cùng mạng Wi-Fi và bỏ qua cảnh báo chứng chỉ. In nhãn hoặc mở nhãn trên màn hình máy tính để quét.

## Kiểm tra

```powershell
cd api
npm run lint
npm run typecheck
npm test
```

Test chạy với PostgreSQL và RabbitMQ thật, không giả lập. Test dùng database riêng `lot_inventory_test`, xóa dữ liệu trong đó sau mỗi lần chạy, và từ chối chạy nếu tên database không kết thúc bằng `_test`.

## Lệnh khác trong `api`

| Lệnh | Việc |
| --- | --- |
| `npm run user:create -- email "Họ tên" KEEPER` | Tạo tài khoản, vai trò là `KEEPER` hoặc `MANAGER` |
| `npm run flows:rebuild` | Tính lại số liệu báo cáo từ sổ |
| `npm run dlq:replay` | Đưa tin lỗi trở lại hàng đợi sau khi đã sửa nguyên nhân |
| `npm run bench` | Đo truy vấn trên 1 triệu dòng, dùng database riêng |

## Chưa làm

- Chuyển hàng giữa hai kho, kiểm kê, nhập danh mục từ Excel.
- Màn hình quản lý người dùng. Hiện tạo tài khoản bằng lệnh.
- Giới hạn đăng nhập sai nằm trong bộ nhớ của API, nên chỉ đúng khi chạy một bản API.
- Tổng tồn để so với mức tối thiểu có tính cả hàng đã hết hạn chưa hủy.
