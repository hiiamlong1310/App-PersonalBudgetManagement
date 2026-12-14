# Sổ tài chính

Web (Next.js, static export) thay cho sổ Excel Ver5. Dữ liệu **không** nằm trong repo này: lưu ở repo GitHub *private* `finance-data` (CSV), web đọc/ghi qua GitHub REST API bằng fine-grained token.

> Repo này là **public**. Không commit CSV, `.xlsx` hay số liệu thật (có `.gitignore` và test `noData.test.ts` chặn).

## Chạy thử cục bộ

```bash
npm ci
npm run test                  # test đơn vị (dữ liệu giả)
npm run build                 # tạo out/
node tools/serve-out.mjs out  # http://localhost:4173/App-PersonalBudgetManagement/
```

Trên màn hình kết nối có nút **Dùng thử với dữ liệu giả** (không cần token).

### Test vàng với dữ liệu thật

```bash
FINANCE_DATA_DIR=../finance-data npm run test   # hoặc để sẵn thư mục ../finance-data
```
`tests/golden.local.test.ts` bị gitignore (chứa số thật, Phụ lục B của kế hoạch).

### Thử đồng bộ không cần GitHub

```bash
node tools/mock-github.mjs ../finance-data 8787   # nạp dữ liệu vào bộ nhớ, không ghi ngược ra đĩa
```
Kết nối: Nâng cao → API URL `http://localhost:8787`, token `test-token`, owner/repo bất kỳ.
`node tools/e2e.mjs` chạy kịch bản đầu-cuối (Edge): thêm/sửa/xoá, xung đột, offline, PIN, đổi tên danh mục.

## Triển khai

1. Tạo repo `finance-data` (private) và `App-PersonalBudgetManagement` (public). Settings → Pages → Source: **GitHub Actions**.
2. Import dữ liệu: `python tools/import_ver5.py <Ver5.xlsx> <thư-mục-clone-finance-data>` rồi commit + push `finance-data`.
3. Push repo code lên `main` → workflow `deploy.yml` build và deploy. Mặc định đã cài cho repo `App-PersonalBudgetManagement`. Nếu đổi tên repo, đặt `NEXT_PUBLIC_BASE_PATH=/<tên-repo>` khi build (và sửa `public/manifest.webmanifest`).
4. Tạo fine-grained token riêng cho mỗi thiết bị: chỉ repo `finance-data`, quyền **Contents: Read and write**, hạn 1 năm.
5. Mở `https://<user>.github.io/App-PersonalBudgetManagement/` → nhập owner, repo, token, PIN. Trên điện thoại: "Thêm vào màn hình chính".

## Cấu trúc

- `lib/domain/` — nghiệp vụ thuần TypeScript (kỳ 25→24, báo cáo, Mục Tiêu Hôm Nay, ngân sách, tổng hợp năm, đối soát tiền).
- `lib/storage/` — GitHub client, CSV, thao tác theo dòng idempotent, hàng đợi offline, mã hoá PIN, store React.
- `app/`, `components/` — giao diện; `components/charts/` — biểu đồ.
- `tools/` — import Ver5, máy chủ giả lập, chụp màn hình, e2e, sinh icon.
