# Ôn thi Lịch sử Đảng

Web ôn tập học phần ML019, cập nhật kiến thức đến Đại hội XIV năm 2026.

- Học theo chủ đề.
- Chủ đề Đại hội Đảng: học tất cả hoặc chọn từng đại hội I–XIV.
- Học trộn toàn bộ câu hỏi và thẻ ghi nhớ.
- Thi thử ngẫu nhiên 50 câu trắc nghiệm trong 50 phút, tự nộp khi hết giờ.
- Giải thích đáp án khi ôn luyện và sau khi nộp bài thi.
- Lưu bài đang làm trên trình duyệt; đồng hồ tiếp tục tính khi tải lại trang.
- Giao diện nền xanh, hỗ trợ máy tính và điện thoại.

Ngân hàng hiện có 300 mục: 130 câu trắc nghiệm và 170 thẻ ghi nhớ. Đề thi thử chỉ lấy câu có đầy đủ bốn phương án; các câu mơ hồ hoặc thiếu lựa chọn không được đưa vào đề thi.

## Chạy local

Cần Node.js 18 trở lên. Web không có bước build và không cần cài thư viện để chạy.

```sh
npm start
```

Mở <http://127.0.0.1:4173>.

## Cấu trúc

```text
dist/
  index.html      Giao diện
  styles.css      CSS responsive
  app.js          Ôn tập, thi thử, chấm điểm và lưu bài
  questions.js    Ngân hàng câu hỏi, đáp án, giải thích và nguồn
  favicon.svg
serve.cjs         Máy chủ local
qa.cjs            Kiểm tra luồng học và thi bằng Playwright
```

Tiến độ được lưu trong `localStorage` của từng trình duyệt, không đồng bộ giữa các thiết bị. Font Google Fonts có phương án thay thế bằng font hệ thống khi không có kết nối mạng.

## Kiểm tra

```sh
npm install
npx playwright install chromium
```

Khởi động web bằng `npm start`, sau đó chạy trong terminal khác:

```sh
npm test
```

Bộ kiểm tra gồm lọc từng đại hội, học trộn, phản hồi đáp án, lấy 50 câu không trùng, đồng hồ 50 phút, tiếp tục bài sau tải lại hoặc chuyển chế độ, chấm điểm, tự nộp bài và giao diện điện thoại. Ảnh kiểm tra được lưu trong thư mục `qa/` và không đưa vào Git.

## Triển khai

Đưa nội dung thư mục `dist/` lên dịch vụ hosting web tĩnh; không cần backend hoặc biến môi trường.
