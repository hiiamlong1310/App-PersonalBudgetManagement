import { COLORS } from '@/lib/domain/categories';

/**
 * Thanh % ngân sách đã dùng: phần trong ngân sách tô màu danh mục, phần vượt màu đỏ,
 * phần nền xám = ngân sách còn lại. Số liệu đã có ở chữ bên cạnh nên thanh chỉ để nhìn.
 */
export function UsageBar({ spent, budget, color }: { spent: number; budget: number; color: string }) {
  const b = Math.max(0, budget);
  const top = Math.max(spent, b, 1);
  const within = Math.min(spent, b);
  const over = Math.max(0, spent - b);
  return (
    <span className="mt-1.5 flex h-2 w-full overflow-hidden rounded-full bg-slate-900/[.07]" aria-hidden="true">
      <span className="grow-x block h-full" style={{ width: `${(within / top) * 100}%`, background: color }} />
      {over > 0 && <span className="grow-x block h-full" style={{ width: `${(over / top) * 100}%`, background: COLORS.red }} />}
    </span>
  );
}
