# Bật đăng nhập bằng email + mật khẩu (Supabase)

Làm một lần, khoảng 20 phút. **Không dán khoá bí mật vào chat/issue.** Khoá `anon` bên dưới là khoá công khai (an toàn khi để trong web); khoá `service_role` thì TUYỆT ĐỐI không dùng ở đây.

## 1. Tạo project
1. Vào https://supabase.com → Sign in bằng GitHub → **New project**.
2. Name tuỳ ý, đặt **Database password** (cất kỹ), Region **Southeast Asia (Singapore)**, gói **Free**.

## 2. Tạo bảng dữ liệu + mã mời
1. Menu trái → **SQL Editor** → New query → dán toàn bộ file [schema.sql](schema.sql) → **Run**.
2. Đổi mã mời (bắt buộc, vì file này nằm trên GitHub công khai):
   ```sql
   update public.app_config set invite_code = 'MA-MOI-CUA-BAN' where id = 1;
   ```
   Mã này bạn đưa cho bạn bè khi họ tạo tài khoản. Muốn đổi/ngừng cho người mới: chạy lại lệnh trên (người đã có tài khoản không bị ảnh hưởng).

## 3. Cài đặt đăng nhập
**Authentication → Sign In / Providers → Email**:
- **Confirm email**: BẬT.
- **Minimum password length**: 8.
- **Email OTP Length**: 6, **Email OTP Expiration**: 900 (15 phút).

**Authentication → Emails → Templates** (sửa 2 mẫu, chỉ cần có `{{ .Token }}`):

*Confirm signup* — Subject: `Mã xác nhận Sổ tài chính`
```html
<p>Xin chào,</p>
<p>Mã xác nhận tài khoản Sổ tài chính của bạn là:</p>
<h2 style="letter-spacing:6px">{{ .Token }}</h2>
<p>Mã có hiệu lực 15 phút. Nếu bạn không tạo tài khoản, hãy bỏ qua email này.</p>
```

*Reset password* — Subject: `Mã đặt lại mật khẩu Sổ tài chính`
```html
<p>Xin chào,</p>
<p>Mã để đặt lại mật khẩu Sổ tài chính của bạn là:</p>
<h2 style="letter-spacing:6px">{{ .Token }}</h2>
<p>Mã có hiệu lực 15 phút. Nếu bạn không yêu cầu, hãy bỏ qua email này (mật khẩu không đổi).</p>
```

## 4. Email gửi mã (SMTP qua Gmail)
Gói miễn phí của Supabase chỉ gửi vài email/giờ và chỉ tới thành viên nhóm, nên cần SMTP riêng.
1. Dùng một Gmail (nên tạo Gmail riêng cho app, ví dụ `sotaichinh.app@gmail.com`). Bật **xác minh 2 bước**.
2. https://myaccount.google.com/apppasswords → tạo **Mật khẩu ứng dụng** (16 ký tự).
3. Supabase → **Authentication → Emails → SMTP Settings** → bật **Custom SMTP**:
   - Host `smtp.gmail.com`, Port `465`
   - Username = địa chỉ Gmail, Password = mật khẩu ứng dụng
   - Sender email = địa chỉ Gmail, Sender name = `Sổ tài chính`
4. **Authentication → Rate Limits**: "Rate limit for sending emails" đặt 30 (mỗi giờ) là đủ cho 10–20 người.

## 5. Đưa địa chỉ + khoá vào web
1. Supabase → **Project Settings → API** (hoặc **Connect**): chép **Project URL** (`https://xxxx.supabase.co`) và khoá **anon / public** (loại `anon`, KHÔNG phải `service_role`).
2. GitHub repo code → **Settings → Secrets and variables → Actions → tab Variables → New repository variable**:
   - `SUPABASE_URL` = Project URL
   - `SUPABASE_ANON_KEY` = khoá anon
3. Tab **Actions** → chạy lại workflow *Deploy to GitHub Pages* (Run workflow). Xong, trang web hiện màn hình Đăng nhập / Tạo tài khoản.

## 6. Chuyển dữ liệu cũ của bạn
1. Ở bản cũ (đang kết nối GitHub): **Cài đặt → Tải toàn bộ (.zip)**.
2. Mở bản mới → **Tạo tài khoản** (email, mật khẩu, mã mời) → nhập mã 6 số trong email → đặt PIN → ở bước **Đã có dữ liệu cũ?** chọn file .zip → **Khôi phục**.
3. Repo dữ liệu GitHub cũ cứ giữ làm bản sao lưu.

## Lưu ý vận hành
- **Quyền riêng tư**: dữ liệu mỗi người được tách riêng bằng Row Level Security; người dùng khác không đọc được. Nhưng bạn (quản trị Supabase) về kỹ thuật xem được bảng `files`. Màn hình đăng ký đã ghi rõ điều này.
- **Gói miễn phí tự tạm dừng sau 7 ngày không có hoạt động**: có người dùng thường xuyên thì không sao; nếu bị dừng, vào dashboard bấm Restore.
- **Không có backup tự động ở gói miễn phí**: nhắc mọi người thỉnh thoảng bấm *Cài đặt → Tải toàn bộ (.zip)*.
- Thông báo đẩy 7 giờ sáng hiện chỉ chạy với kết nối GitHub (chưa hỗ trợ tài khoản email).
