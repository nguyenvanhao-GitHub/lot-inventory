# Triển khai trên một máy chủ

Cần máy chủ Linux có Docker, từ 2 GB RAM, và một tên miền trỏ về máy đó. Mở cổng 80 và 443.

## Lần đầu

```bash
git clone <địa chỉ repo> lot-inventory && cd lot-inventory
cp .env.production.example .env.production
nano .env.production        # điền tên miền, và ba chuỗi tạo bằng: openssl rand -hex 32
chmod 600 .env.production

alias dc='docker compose --env-file .env.production -f docker-compose.prod.yml'
dc up -d --build
dc ps                       # migrate phải là Exited (0), các dịch vụ khác là running
```

Tạo tài khoản quản lý đầu tiên. Mật khẩu chỉ hiện một lần:

```bash
dc run --rm api node dist/commands/create-user.js email@cua-ban.vn "Họ tên" MANAGER
```

Mở `https://<tên miền>`. Lần đầu Caddy cần khoảng một phút để xin chứng chỉ.

Nếu đây là bản demo cho nhà tuyển dụng xem, nạp dữ liệu mẫu **trước khi** tạo tài khoản khác:

```bash
dc run --rm -e ALLOW_DEMO_SEED=true -e DEMO_PASSWORD='<mật khẩu cho người xem>' api node dist/commands/seed-demo.js
```

## Cập nhật

```bash
git pull
dc up -d --build            # migration tự chạy trước khi API khởi động
```

## Sao lưu và khôi phục

Dịch vụ `backup` ghi một file `.dump` vào thư mục `backups/` khi khởi động và mỗi 24 giờ, giữ 14 ngày. File này nằm cùng máy với database, nên hãy chép định kỳ sang nơi khác.

Thử khôi phục vào một database tạm, không đụng tới database đang chạy:

```bash
dc exec postgres createdb -U app restore_check
dc exec -T postgres pg_restore -U app --no-owner -d restore_check < backups/<file>.dump
dc exec postgres psql -U app -d restore_check -c 'SELECT count(*) FROM stock_movements'
dc exec postgres dropdb -U app restore_check
```

## Khi có sự cố

| Dấu hiệu | Kiểm tra |
| --- | --- |
| Web báo máy chủ chưa phản hồi | `dc logs api --tail 50` |
| Báo cáo ghi còn phiếu chưa được cộng và số không giảm | `dc logs worker --tail 50`, rồi `dc restart worker` |
| Log worker có tin lỗi 3 lần | Sửa nguyên nhân, cập nhật, rồi `dc run --rm api node dist/commands/replay-dead-letters.js` |
| Nghi số liệu báo cáo sai | `dc run --rm api node dist/commands/rebuild-daily-flows.js` |
| Đối soát ra dòng lệch | Có người sửa thẳng database. Sổ `stock_movements` là số đúng |
