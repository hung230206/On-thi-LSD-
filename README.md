# Ôn thi Lịch sử Đảng

Web ôn tập học phần ML019, cập nhật kiến thức đến Đại hội XIV năm 2026.

- Học theo chủ đề.
- Ô lớn ở trang chủ để ôn chung câu sai ở lần gần nhất và câu đã đánh dấu sao; có bộ lọc riêng cho từng loại.
- Chủ đề Đại hội Đảng: học tất cả hoặc chọn từng đại hội I–XIV.
- Học trộn toàn bộ câu trắc nghiệm.
- Thi thử ngẫu nhiên 50 câu trắc nghiệm trong 50 phút, tự nộp khi hết giờ.
- Giải thích đáp án khi ôn luyện và sau khi nộp bài thi.
- Lưu bài đang làm trên trình duyệt; đồng hồ tiếp tục tính khi tải lại trang.
- Bảng số câu gồm 5 cột, có thể thu gọn; nhấn số để chuyển câu. Đánh dấu sao trong cả ôn luyện và thi thử.
- Tiến độ theo chủ đề và từng đại hội: số câu đã học, tỉ lệ đúng trắc nghiệm, số câu đã đánh dấu sao.
- Ôn lại câu sai ở lần gần nhất, câu sai từ hai lần trở lên, câu đã đánh dấu sao.
- Tóm tắt: 11 mục theo giai đoạn và 14 mục Đại hội I–XIV. Mỗi mục có từ khóa, ba ý chính, 4–5 phần chi tiết (bối cảnh, nhiệm vụ/chủ trương, kết quả/ý nghĩa, mốc và điểm dễ nhầm), nguồn đối chiếu và liên kết luyện chủ đề/đại hội. Đại hội I, IV, V có mục riêng “Hạn chế cần nhớ”, kèm từ khóa và nguồn giáo trình. Có thể mở/thu gọn từng mục hoặc toàn bộ; các phần chi tiết được mở sẵn.
- Giao diện nền xanh, hỗ trợ máy tính và điện thoại.

Ngân hàng hiện có 702 câu trắc nghiệm, mỗi câu có bốn phương án và một đáp án đúng. Ngày 14/12/2026 đã rà 856 câu, gộp 120 nhóm trùng và bỏ 154 bản lặp; xem [báo cáo gộp câu](docs/question-dedup-2026-12-14.md). Trước khi gộp, 174 thẻ cũ đã được bổ sung phương án nhiễu, làm rõ cách hỏi khi cần. Xem [bảng chuyển đổi](docs/flashcard-conversion-2026-12-13.json).

Đáp án được rà soát ngày 13/12/2026, đối chiếu đến Đại hội XIV tháng 1/2026. Câu hỏi về từng văn kiện giữ đúng mốc lịch sử; phân biệt cách diễn đạt năm 2017 với Nghị quyết 68 năm 2025. Xem [nội dung sửa và nguồn đối chiếu](docs/answer-audit-2026-12-13.md), gồm cả thay đổi ở trường đáp án. Mã câu được giữ có ánh xạ từ các bản lặp để bảo toàn sao và tiến độ. Bài ôn đang lưu bỏ các câu trùng; bài thi đang làm giữ nguyên câu và thời hạn cũ.

Đã nhập bốn tài liệu bổ sung: 665 lượt câu nguồn, gộp 109 lượt trùng và thêm 556 mục vào đúng 9 chủ đề hiện có. Bốn câu từng giữ dạng thẻ do thiếu/mơ hồ phương án đã được làm rõ cách hỏi và bổ sung lựa chọn trong lần chuyển đổi. Xem [báo cáo nhập câu hỏi](docs/question-import-2026-12-13.md) và [bảng đối chiếu từng câu nguồn](docs/question-import-2026-12-13.json).

## Chia sẻ riêng một chủ đề

