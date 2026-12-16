// Tài khoản email + mật khẩu và kho dữ liệu trên Supabase (GoTrue + PostgREST), gọi thẳng bằng fetch.
// Mỗi người một tập file (cùng dạng CSV/JSON như repo GitHub); quyền truy cập do Row Level Security của Postgres chặn theo tài khoản.
import { AuthError, ConflictError, isDataPath, NetworkError, type Backend, type FileChange, type Snapshot } from './backend';

export interface CloudCfg { url: string; key: string }

/** Cấu hình lúc build (GitHub Variables). Chạy trên localhost thì cho phép đặt qua localStorage `dev.cloud` để kiểm thử. */
export function cloudCfg(): CloudCfg | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (url && key) return { url: url.replace(/\/$/, ''), key };
  if (typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) {
    try {
      const d = JSON.parse(localStorage.getItem('dev.cloud') ?? 'null') as CloudCfg | null;
      if (d?.url && d.key) return { url: d.url.replace(/\/$/, ''), key: d.key };
    } catch { /* bỏ qua */ }
  }
  return null;
}

export interface Session { access_token: string; refresh_token: string; /** giây Unix */ expires_at: number; uid: string; email: string }

/** Lỗi có mã máy đọc được (để giao diện chuyển bước), `message` là câu tiếng Việt hiện cho người dùng. */
export class CloudError extends Error {
  constructor(message: string, public code: string, public status = 0) { super(message); this.name = 'CloudError'; }
}

const MSG: Record<string, string> = {
  invalid_credentials: 'Email hoặc mật khẩu không đúng.',
  email_not_confirmed: 'Email này chưa được xác nhận.',
  otp_expired: 'Mã không đúng hoặc đã hết hạn. Hãy gửi lại mã mới.',
  weak_password: 'Mật khẩu quá yếu. Dùng ít nhất 8 ký tự, có cả chữ và số.',
  same_password: 'Mật khẩu mới phải khác mật khẩu cũ.',
  over_email_send_rate_limit: 'Đã gửi quá nhiều email. Đợi một lúc rồi thử lại.',
  over_request_rate_limit: 'Thử quá nhiều lần. Đợi một lúc rồi thử lại.',
  user_already_exists: 'Email này đã có tài khoản. Hãy đăng nhập.',
  signup_disabled: 'Hệ thống tạm đóng đăng ký.',
  invite: 'Mã mời không đúng.',
  email_invalid: 'Email không hợp lệ.',
  network: 'Không kết nối được. Kiểm tra mạng rồi thử lại.',
  generic: 'Có lỗi xảy ra. Thử lại sau.',
};
const fail = (code: string, status = 0) => new CloudError(MSG[code] ?? MSG.generic, code, status);

interface AuthBody { error_code?: string; code?: string | number; msg?: string; message?: string; error_description?: string }

function codeOf(status: number, b: AuthBody): string {
  const c = b.error_code ?? (typeof b.code === 'string' ? b.code : '');
  const msg = `${b.msg ?? b.message ?? b.error_description ?? ''}`.toLowerCase();
  if (c === 'unexpected_failure' || /database error saving new user/.test(msg)) return 'invite'; // trigger kiểm mã mời từ chối
  if (c === 'email_address_invalid' || c === 'validation_failed') return 'email_invalid';
  if (c) return c;
  if (/invalid login credentials/.test(msg)) return 'invalid_credentials';
  if (/email not confirmed/.test(msg)) return 'email_not_confirmed';
  if (/expired|invalid/.test(msg) && /token|otp|code/.test(msg)) return 'otp_expired';
  if (status === 429) return 'over_request_rate_limit';
  return 'generic';
}

export type OtpType = 'signup' | 'recovery';

export class CloudAuth {
  private cur: Session | null;
  private refreshing: Promise<Session> | null = null;
  /** `onSession` được gọi mỗi khi phiên đổi (đăng nhập, làm mới token, đăng xuất) để lưu lại đã mã hoá. */
  constructor(private cfg: CloudCfg, session: Session | null = null, private onSession: (s: Session | null) => void = () => {}) { this.cur = session; }

  get session() { return this.cur; }
  setSession(s: Session | null) { this.cur = s; this.onSession(s); }

