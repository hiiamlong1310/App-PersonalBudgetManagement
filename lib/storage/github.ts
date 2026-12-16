import { stripBom } from './csv';
import { AuthError, ConflictError, isDataPath, NetworkError, type Backend, type FileChange, type Snapshot } from './backend';

export interface GitHubConfig {
  owner: string; repo: string; branch: string; token: string;
  /** Mặc định https://api.github.com (đổi được để trỏ vào máy chủ thử). */
  apiBase?: string;
}

export function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function fromBase64(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ''));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

const encPath = (p: string) => p.split('/').map(encodeURIComponent).join('/');

export class GitHubBackend implements Backend {
  private base: string;
  constructor(private cfg: GitHubConfig) {
    this.base = `${(cfg.apiBase || 'https://api.github.com').replace(/\/$/, '')}/repos/${cfg.owner}/${cfg.repo}`;
  }

  private async req(path: string, init: RequestInit = {}, accept = 'application/vnd.github+json'): Promise<Response> {
    let res: Response;
    try {
      res = await fetch(`${this.base}${path}`, {
        ...init,
        cache: 'no-store',
        headers: { Accept: accept, Authorization: `Bearer ${this.cfg.token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(init.headers ?? {}) },
      });
    } catch {
      throw new NetworkError();
    }
    if (res.status === 401 || res.status === 403) {
      // 403 do rate limit vẫn là lỗi tạm; còn lại coi là sai token/quyền.
      if (res.headers.get('x-ratelimit-remaining') === '0') throw new NetworkError('rate-limit');
      throw new AuthError(`HTTP ${res.status}`);
    }
    if (res.status === 409 || res.status === 422) throw new ConflictError(`HTTP ${res.status}`);
    if (res.status >= 500) throw new NetworkError(`HTTP ${res.status}`);
    return res;
  }

  private async json<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await this.req(path, init);
    if (!res.ok) throw new Error(`GitHub ${res.status} ${path}`);
    return res.json() as Promise<T>;
  }

  async fetchAll(prev?: Snapshot): Promise<Snapshot | null> {
    const headers: Record<string, string> = {};
    if (prev?.etag) headers['If-None-Match'] = prev.etag;
    const res = await this.req(`/git/trees/${encodeURIComponent(this.cfg.branch)}?recursive=1`, { headers });
    if (res.status === 304) return null;
    if (res.status === 404) throw new Error('Không tìm thấy repo hoặc nhánh. Kiểm tra tên repo, nhánh và quyền của token.');
    if (!res.ok) throw new Error(`GitHub ${res.status}`);
    const etag = res.headers.get('etag') ?? undefined;
    const tree = (await res.json()) as { tree: { path: string; type: string; sha: string }[] };
    const shas: Record<string, string> = {};
    for (const n of tree.tree) if (n.type === 'blob' && isDataPath(n.path)) shas[n.path] = n.sha;
    const files: Record<string, string> = {};
    const todo: string[] = [];
    for (const [p, sha] of Object.entries(shas)) {
      if (prev && prev.shas[p] === sha && prev.files[p] !== undefined) files[p] = prev.files[p];
      else todo.push(p);
    }
    // tải song song theo lô nhỏ
    for (let i = 0; i < todo.length; i += 6) {
      await Promise.all(todo.slice(i, i + 6).map(async (p) => { files[p] = (await this.getFile(p)).text ?? ''; }));
    }
    return { files, shas, etag };
  }

  async getFile(path: string) {
    const url = `/contents/${encPath(path)}?ref=${encodeURIComponent(this.cfg.branch)}`;
    const res = await this.req(url);
    if (res.status === 404) return { text: undefined, sha: undefined };
    if (!res.ok) throw new Error(`GitHub ${res.status} ${path}`);
    const j = (await res.json()) as { sha: string; content?: string; encoding?: string };
    let text: string;
    if (j.encoding === 'base64' && j.content !== undefined) text = fromBase64(j.content);
    else text = await (await this.req(url, {}, 'application/vnd.github.raw+json')).text(); // file > 1MB
    return { text: stripBom(text), sha: j.sha };
  }

  async putFile(path: string, text: string, sha: string | undefined, message: string) {
    const res = await this.req(`/contents/${encPath(path)}`, {
      method: 'PUT',
      body: JSON.stringify({ message, content: toBase64(text), branch: this.cfg.branch, ...(sha ? { sha } : {}) }),
    });
    if (!res.ok) throw new Error(`GitHub ${res.status} ghi ${path}`);
    const j = (await res.json()) as { content: { sha: string } };
    return { sha: j.content.sha };
  }

  async commitMany(changes: FileChange[], message: string) {
    const b = encodeURIComponent(this.cfg.branch);
    const ref = await this.json<{ object: { sha: string } }>(`/git/ref/heads/${b}`);
    const head = ref.object.sha;
    const commit = await this.json<{ tree: { sha: string } }>(`/git/commits/${head}`);
    const blobs = await Promise.all(changes.map((c) => c.delete ? Promise.resolve({ sha: '' }) :
      this.json<{ sha: string }>('/git/blobs', { method: 'POST', body: JSON.stringify({ content: toBase64(c.text), encoding: 'base64' }) })));
    const tree = await this.json<{ sha: string }>('/git/trees', {
      method: 'POST',
      body: JSON.stringify({ base_tree: commit.tree.sha, tree: changes.map((c, i) => ({ path: c.path, mode: '100644', type: 'blob', sha: c.delete ? null : blobs[i].sha })) }),
    });
    const nc = await this.json<{ sha: string }>('/git/commits', {
      method: 'POST', body: JSON.stringify({ message, tree: tree.sha, parents: [head] }),
    });
    await this.json(`/git/refs/heads/${b}`, { method: 'PATCH', body: JSON.stringify({ sha: nc.sha, force: false }) });
    const shas: Record<string, string> = {};
    changes.forEach((c, i) => { if (!c.delete) shas[c.path] = blobs[i].sha; });
    return { shas };
  }
}
