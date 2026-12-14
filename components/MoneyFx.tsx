'use client';
import { createContext, useCallback, useContext, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { fmt } from '@/lib/format';
import { t } from '@/lib/i18n';

/** in = tiền vào (xanh lá, chạy lên) · out = tiền ra / ví giảm (đỏ, chạy xuống) */
export type MoneyDir = 'in' | 'out';
interface Burst { id: number; dir: MoneyDir; amount: number; label?: string }
type Fire = (b: { dir: MoneyDir; amount: number; label?: string }) => void;

const Ctx = createContext<Fire>(() => {});
export const useMoneyFx = () => useContext(Ctx);

// Vị trí/kích thước cố định cho các đốm sáng (không ngẫu nhiên để không nhảy giữa các lần vẽ)
const DOTS = [6, 14, 21, 29, 36, 44, 51, 58, 66, 73, 80, 87, 93, 40, 62, 18].map((x, i) => ({
  x, s: 6 + ((i * 7) % 9), d: 1.1 + ((i * 13) % 7) / 10, delay: ((i * 37) % 30) / 100,
}));

export function MoneyFxProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Burst[]>([]);
  const [said, setSaid] = useState('');
  const id = useRef(0);
  const fire = useCallback<Fire>((b) => {
    if (!b.amount || !Number.isFinite(b.amount)) return;
    const n = ++id.current;
    setList((l) => [...l.slice(-1), { ...b, id: n }]);
    setSaid(`${b.dir === 'in' ? t('Tiền vào') : t('Tiền ra')} ${fmt(Math.abs(b.amount))} đ${b.label ? ` · ${b.label}` : ''}`);
    window.setTimeout(() => setList((l) => l.filter((x) => x.id !== n)), 2300);
  }, []);
  return (
    <Ctx.Provider value={fire}>
      {children}
      {list.map((b) => <BurstView key={b.id} b={b} />)}
      <div role="status" aria-live="polite" className="sr-only">{said}</div>
    </Ctx.Provider>
  );
}

function BurstView({ b }: { b: Burst }) {
  const up = b.dir === 'in';
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <div className={`fx fx-${b.dir}`} aria-hidden="true">
      <div className="fx-edge" />
      <div className="fx-sweep" />
      {DOTS.map((d, i) => (
        <span key={i} className="fx-dot" style={{ left: `${d.x}%`, width: d.s, height: d.s, animationDuration: `${d.d}s`, animationDelay: `${d.delay}s` } as CSSProperties} />
      ))}
      <div className="fx-pill">
        <span className="fx-pill-icon"><Icon size={18} strokeWidth={2.6} /></span>
        <span className="font-display text-[18px] font-bold tabular">{up ? '+' : '−'}{fmt(Math.abs(b.amount))} đ</span>
        {b.label && <span className="max-w-[40vw] truncate text-[13px] font-semibold opacity-80">{b.label}</span>}
      </div>
    </div>
  );
}
