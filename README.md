# Đấu trường Dân tộc · MLN131

Game đối kháng 6 đội cho phần thuyết trình **Chương 6 – I. Dân tộc trong thời kỳ quá độ lên CNXH**.

- `content/noi-dung-dan-toc.md`: nội dung thuyết trình (từ slide 153–164) kèm ý nói.
- `server/data/questions.json`: 12 câu chính, 3 câu dự phòng, 1 câu phân định.
- `shared/classes.ts`, `shared/config.ts`: chỉ số 6 class và sát thương theo vòng.

## Ba màn hình

| Đường dẫn | Ai dùng | Mở ở đâu |
|---|---|---|
| `/screen` | Máy chiếu | Laptop nối máy chiếu, bấm F11 cho toàn màn hình |
| `/host?key=<HOST_KEY>` | Người dẫn | Điện thoại người dẫn hoặc tab thứ 2 |
| `/play` | Mỗi đội 1 điện thoại | Quét QR trên màn chiếu |

Mã người dẫn mặc định khi chạy local là `mln131`. Khi deploy, đặt biến môi trường `HOST_KEY`.

## Chạy trên máy

```powershell
npm install
npm run dev
```

Mở `http://localhost:5173/screen`. Điện thoại cùng wifi vào `http://<IP-laptop>:5173/play`.

Chạy giống bản deploy (một cổng 3001):

```powershell
npm run build
npm start
```

## Kiểm tra

```powershell
npm test            # 23 test cho engine tính sát thương
npm run simulate    # mô phỏng 2000 ván, in tỉ lệ thắng theo class
npm run bots        # 6 bot chơi trọn một trận qua socket (cần server đang chạy ở 3001)
```

## Deploy lên Render (miễn phí)

1. Đưa thư mục này lên một repo GitHub.
2. Trên Render: **New → Blueprint**, chọn repo. Render đọc `render.yaml`.
3. Nhập `HOST_KEY` (mã người dẫn) khi được hỏi.
4. Xong sẽ có một URL dạng `https://mln131-dan-toc-game.onrender.com`.

Gói miễn phí sẽ **ngủ sau 15 phút không dùng** và mất khoảng 30–60 giây để thức dậy. Hãy mở `/screen` trước giờ chơi khoảng 10 phút.

## Kịch bản điều khiển trong buổi

1. Mở `/screen` trên máy chiếu, bật âm thanh bằng nút góc phải dưới.
2. Các đội quét QR, nhập mã phòng, chọn class.
3. Trên `/host`: **Bắt đầu** → màn chiếu giới thiệu 6 class → **Vào câu 1**.
4. Mỗi câu: chờ hết 30 giây (hoặc đủ đội chốt thì tự khoá) → **Công bố đáp án** → chờ màn chiếu diễn đòn và hiện thẻ "Kiến thức" → **Câu tiếp**.
5. Sự cố:
   - Câu có vấn đề: **Câu dự phòng** (còn 3 câu) hoặc **Bỏ qua câu**.
   - Công bố nhầm: **Hoàn tác bước vừa rồi**.
   - Điện thoại đội bị hỏng: **Gỡ máy** rồi cho máy khác nhận lại đội (chỉ trong sảnh chờ) hoặc chỉnh máu tay bằng nút ±.
   - Máy chủ khởi động lại: trạng thái được khôi phục từ snapshot.

## Luật tóm tắt

- Đúng: mỗi đáp án đúng gây sát thương lên đội mục tiêu (V1: 5, V2: 6, V3: 7 × hệ số class).
- Sai: mỗi đáp án sai tự mất máu (V1–2: 3, V3: 4).
- Hoàn hảo (đủ đáp án đúng, không sai): hồi 5 máu.
- Không chọn mục tiêu: tự đánh đội nhiều máu nhất.
- Còn 1 đội: thắng. Hết 12 câu: nhiều máu nhất thắng. Các đội cuối cùng bị loại cùng lúc: đội bị đánh lố ít hơn thắng. Hoà tuyệt đối: câu phân định.