Link [chủ đề 1 — Việt Nam trước năm 1930](https://hung230206.github.io/On-thi-LSD-/?share=truoc1930) chỉ hiện một ô “Ôn luyện” của chủ đề đó. Tiến độ, tóm tắt, thi thử và các chế độ ôn khác được ẩn trong link chia sẻ. Nhấn “Ôn luyện” để tiếp tục bài đang làm; giải thích đáp án, bảng số câu và sao trong bài vẫn được giữ.

Tham số `share` nhận mã chủ đề trong `questions.js`. Bài đang làm, tiến độ, sao và tùy chọn điều hướng của link chia sẻ được lưu riêng theo chủ đề trên cùng trình duyệt, không ghi đè dữ liệu của web đầy đủ. Đây là chế độ giới hạn giao diện, không phải cơ chế phân quyền truy cập dữ liệu.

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
  learning.js     Lịch sử học, hàng đợi ôn lại và lịch sử học cũ
  learning.css    Giao diện tiến độ, ôn lại, tóm tắt và bảng số câu
  questions.js    Ngân hàng câu hỏi, đáp án, giải thích và nguồn
  summaries.js    Tóm tắt giai đoạn và các đại hội, kèm nguồn đối chiếu
  favicon.svg
serve.cjs         Máy chủ local
qa.cjs            Kiểm tra luồng học và thi bằng Playwright
qa-learning.cjs   Kiểm tra các tính năng học và điều hướng mới
learning.test.cjs Kiểm tra thống kê, lịch ôn và chuyển dữ liệu cũ
questions.test.cjs Kiểm tra cấu trúc ngân hàng và các đáp án đã sửa
```

Tiến độ được lưu trong `localStorage` của từng trình duyệt, không đồng bộ giữa các thiết bị. Font Google Fonts có phương án thay thế bằng font hệ thống khi không có kết nối mạng.

Mỗi câu được tính một lần vào số câu đã học, dù trả lời nhiều lượt. Tỉ lệ đúng tính trên toàn bộ lượt trả lời trắc nghiệm; các lượt tự đánh giá thẻ cũ được giữ nhưng không tính thành lượt trả lời trắc nghiệm. Câu trả lời thi thử chỉ cập nhật thống kê khi nộp bài, gồm cả tự nộp khi hết giờ. Tải lại hoặc mở lại kết quả không cộng trùng. Bài đang lưu từ phiên bản cũ được chuyển vào thống kê khi mở web; các phiên cũ đã bị ghi đè không thể khôi phục.

Sao được lưu theo câu và có thể bỏ trong mục Ôn lại. Dấu sao được dùng chung giữa ôn luyện, thi thử và Ôn lại; các dấu cờ đã lưu từ phiên bản trước tiếp tục được giữ dưới dạng sao.

## Kiểm tra

```sh
npm install
npx playwright install chromium
```

Khởi động web bằng `npm start`, sau đó chạy trong terminal khác:

```sh
npm test
```

Bộ kiểm tra gồm lọc từng đại hội, học trộn, phản hồi đáp án, lấy 50 câu không trùng, đồng hồ 50 phút, tiếp tục bài sau tải lại hoặc chuyển chế độ, chấm điểm, tự nộp bài, bảng số câu và sao, thống kê không cộng trùng, lịch sử học cũ, ôn lại và tóm tắt. Giao diện được kiểm tra ở các chiều rộng 320, 390, 768 và 1440 px. Ảnh kiểm tra được lưu trong thư mục `qa/` và không đưa vào Git.

## GitHub Pages

Workflow tại `.github/workflows/pages.yml` triển khai trực tiếp nội dung `dist/` lên GitHub Pages khi push vào `main`. Không cần chuyển các file ra thư mục gốc và không cần bước build.

Trong **Settings → Pages → Build and deployment → Source**, chọn **GitHub Actions**. Theo dõi lần triển khai trong tab **Actions**, workflow **Deploy GitHub Pages**. Có thể chạy lại bằng **Run workflow**.

Địa chỉ sau khi triển khai thành công: [hung230206.github.io/On-thi-LSD-/](https://hung230206.github.io/On-thi-LSD-/).

GitHub Free hỗ trợ Pages cho repo public; repo private cần gói GitHub phù hợp. Xem [điều kiện GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

Để dùng hosting web tĩnh khác, đưa nội dung thư mục `dist/` lên hosting; không cần backend hoặc biến môi trường.
