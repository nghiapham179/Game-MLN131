# Đuổi hình bắt chữ · VNR202

Game show **đuổi hình bắt chữ** chạy trên **một màn hình** cho bài thuyết trình của **Nhóm 6 – VNR202: Đường lối kháng chiến toàn quốc chống thực dân Pháp và quá trình đẩy mạnh kháng chiến đến thắng lợi (1946–1954)**. Người dẫn bấm trên laptop nối máy chiếu, khán giả bên dưới giơ tay đoán. Không cần điện thoại, không cần đăng nhập.

- `Ảnh/VNR202/`: thư mục bạn chuẩn bị ảnh (xem bên dưới).
- `hinh/` và `server/data/questions.json`: do lệnh `npm run nap-anh` tạo ra từ `Ảnh/VNR202/`. Hiện có 7 câu: Tối Hậu Thư, Kháng Chiến, Toàn Diện, Lâu Dài, Tự Lực, Hậu Phương, Bí Mật.
- `client/src/lib/show.ts`: luật và diễn biến game (60 giây, mở chữ gợi ý, câu dự phòng).
- `client/src/pages/Show.tsx`: giao diện game show.
- `Tổng hợp nội dung bài Nhóm 6.md`: nội dung bài (nguồn cho thẻ "Kiến thức").

## Chuẩn bị ảnh

```
Ảnh/VNR202/
  1. Tối Hậu Thư/          ← tên thư mục là đáp án; số ở đầu để sắp thứ tự câu
    1.jpg                  ← các hình ghép lại, xếp theo tên file từ trái sang phải
    2.webp
    3.webp
    giai-thich.txt         ← (tuỳ chọn) nội dung thẻ "Kiến thức" khi lật đáp án
  2. Kháng Chiến/
  ...
```

- Tối đa 8 câu chính (8 thư mục đầu), thư mục thứ 9 trở đi là câu dự phòng. Thư mục chưa có ảnh được bỏ qua; ảnh để trong thư mục con (ví dụ `khong-dung/`) cũng được bỏ qua.
- Mỗi câu 1–4 hình. Thứ tự hình theo tên file, nên đặt số ở đầu (`1-…`, `2-…`).
- Không có `giai-thich.txt` thì game dùng giải thích có sẵn cho các từ khoá của bài (tối hậu thư, kháng chiến, toàn diện, lâu dài, tự lực, hậu phương, bí mật, công khai, hiệp định, Điện Biên Phủ…), viết theo file tổng hợp nội dung của nhóm.
- Ảnh nên dưới 500 KB.

Rồi chạy:

```powershell
npm run nap-anh -- --xem
```

```powershell
npm run nap-anh
```

Lệnh đầu chỉ xem trước. Lệnh sau chép ảnh sang `hinh/` với tên số kèm mã băm (`1-1-a3f9c2d1.webp`…) để đường dẫn không lộ đáp án và đổi ảnh thì trình duyệt không dùng lại ảnh cũ, rồi ghi `server/data/questions.json`. Ảnh trên 500 KB nên nén lại trước khi push.

## Chạy

```powershell
npm install
npm run build
npm start
```

Mở `http://localhost:3001`. Trên Render: mở link của service.

## Điều khiển (người dẫn)

| Phím | Nút trên màn hình | Việc |
|---|---|---|
| `Space` / `Enter` | Bắt đầu · Lật đáp án · Câu tiếp | Nút chính |
| `H` | Mở thêm 1 chữ | Mở thêm chữ cái gợi ý bất kỳ lúc nào |
| `P` | Tạm dừng / Tiếp tục | Dừng đồng hồ |
| `+` | +15 giây | Cộng giờ |
| `←` `→` | Câu trước / câu sau | |
|  | Câu dự phòng | Thay câu đang chơi bằng câu dự phòng |
| `F` | ⛶ (góc phải dưới) | Toàn màn hình |

Diễn biến mỗi câu: hiện hình và ô chữ, đồng hồ 60 giây. Còn 30 giây và 15 giây máy tự mở thêm một chữ cái. Có người đoán đúng thì bấm **Lật đáp án**; hết giờ thì máy tự lật. Sau đó hiện thẻ "Kiến thức", bấm **Câu tiếp**. Hết câu cuối là màn tổng kết các từ khoá.

Lỡ tải lại trang giữa chừng: game giữ nguyên câu đang chơi và tạm dừng đồng hồ, bấm `P` để chạy tiếp.

## Kiểm tra

```powershell
npm test         # luật game: mở chữ theo giờ, tạm dừng, cộng giờ, chuyển câu, câu dự phòng, định dạng bộ câu hỏi
npm run typecheck
```

## Deploy lên Render (miễn phí)

Repo đã nối Render qua `render.yaml`: push lên GitHub là Render tự build lại. Gói miễn phí **ngủ sau 15 phút không dùng**, hãy mở trang trước giờ chiếu khoảng 10 phút (trang cũng tải trước toàn bộ ảnh).
