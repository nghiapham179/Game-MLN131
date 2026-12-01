# Đấu trường Dân tộc · MLN131

Game đối kháng 6 đội cho phần thuyết trình **Chương 6 – I. Dân tộc trong thời kỳ quá độ lên CNXH**.

- `content/noi-dung-dan-toc.md`: nội dung thuyết trình (từ slide 153–164) kèm ý nói.
- `server/data/questions.json`: 8 câu chính (7 câu xếp thẻ + câu chốt điền từ), 7 câu dự phòng, 1 câu phân định. Sửa câu hỏi ngay trong file này; `npm test` sẽ báo nếu sai định dạng.
- `server/src/game/grade.ts`: chấm câu xếp thẻ và câu điền từ.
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
npm test            # 30 test: engine tính sát thương, chấm bài, định dạng bộ câu hỏi
npm run simulate    # mô phỏng 2000 ván, in tỉ lệ thắng theo class
npm run bots        # 6 bot chơi trọn một trận qua socket (cần server đang chạy ở 3001)
npm run e2e         # 58 case đầu-cuối (tự bật server riêng ở cổng 3123, gồm cả khởi động lại server); thêm -- --quick để bỏ case chờ 30 giây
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
4. Mỗi câu: hết 30 giây (hoặc đủ đội chốt) thì máy **tự công bố** sau 1,5 giây → chờ màn chiếu diễn đòn và hiện thẻ "Kiến thức" → **Câu tiếp**. Muốn công bố sớm thì bấm **Công bố ngay**. Tắt tự công bố: đặt `autoRevealDelayMs: 0` trong `shared/config.ts`.
5. Kết thúc trận: màn chiếu công bố đội thắng toàn màn hình khoảng 6 giây (bấm vào để qua ngay), rồi tới bục vinh danh.
6. Sự cố:
   - Câu có vấn đề: **Câu dự phòng** (có 7 câu) hoặc **Bỏ qua câu**.
   - Công bố nhầm: **Hoàn tác bước vừa rồi**.
   - Điện thoại đội bị hỏng: **Gỡ máy** trên `/host`, máy khác vào `/play`, nhập mã phòng rồi chọn **Nhận lại đội** (giữa trận vẫn được). Có thể chỉnh máu tay bằng nút ±.
   - Máy chủ khởi động lại: trạng thái được khôi phục từ snapshot.

## Luật tóm tắt

- Hai dạng câu, không có trắc nghiệm:
  - **Xếp thẻ** (câu 1–7): chạm vào nhóm đúng cho từng thẻ.
  - **Điền từ** (câu 8): gõ từ khoá còn thiếu. Gõ không dấu hoặc sai 1 ký tự vẫn tính.
- 3 vòng: vòng 1 có 3 câu, vòng 2 có 2 câu, vòng 3 có 3 câu.
- Đúng: xếp đúng hết một câu gây tổng cộng 3 lần sát thương cơ bản lên đội mục tiêu (V1: 8, V2: 9, V3: 10 × hệ số class), chia đều cho từng thẻ. Điền từ đúng: 3 lần sát thương cơ bản.
- Sai: **không bị trừ máu** (đặt `wrong` trong `shared/config.ts` lớn hơn 0 nếu muốn trừ lại).
- Hoàn hảo (đúng hết, không sai thẻ nào): hồi 5 máu.
- Không chọn mục tiêu: tự đánh đội nhiều máu nhất.
- Còn 1 đội: thắng. Hết 8 câu: nhiều máu nhất thắng. Các đội cuối cùng bị loại cùng lúc: đội bị đánh lố ít hơn thắng. Hoà tuyệt đối: câu phân định.
