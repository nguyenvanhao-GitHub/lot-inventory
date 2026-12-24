# Đo truy vấn trên 1 triệu dòng sổ

Chạy lại bằng `npm run bench` trong thư mục `api`. Lệnh tự tạo database `lot_inventory_bench`, nạp dữ liệu ở lần đầu rồi đo. Code nằm ở `api/src/commands/benchmark.ts`.

## Kết quả

| Truy vấn | Trước | Sau | Cách tối ưu |
| --- | --- | --- | --- |
| Báo cáo nhập xuất tồn 30 ngày | 270 ms | 32 ms | bảng `daily_flows` cộng sẵn theo ngày |
| Lịch sử một lô | 57 ms | 2 ms | index `(lot_id, id)` |
| Trang đầu danh sách phiếu | 119 ms | 19 ms | index `(created_at DESC, id)` |

Máy đo: máy ảo Linux 2 nhân, PostgreSQL 16.16, dữ liệu đã nằm trong bộ nhớ đệm. Mỗi số là trung vị của 15 lần đo. **Số trên máy khác sẽ khác**, nên trước khi dùng con số nào ở nơi khác, hãy chạy lại trên máy của bạn và ghi kèm cấu hình.

## Dữ liệu

250.000 phiếu, mỗi phiếu 4 lô, trải trên 365 ngày, 2 kho, 250 sản phẩm và 1.000 lô.

Sổ có 1.000.000 dòng, `daily_flows` có 182.608 dòng. Tức mỗi sản phẩm ở mỗi kho có khoảng 5 dòng sổ một ngày. Tỉ lệ này quyết định mức cải thiện của báo cáo: với 1.000 sản phẩm ở 4 kho thì đo được chỉ nhanh gấp 2 lần, vì `daily_flows` khi đó gần bằng sổ.

## Cách đo

- Báo cáo: so câu cộng thẳng từ `stock_movements` với câu đọc `daily_flows`. Kết quả của hai câu đã được so từng sản phẩm và khớp nhau.
- Hai truy vấn còn lại: bỏ index trong một transaction, đo, rồi rollback. Câu truy vấn giữ nguyên.

## Vì sao báo cáo nhanh hơn

`EXPLAIN (ANALYZE)` của hai câu, rút gọn phần sắp xếp và gộp:

```text
Trước: Execution Time: 455 ms
  Hash Join (actual rows=333333 loops=3)
    Parallel Seq Scan on stock_movements m (actual rows=333333 loops=3)

Sau: Execution Time: 55 ms
  Partial HashAggregate (actual rows=250 loops=2)
    Parallel Seq Scan on daily_flows (actual rows=91304 loops=2)
```

Cả hai đều phải đọc hết bảng, vì tồn đầu kỳ là tổng của mọi ngày trước đó. Cách mới nhanh hơn vì đọc 182.608 dòng thay cho 1 triệu dòng, và không phải nối với bảng `lots`. Số ở đây lớn hơn bảng kết quả vì `EXPLAIN ANALYZE` tự nó tốn thời gian đo từng bước, và câu này chỉ chạy một lần.

## Thời gian lập phiếu

Phiếu xuất 10 dòng qua HTTP, 60 lần liên tiếp trên cùng máy: trung vị 23 ms, 95% dưới 39 ms. Mục tiêu đặt ra là dưới 300 ms.

## Cái giá phải trả

`daily_flows` được worker cập nhật sau phiếu một chút. Màn hình báo cáo ghi rõ còn bao nhiêu phiếu chưa được cộng. Mỗi index cũng làm việc ghi chậm hơn một ít, nên chỉ thêm index cho truy vấn có thật.
