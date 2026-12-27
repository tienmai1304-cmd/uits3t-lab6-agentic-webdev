# Lab 6 — prompts cho Claude Code

Mỗi file là **một prompt riêng cho một bài** (không gộp một prompt cho cả lab). Cách dùng:

1. Mở Claude Code ở thư mục gốc repo `uits3t-lab6-agentic-webdev`.
2. Dán nội dung file bài cần làm **kèm** phần `_shared-rules.md` (luật chung: mỗi bước một commit, dừng sau 3 bước để bạn review).
3. Mỗi prompt đã chia sẵn ≥ 10 bước tương ứng ≥ 10 atomic commits. Gõ `continue` để Claude làm tiếp.
4. Sau mỗi bài: `npm run typecheck && npm run lint && npm test && npx playwright test`.

| File | Bài | Route | Trạng thái |
| --- | --- | --- | --- |
| ex-0.1-auth-hygiene.md | Exercise 0.1 | /exercises/0-1 | Đã làm trong repo |
| ex-0.2-feed-hygiene.md | Exercise 0.2 | /exercises/0-2 | Đã làm trong repo |
| ex-1.1-presigned-storage.md | Exercise 1.1 | /exercises/1-1 | Đã làm trong repo |
| ex-1.2-express-signing-api.md | Exercise 1.2 | /exercises/1-2 | Đã làm trong repo |
| ex-2.1-mcp-server.md | Exercise 2.1 | /exercises/2-1 | Đã làm trong repo |
| ex-2.2-tool-loop-agent.md | Exercise 2.2 | /exercises/2-2 | Đã làm trong repo |
| ex-3.1-agents-md-ci.md | Exercise 3.1 | /exercises/3-1 | Đã làm trong repo |
| ex-3.2-career-skills.md | Exercise 3.2 | /exercises/3-2 | Đã làm trong repo |
| hw-1-media-social-platform.md | Homework 1 | /homework/1 | Đã làm trong repo |
| hw-2-mcp-qa-agent.md | Homework 2 | /homework/2 | Đã làm trong repo |
| hw-3-man-dan-fc-ci-observability.md | Homework 3 | /homework/3 | Đã làm trong repo |
| bonus-1-optimistic-idempotency.md | Bonus A1 | /bonus/1 | Đã làm trong repo |
| bonus-2-polyglot-postgres.md | Bonus A2 | /bonus/2 | Đã làm trong repo |
| bonus-3-remote-mcp-pr-reviewer.md | Bonus A3 | /bonus/3 (chạy trong CI) | Đã làm trong repo |
| bonus-4-hardening.md | Bonus A4 | /bonus/4 | Đã làm trong repo |
| mini-project-s3t-pulse.md | Mini project S3T Pulse | /pulse | Đã làm trong repo (M1–M4); deploy: xem docs/DEPLOY.md |

Prompt exercise dùng để làm lại / đối chiếu (ví dụ khi giảng viên hỏi "prompt nào sinh ra commit này"). Prompt homework / bonus / mini project được viết để chạy tiếp trên chính repo này.