  private async call<T>(path: string, init: { method?: string; body?: unknown; token?: string } = {}): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${this.cfg.url}${path}`, {
        method: init.method ?? 'POST', cache: 'no-store',
        headers: { apikey: this.cfg.key, Authorization: `Bearer ${init.token ?? this.cfg.key}`, ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      });
    } catch { throw fail('network'); }
    const text = await res.text();
    let json: unknown = {};
    try { json = text ? JSON.parse(text) : {}; } catch { /* không phải JSON */ }
    if (!res.ok) throw fail(codeOf(res.status, json as AuthBody), res.status);
    return json as T;
  }

  private toSession(j: { access_token?: string; refresh_token?: string; expires_at?: number; expires_in?: number; user?: { id: string; email?: string } }): Session {
    if (!j.access_token || !j.refresh_token || !j.user) throw fail('generic');
    return {
      access_token: j.access_token, refresh_token: j.refresh_token, uid: j.user.id, email: j.user.email ?? '',
      expires_at: j.expires_at ?? Math.floor(Date.now() / 1000) + (j.expires_in ?? 3600),
    };
  }

  /** Tạo tài khoản; Supabase gửi mã 6 số tới email. `invite` đi vào user_metadata và được trigger trong CSDL kiểm tra. */
  async signUp(email: string, password: string, invite: string): Promise<void> {
    try { await this.call('/auth/v1/signup', { body: { email, password, data: { invite } } }); }
    catch (e) {
      // trigger mã mời từ chối → GoTrue trả HTTP 500 (nội dung lỗi thay đổi theo phiên bản) nên mọi lỗi 500 khi đăng ký coi là mã mời sai
      if (e instanceof CloudError && e.status === 500) throw fail('invite', 500);
      throw e;
    }
  }
  async resendSignup(email: string): Promise<void> { await this.call('/auth/v1/resend', { body: { type: 'signup', email } }); }
  async verify(type: OtpType, email: string, token: string): Promise<Session> {
    const s = this.toSession(await this.call('/auth/v1/verify', { body: { type, email, token: token.trim() } }));
    this.setSession(s); return s;
  }
  async signIn(email: string, password: string): Promise<Session> {
    const s = this.toSession(await this.call('/auth/v1/token?grant_type=password', { body: { email, password } }));
    this.setSession(s); return s;
  }
  async sendReset(email: string): Promise<void> { await this.call('/auth/v1/recover', { body: { email } }); }
  async updatePassword(password: string): Promise<void> {
    await this.call('/auth/v1/user', { method: 'PUT', body: { password }, token: await this.accessToken() });
  }
  async signOut(): Promise<void> {
    const t = this.cur?.access_token;
    this.setSession(null);
    if (t) { try { await this.call('/auth/v1/logout', { token: t }); } catch { /* bỏ qua: đã xoá phiên cục bộ */ } }
  }

  /** Token còn hạn (làm mới khi còn dưới 60 giây). Hết hạn hẳn / bị thu hồi → AuthError. */
  async accessToken(): Promise<string> {
    const s = this.cur;
    if (!s) throw new AuthError('no-session');
    if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
    return (await this.refresh()).access_token;
  }
  private refresh(): Promise<Session> {
    // một lần làm mới tại một thời điểm: refresh_token chỉ dùng được một lần
    this.refreshing ??= (async () => {
      try {
        const s = this.toSession(await this.call('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: this.cur!.refresh_token } }));
        this.setSession(s); return s;
      } catch (e) {
        if (e instanceof CloudError && e.code === 'network') throw new NetworkError();
        throw new AuthError('session-expired');
      } finally { this.refreshing = null; }
    })();
    return this.refreshing;
  }
}

/** Kho dữ liệu của một tài khoản: bảng files(path, content, version). `version` đóng vai trò sha. */
export class CloudBackend implements Backend {
  constructor(private cfg: CloudCfg, private auth: CloudAuth) {}

  private async req(path: string, init: { method?: string; body?: unknown } = {}): Promise<Response> {
    const token = await this.auth.accessToken();
    let res: Response;
    try {
      res = await fetch(`${this.cfg.url}/rest/v1${path}`, {
        method: init.method ?? 'GET', cache: 'no-store',
        headers: { apikey: this.cfg.key, Authorization: `Bearer ${token}`, Accept: 'application/json', ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      });
    } catch { throw new NetworkError(); }
    if (res.status === 401 || res.status === 403) throw new AuthError(`HTTP ${res.status}`);
    if (res.status === 409) throw new ConflictError('HTTP 409');
    if (res.status === 429 || res.status >= 500) throw new NetworkError(`HTTP ${res.status}`);
    if (!res.ok) throw new Error(`Máy chủ trả lỗi ${res.status}`);
    return res;
  }

  async fetchAll(prev?: Snapshot): Promise<Snapshot | null> {
    const list = (await (await this.req('/files?select=path,version')).json()) as { path: string; version: number }[];
    const shas: Record<string, string> = {};
    for (const r of list) if (isDataPath(r.path)) shas[r.path] = String(r.version);
    if (prev && sameShas(prev.shas, shas)) return null; // không đổi: khỏi tải lại
    const files: Record<string, string> = {};
    const todo: string[] = [];
    for (const [p, v] of Object.entries(shas)) {
      if (prev && prev.shas[p] === v && prev.files[p] !== undefined) files[p] = prev.files[p];
      else todo.push(p);
    }
    for (let i = 0; i < todo.length; i += 6) {
      await Promise.all(todo.slice(i, i + 6).map(async (p) => { files[p] = (await this.getFile(p)).text ?? ''; }));
    }
    return { files, shas };
  }

  async getFile(path: string) {
    const rows = (await (await this.req(`/files?select=content,version&path=eq.${encodeURIComponent(path)}`)).json()) as { content: string; version: number }[];
    return rows[0] ? { text: rows[0].content, sha: String(rows[0].version) } : { text: undefined, sha: undefined };
  }

  async putFile(path: string, text: string, sha: string | undefined, _message: string) {
    const v = await (await this.req('/rpc/put_file', { method: 'POST', body: { p_path: path, p_content: text, p_expected: sha === undefined ? null : Number(sha) } })).json();
    return { sha: String(v) };
  }

  async commitMany(changes: FileChange[], _message: string) {
    const out = (await (await this.req('/rpc/put_files', {
      method: 'POST', body: { p_changes: changes.map((c) => (c.delete ? { path: c.path, delete: true } : { path: c.path, content: c.text })) },
    })).json()) as Record<string, number>;
    const shas: Record<string, string> = {};
    for (const [p, v] of Object.entries(out ?? {})) shas[p] = String(v);
    return { shas };
  }
}

function sameShas(a: Record<string, string>, b: Record<string, string>) {
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => a[k] === b[k]);
}
