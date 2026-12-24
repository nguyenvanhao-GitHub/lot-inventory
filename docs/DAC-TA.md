# Quy tắc và yêu cầu

Các mã BR, FR và T dưới đây được nhắc tới trong comment của code và tên test.

## Quy tắc nghiệp vụ

| Mã | Quy tắc |
| --- | --- |
| BR-01 | Tồn kho tính theo cặp (kho, lô) và không bao giờ nhỏ hơn 0. |
| BR-02 | Mỗi thay đổi tồn là một dòng mới trong sổ. Không sửa, không xóa dòng cũ. |
| BR-03 | Tồn hiện tại của một lô ở một kho bằng tổng các dòng sổ của lô đó ở kho đó. |
| BR-04 | Phiếu có nhiều dòng thì thành công toàn bộ hoặc không ghi dòng nào. |
| BR-05 | Khi gợi ý xuất, lô có hạn gần nhất đứng trước, lô không có hạn đứng cuối. |
| BR-06 | Lô còn dùng được đến hết ngày hết hạn, theo giờ Việt Nam. Quá ngày đó chỉ quản lý được xuất hủy, bắt buộc ghi lý do. |
| BR-07 | Phiếu sai được sửa bằng một phiếu đảo. Mỗi phiếu chỉ đảo được một lần, phiếu đảo không đảo tiếp. |
| BR-08 | Gửi lại cùng một yêu cầu lập phiếu (cùng khóa chống trùng) chỉ tạo một phiếu. |
| BR-09 | Số lượng là số nguyên dương, tính theo đơn vị nhỏ nhất của sản phẩm. |

Đảo một phiếu nhập cũng là một lần trừ tồn. Nếu hàng đã xuất bớt và tồn không đủ, hệ thống từ chối theo BR-01.

## Yêu cầu chức năng

| Mã | Yêu cầu | Quyền |
| --- | --- | --- |
| FR-01 | Đăng nhập, đăng xuất | Tất cả |
| FR-02 | Thêm, sửa, ngừng dùng sản phẩm | Quản lý |
| FR-03 | Thêm, sửa, ngừng dùng kho | Quản lý |
| FR-04 | Tạo lô và in nhãn QR | Tất cả |
| FR-05 | Lập phiếu nhập nhiều dòng | Tất cả |
| FR-06 | Lập phiếu xuất nhiều dòng. Xuất hủy chỉ dành cho quản lý | Tất cả |
| FR-07 | Gợi ý lô khi xuất | Tất cả |
| FR-08 | Xem tồn kho và lịch sử của lô | Tất cả |
| FR-09 | Lập phiếu đảo | Quản lý |
| FR-10 | Báo cáo nhập, xuất, tồn theo khoảng ngày | Quản lý |
| FR-11 | Đối soát sổ và tồn | Quản lý |
| FR-12 | Cảnh báo hàng dưới mức tối thiểu | Quản lý |
| FR-13 | Liệt kê lô hết hạn trong 30 ngày tới | Tất cả |

## Test chính

| Mã | Tình huống | Kết quả mong đợi | Quy tắc |
| --- | --- | --- | --- |
| T-01 | Lô còn 10, 50 yêu cầu cùng xuất 1 | 10 thành công, 40 báo thiếu hàng, tồn 0 | BR-01 |
| T-02 | Sau T-01, so tổng sổ với tồn | Bằng nhau | BR-03 |
| T-03 | Phiếu 2 dòng, dòng thứ hai thiếu hàng | Tồn của cả hai lô giữ nguyên, không có phiếu | BR-04 |
| T-04 | Các phiếu cùng lúc ghi lô theo thứ tự ngược nhau | Không có lỗi deadlock | BR-01 |
| T-05 | Gửi 5 lần cùng khóa chống trùng, cùng lúc | Một phiếu duy nhất, 5 kết quả giống nhau | BR-08 |
| T-06 | Xuất lô hết hạn hôm qua, rồi lô hết hạn hôm nay | Lô đầu bị từ chối, lô sau được xuất | BR-06 |
| T-07 | Đảo một phiếu hai lần | Lần hai báo đã đảo | BR-07 |
| T-08 | Sửa trực tiếp một dòng sổ bằng SQL | Database từ chối | BR-02 |

## Mã lỗi của API

Mọi lỗi có dạng `{ code, message, details }`. Client dựa vào `code`.

| HTTP | Mã | Khi nào |
| --- | --- | --- |
| 400 | VALIDATION_FAILED | Sai định dạng, số lượng không nguyên dương, một lô xuất hiện hai lần trong phiếu |
| 401 | UNAUTHENTICATED | Chưa đăng nhập hoặc phiên hết hạn |
| 403 | FORBIDDEN | Không đủ quyền |
| 404 | NOT_FOUND | Không có kho, lô hoặc phiếu |
| 409 | INSUFFICIENT_STOCK | Tồn không đủ, kèm số còn lại của từng lô |
| 409 | ALREADY_REVERSED | Phiếu đã được đảo |
| 409 | IDEMPOTENCY_KEY_REUSED | Cùng khóa chống trùng nhưng nội dung khác |
| 409 | DUPLICATE | Trùng SKU, mã kho hoặc mã lô |
| 422 | LOT_EXPIRED | Xuất thường một lô đã hết hạn |
| 422 | INACTIVE | Kho hoặc sản phẩm đã ngừng dùng |
| 429 | TOO_MANY_ATTEMPTS | Đăng nhập sai 5 lần trong 15 phút |
