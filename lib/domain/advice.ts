import { ROLE } from './categories';
import { diffDays } from './dates';
import type { TodayReport } from './today';

/**
 * Cảnh báo chi tiêu cho tab Hôm nay: chỉ đọc lại các số đã tính trong buildToday (không đổi quy tắc Ver5),
 * chọn ra những danh mục cần chú ý. Không có gì bất thường thì trả về mảng rỗng (không hiện gì).
 */
export type AdviceKind =
  | 'over-today'   // đã chi quá mức được chi hôm nay
  | 'off-plan'     // hôm nay không có lịch mà vẫn chi
  | 'empty'        // hết ngân sách kỳ
  | 'over-period'  // đã chi quá ngân sách kỳ
  | 'fast'         // chi nhanh hơn nhịp kế hoạch
  | 'unscheduled'  // còn tiền nhưng chưa đánh dấu lịch
  | 'special'      // quỹ Dịp đặc biệt âm
  | 'over-plan';   // tổng đã chi vượt kế hoạch → tiết kiệm dự kiến giảm

export interface Advice {
  kind: AdviceKind;
  tone: 'bad' | 'warn';
  /** Danh mục bị cảnh báo (không có với cảnh báo chung như tổng vượt kế hoạch). */
  order?: number;
  name?: string;
  color?: string;
  /** Số tiền chính của cảnh báo (luôn dương). */
  amount?: number;
  /** 'fast': chi nhanh hơn nhịp bao nhiêu (phần của ngân sách kỳ, 0.15 = 15%). */
  gap?: number;
  /** 'fast': mức mỗi ngày / mỗi lần còn lại từ nay và mức kế hoạch ban đầu. */
  per?: 'day' | 'time';
  level?: number;
  plan?: number;
  /** 'over-plan': tiết kiệm dự kiến cuối kỳ. */
  saving?: number;
}

/** Khoá nhận diện một cảnh báo (cùng loại + cùng danh mục). */
export const adviceKey = (a: Advice) => `${a.kind}-${a.order ?? a.name ?? ''}`;

/** Đã chi (trước hôm nay) nhiều hơn nhịp đều từ 10% ngân sách kỳ trở lên thì nhắc. */
export const FAST_GAP = 0.1;

export function buildAdvice(d: TodayReport): Advice[] {
  const out: Advice[] = [];
  const n = diffDays(d.end, d.start) + 1;
  const elapsed = diffDays(d.date, d.start); // số ngày đã qua, chưa tính hôm nay
  const sched = new Map(d.schedule.map((s) => [s.order, s]));

  for (const r of d.rows) {
    const base = { order: r.order, name: r.name, color: r.color };
    if (r.status === 'Vượt quỹ') { out.push({ ...base, kind: 'over-period', tone: 'bad', amount: Math.max(0, r.Dt + r.I - r.C) }); continue; }
    if (r.status === 'Hết quỹ, tạm dừng') { out.push({ ...base, kind: r.Er < 0 ? 'over-period' : 'empty', tone: 'bad', amount: Math.max(0, -r.Er) }); continue; }
    if (r.status === 'Vượt mức hôm nay') { out.push({ ...base, kind: 'over-today', tone: 'bad', amount: -r.J }); continue; }
    if (r.status === 'Ngoài kế hoạch') { out.push({ ...base, kind: 'off-plan', tone: 'bad', amount: r.I }); continue; }
    if (r.status === 'Chưa lên lịch') { out.push({ ...base, kind: 'unscheduled', tone: 'warn', amount: r.Er }); continue; }
    // Khoản chi bất cứ lúc nào: chi dồn một lần là bình thường, chỉ nhắc khi hết/vượt quỹ
    if (r.C <= 0 || r.Er <= 0 || r.kind === 'anytime') continue;

    let expected: number, plan: number;
    let per: 'day' | 'time';
    if (r.kind === 'daily') {
      expected = elapsed / n; plan = r.C / n; per = 'day';
    } else {
      const s = sched.get(r.order);
      if (!s || s.total === 0) continue;
      expected = s.passed / s.total; plan = s.perTime; per = 'time';
    }
    const gap = r.Dt / r.C - expected;
    if (expected > 0 && gap >= FAST_GAP - 1e-9) out.push({ ...base, kind: 'fast', tone: 'warn', gap, per, level: r.G, plan });
  }

  if (d.specialFund < 0) out.push({ kind: 'special', tone: 'bad', order: ROLE.special, amount: -d.specialFund });
  if (d.overPlan > 0) out.push({ kind: 'over-plan', tone: 'warn', amount: d.overPlan, saving: d.projectedSaving });

  // Khoản đã vượt/hết quỹ lên trước, nhiều tiền vượt nhất đứng đầu; sau đó đỏ trước vàng; còn lại giữ thứ tự danh mục
  const OVER: AdviceKind[] = ['over-today', 'over-period', 'off-plan', 'special', 'over-plan', 'empty'];
  const over = (a: Advice) => (OVER.includes(a.kind) ? a.amount ?? 0 : -1);
  return out.map((a, i) => ({ a, i })).sort((x, y) => {
    const d = over(y.a) - over(x.a);
    if (d) return d;
    if (x.a.tone !== y.a.tone) return x.a.tone === 'bad' ? -1 : 1;
    return x.i - y.i;
  }).map((x) => x.a);
}
