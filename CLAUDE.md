# NNgize — app theo dõi tập gym & chạy bộ (Web app 5)

Tên đọc như "energize", NN = Nam Nguyễn. Kế hoạch đầy đủ + quyết định đã chốt: `PLAN.md`. **Lộ trình milestone M0–M6 + hạng mục A–H + việc của người dùng: `ROADMAP.md`** — đọc trước, cập nhật trạng thái khi qua milestone.
Nói chuyện với người dùng bằng **tiếng Việt**, ngắn gọn (người dùng hay dùng điện thoại qua Remote Control, không đọc được nhiều). UI tiếng Việt. Người dùng không phải dev: giải thích đơn giản.

## Lệnh
```bash
npm run dev     # http://localhost:5195 (host: true → điện thoại cùng Wi-Fi: http://<IP máy>:5195)
npm run check   # tsc + vitest — chạy trước khi báo xong
npm run build
```

## Trạng thái (2026-12-01)
- Đã có (bản đầu, chỉ lưu trên máy — localStorage key `nngize.v1`, CHƯA đăng nhập/Supabase theo yêu cầu người dùng "làm app trước, đăng nhập sau"):
  Hôm nay (kế hoạch hôm nay, bắt đầu buổi, dời buổi, tập tự do) · Đang tập (set điền sẵn theo gợi ý, sửa kg/rep set trên → set dưới chưa tick đổi theo, đồng hồ nghỉ, đổi/thêm/bỏ bài, kết thúc: cảm giác, đau háng, kỷ lục) · Ghi ngày chạy/đá banh (Hoàn thành/Rút ngắn/Bỏ + phút, km, pace tuỳ chọn, tick prehab) · Tuần · Kế hoạch (sửa chu kỳ, deload, bài/set/rep từng ngày) · Tiến bộ (biểu đồ, 1RM, lịch sử) · Cài đặt (báo cáo markdown cho AI, sao lưu/khôi phục JSON).
- Chưa làm: đăng nhập tên + PIN + Supabase (bảng `trn_*`), PWA/icon, deploy GitHub Pages, nối NomNam, 3D, body map.
- M1 (2026-12-02): PWA + icon (`scripts/make-icons.mjs`), âm báo hết nghỉ + giữ màn hình sáng (`src/lib/device.ts`), nhắc sao lưu, workflow `.github/workflows/deploy.yml`. Đã push 2026-12-02 → repo https://github.com/hoanganhkiet14021996/NNgize, live https://hoanganhkiet14021996.github.io/NNgize/ (mỗi push `main` = đổi site thật, chỉ push khi người dùng bảo). Push được từ máy này (Git Credential Manager), `gh` không cài.
- 2026-12-03: số hiển thị kiểu 1,234.5 (chấm = thập phân, phẩy = nghìn) qua `src/lib/format.ts` (`fmtNum`/`parseNum`, "62,5" vẫn hiểu 62.5 cho bàn phím iPhone) — KHÔNG dùng locale 'vi'. Đổi riêng 1 ngày: `plan.overrides[date]`, LUÔN lấy buổi của ngày qua `planDayFor()` (Hôm nay/Lịch/Tuần dùng chung). Sửa buổi đã lưu: `SessionEditSheet` (mở lại = `reopenSession`). Form sửa buổi dùng chung: `DayForm`/`DayEditSheet`. Nhiều hoạt động 1 ngày: `PlanDay.extras` (+ ngày tạ có `run` = chạy tối) → luôn dùng `dayActivities`/`matchActivities`. Icon loại buổi = emoji (`components/icons.tsx`, TYPE_META). Tab Lịch = "Đã tập" (lịch tháng + Nhật ký buổi thực tế theo tuần) · "Kế hoạch" (dòng thời gian tuần + lịch lặp).
- Repo sẽ công khai → `PLAN.md`, `ROADMAP.md`, `private/`, `src/data/private/` nằm trong .gitignore (có thông tin sức khoẻ). Lịch riêng cho iPhone: `private/nngize-lich-cua-ban.json` (tạo bằng `npx vitest run scripts/export-plan.test.ts`), người dùng nạp qua Cài đặt → Khôi phục.

## Kiến trúc
- `src/types.ts` mọi kiểu. `src/lib/training.ts` MỌI phép tính (chu kỳ, deload, gợi ý tăng tạ double progression, e1RM Epley, kỷ lục, tổng tuần) — có test `training.test.ts`. Component không tự tính lại.
- `src/store.ts` zustand persist. `src/lib/report.ts` báo cáo cho AI. `src/lib/date.ts` ngày 'YYYY-MM-DD' giờ địa phương (không toISOString).
- Thư viện bài: `src/data/exercises.ts` (id cố định, đừng đổi). Bài người dùng tự thêm nằm trong store (`customExercises`).
- **Lịch cá nhân** `src/data/private/plan.ts` bị .gitignore (repo Pages sẽ công khai); không có file → `samplePlan.ts`. Chép từ `D:\AI Work\nam\training-plan.md` — dữ liệu sức khoẻ ở `nam/` không được đưa vào repo.
- **3D (đang dùng):** `tools/blender/build_human.py` — người cơ bắp MakeHuman (extension MPFB, CC0, rig `mixamo`), tự tính khớp (không dùng IK Blender), tạ là object có keyframe; vùng cơ = vật liệu `mu_*` gán theo xương + hướng mặt. **Tối ưu: 1 người dùng chung + mỗi bài 1 file nhỏ.** `... build_human.py -- body` → `public/models/body.glb` (người + xương); `... -- <id> [--render x.png]` → `public/models/anim/<id>.glb` (xương + dụng cụ + chuyển động, không có người). Sau đó `npm run models:compress` (meshopt: người ~250 KB, mỗi bài ~60 KB). Blender: `"C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -P tools/blender/build_human.py -- ...`. Sửa `build_human()` thì phải xuất lại body VÀ mọi bài (xương phải khớp). Thêm id vào `ANIMATED` trong `src/data/models.ts`. Trình xem `ExerciseModel.tsx` (lazy) ghép người (clone SkeletonUtils, tô vật liệu `mu_*`) + dụng cụ từ file bài. `tools/blender/build.py` = bản ma-nơ-canh cũ, không dùng. Preview riêng: launch config `nngize-2` (cổng 5196) khi phiên khác đang chạy 5195.
- Không dùng `window.confirm` (trình duyệt trong app không hiện) → `ConfirmButton`. Không dùng `crypto.randomUUID` → `uid()`.
- zustand v5: selector không được trả mảng/obj mới mỗi lần (vd. `s.sessions.filter(...)`) → lặp vô hạn. Lấy `s.sessions` rồi filter ngoài.
- Supabase sau này: dùng chung project với NAMONEY/NomNam/DyNAMic, tiền tố bảng `trn_`, quy ước trong `D:\AI Work\supabase_schema.sql`, đăng nhập tên + PIN (`auth.ts` chép từ app khác, không đổi EMAIL_DOMAIN).
