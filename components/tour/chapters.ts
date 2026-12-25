// Nội dung các chương Hướng dẫn. Mỗi bước: tô sáng một phần tử thật của app và (nếu là bước thao tác) chờ người dùng làm xong.
// Chữ ở đây là khoá dịch (tiếng Việt) – hiển thị qua t(). **chữ** = in đậm.
import { BookOpen, ChartPie, Compass, Palette, PencilLine, Settings, Sun, Wallet, Bell, type LucideIcon } from 'lucide-react';
import { parseAmount } from '@/lib/format';
import { onTop, qv, vis } from '@/lib/tour/dom';
import { currentLang, t } from '@/lib/i18n';
import type { useApp } from '@/lib/storage/store';
import type { ChapterId } from '@/lib/tour/store';
import type { TourControls } from '@/lib/tour/controls';

type App = ReturnType<typeof useApp>;

export interface Ctx {
  path: string;
  app: App;
  phone: boolean;
  /** Ghi nhớ riêng của bước hiện tại (số liệu lúc vào bước để so sánh). */
  mem: Record<string, unknown>;
  /** Phần tử ĐẦU TIÊN đang nhìn thấy khớp bộ chọn. */
  q: (sel: string) => HTMLElement | null;
}
export type Kind = 'info' | 'tap' | 'type' | 'swipe';
export interface Step {
  id: string;
  kind: Kind;
  title?: string;
  text: string;
  /** Bộ chọn CSS hoặc hàm tìm phần tử. Thiếu = thẻ ở giữa màn hình. */
  target?: string | ((c: Ctx) => HTMLElement | null);
  /** Trang cần đang mở (khác thì tự chuyển tới). */
  route?: string;
  only?: 'phone' | 'desk';
  /** Bước vuốt: hướng vuốt minh hoạ (mặc định phải → trái). */
  dir?: 'ltr';
  /** Chỉ cho xem phần được tô sáng, không cho chạm vào. */
  look?: boolean;
  /** Lưu số liệu lúc vào bước. */
  enter?: (c: Ctx) => void;
  /** Hoàn thành khi trả về true (kiểm tra liên tục). Bước chạm không có `until` thì hoàn thành khi chạm vào phần tử được tô sáng. */
  until?: (c: Ctx) => boolean;
  /** Dựng lại bối cảnh khi không thấy phần tử (mở lại cửa sổ…). */
  ensure?: (k: TourControls, c: Ctx) => void;
}
export interface Chapter { id: ChapterId; icon: LucideIcon; title: string; blurb: string; route: string; steps: Step[] }

const LOOK_BTN = '[data-look-btn],[data-look-btn-desk],[data-look-btn-rail]';
const BELL = '[data-notice-bell],[data-notice-bell-desk],[data-notice-bell-rail]';
const FAB = '[data-quick-fab],[data-quick-side]';
const aria = (key: string, p?: Record<string, string>) => `[aria-label="${t(key, p)}"]`;
/** Tiền tố nhãn có tham số {x} (vd "Tên danh mục {x}") */
const ariaStart = (key: string) => `[aria-label^="${t(key, { x: '' }).trim()}"]`;
const card = (el: HTMLElement | null) => el?.closest<HTMLElement>('section') ?? null;
const sig = (c: Ctx, k: 'name' | 'color' | 'spend') => c.app.data.categories.map((x) => (k === 'spend' ? (x.spend ?? '') : x[k])).join('|');
const amountInput = (c: Ctx) => c.q('[data-quick-pin] input[inputmode="numeric"]') as HTMLInputElement | null;
const quickOpen = (c: Ctx) => !!c.q('[data-quick-pin]');
const txCount = (c: Ctx) => c.app.model.txs.length;
/** Dòng danh mục có hộp chọn "Lần chi tới" (điện thoại) */
const spendRow = () => {
  const lab = t('Hằng ngày');
  for (const li of document.querySelectorAll<HTMLElement>('[data-tour="cats"] li')) if (vis(li) && li.textContent?.includes(lab)) return li;
  return null;
};
/** Ngôn ngữ lúc bắt đầu chương Giao diện (đổi ngôn ngữ làm dựng lại cả app nên không giữ trong bộ nhớ của bước). */
let langStart = '';
/** Chữ trên thanh chọn kỳ của Báo cáo (đổi khi sang kỳ khác; nút "Kỳ này" ở đó luôn hiện nên không dùng nó để nhận biết). */
const navText = (c: Ctx) => c.q('[data-period-nav]')?.textContent ?? '';
const flowBtn = (c: Ctx) => c.q('[data-quick-flow] button:last-of-type');
/** Ô đánh dấu của Lịch chi đang thật sự nhìn thấy: bảng tự cuộn tới hàng hôm nay nên các hàng đầu kỳ bị hàng ghim (Kỳ, tiêu đề cột) che. */
const calBox = (c: Ctx): HTMLElement | null => {
  const sheet = c.q('[data-cal-sheet]');
  if (!sheet) return null;
  const vh = window.visualViewport?.height ?? window.innerHeight;
  const boxes = [...sheet.querySelectorAll<HTMLElement>('input[type="checkbox"]')].filter(vis);
  return boxes.find((e) => e.getBoundingClientRect().bottom <= vh - 20 && onTop(e)) ?? boxes[0] ?? null;
};
/** Ô ngày của Time-Line đang nằm trọn trong khung nhìn (dải ngày tự cuộn tới hôm nay nên ô đầu kỳ thường bị khuất bên trái) và chưa được chọn. */
const tlDay = (): HTMLElement | null => {
  const box = qv('[data-tl-scroll]');
  if (!box) return null;
  const b = box.getBoundingClientRect();
  const days = [...box.querySelectorAll<HTMLElement>('[data-tl-day]')].filter((e) => {
    if (!vis(e)) return false;
    const r = e.getBoundingClientRect();
    return r.left >= Math.max(0, b.left - 1) && r.right <= Math.min(window.innerWidth, b.right + 1);
  });
  return days.find((e) => e.getAttribute('aria-pressed') !== 'true') ?? days[0] ?? null;
};

export const CHAPTERS: Chapter[] = [
  // ─────────────────────────────────────────────────────────────── 1. GIAO DIỆN
  {
    id: 'look', icon: Palette, title: 'Giao diện', blurb: 'Đổi màu app và ngôn ngữ', route: '/',
    steps: [
      { id: 'look.intro', kind: 'info', title: 'Màu sắc và ngôn ngữ', enter: () => { langStart = currentLang(); }, text: 'Phần này chỉnh **màu app** và **ngôn ngữ**. Mỗi thiết bị chọn riêng, đổi lúc nào cũng được.' },
      { id: 'look.open', kind: 'tap', target: LOOK_BTN, text: 'Chạm nút **bảng màu** ở góc trên để mở bảng Giao diện & ngôn ngữ.', until: (c) => !!c.q('[data-look-panel]'), ensure: (k) => k.closeAll() },
      { id: 'look.theme', kind: 'tap', target: (c) => c.q('[data-look-panel] [role="radiogroup"]'), text: 'Chạm một **theme** khác với theme đang chọn. Màu app đổi ngay.', ensure: (k) => k.openLook() },
      { id: 'look.lang', kind: 'tap', target: '[data-lang-group]', text: 'Chạm một **ngôn ngữ khác** với ngôn ngữ đang chọn. Mọi chữ trong app đổi ngay, kể cả hướng dẫn này.', until: () => langStart !== '' && currentLang() !== langStart, ensure: (k) => k.openLook() },
      { id: 'look.lang2', kind: 'tap', target: '[data-lang-group]', text: 'Giờ chạm lại **ngôn ngữ ban đầu** của bạn để quay về.', until: () => currentLang() === langStart, ensure: (k) => k.openLook() },
      { id: 'look.done', kind: 'info', text: 'Xong! Lựa chọn được nhớ trên thiết bị này. Muốn đổi lại, chạm nút bảng màu bất cứ lúc nào.' },
    ],
  },
  // ─────────────────────────────────────────────────────────────── 2. ĐIỀU HƯỚNG
  {
    id: 'nav', icon: Compass, title: 'Điều hướng', blurb: 'Chuyển trang, vuốt đổi tab', route: '/',
    steps: [
      { id: 'nav.bar', kind: 'info', look: true, target: '[data-tour="nav"]', text: 'Đây là thanh điều hướng: **Hôm nay**, **Báo cáo**, **Ngân sách**, **Cài đặt**. Nút tròn ở giữa là **Nhập nhanh**.' },
      { id: 'nav.tap', kind: 'tap', target: '[data-tour="nav"] a[href$="/bao-cao/"]', text: 'Chạm **Báo cáo** để sang trang đó.', until: (c) => c.path === '/bao-cao/' },
      { id: 'nav.swipe1', kind: 'swipe', only: 'phone', route: '/bao-cao/', text: 'Có cách nhanh hơn: **vuốt ngang** trên màn hình. Vuốt từ **phải sang trái** để sang tab **Ngân sách**.', until: (c) => c.path === '/ngan-sach/' },
      { id: 'nav.swipe2', kind: 'swipe', dir: 'ltr', only: 'phone', route: '/ngan-sach/', text: 'Giờ vuốt từ **trái sang phải** để quay lại tab **Báo cáo**.', until: (c) => c.path === '/bao-cao/' },
      { id: 'nav.desk', kind: 'tap', only: 'desk', route: '/bao-cao/', target: '[data-tour="nav"] a[href$="/ngan-sach/"]', text: 'Chạm **Ngân sách** để sang trang đó.', until: (c) => c.path === '/ngan-sach/' },
      { id: 'nav.end', kind: 'info', text: 'Thứ tự các tab: Hôm nay → Báo cáo → Ngân sách → Cài đặt. Trang **Hôm nay** còn có thêm kính lúp để tìm giao dịch.' },
    ],
  },
  // ─────────────────────────────────────────────────────────────── 3. SETUP DANH MỤC
  {
    id: 'cats', icon: PencilLine, title: 'Setup danh mục', blurb: 'Tên, màu, cách chia ngân sách', route: '/huong-dan/',
    steps: [
      { id: 'cats.intro', kind: 'info', title: 'Danh mục là gì?', text: 'Mỗi khoản thu/chi thuộc một **danh mục** (Ăn uống, Nhà…). Sổ có sẵn 18 danh mục. Nhóm và dòng tiền cố định để báo cáo luôn đúng, còn **tên, màu, cách chia ngân sách** thì bạn đặt lại được.' },
      { id: 'cats.list', kind: 'info', look: true, route: '/huong-dan/', target: '[data-tour="cats"]', text: 'Đây là danh sách danh mục của bạn.' },
      { id: 'cats.open', kind: 'tap', only: 'phone', route: '/huong-dan/', target: () => spendRow()?.querySelector<HTMLElement>('button[aria-expanded]') ?? null, text: 'Chạm một danh mục chi tiêu (ví dụ **Ăn uống**) để mở chi tiết.', until: (c) => !!c.q('[data-tour="cats"] li button[aria-expanded="true"]') },
      { id: 'cats.rename', kind: 'type', route: '/huong-dan/', target: (c) => c.q(`[data-tour="cats"] input${ariaStart('Tên danh mục {x}')}`)?.parentElement ?? null, text: 'Gõ **tên mới** (ví dụ thêm một chữ) rồi chạm **Đổi tên** và bấm OK. Tên mới áp dụng cho mọi giao dịch cũ.', enter: (c) => { c.mem.n = sig(c, 'name'); }, until: (c) => sig(c, 'name') !== c.mem.n },
      { id: 'cats.color', kind: 'tap', route: '/huong-dan/', target: (c) => c.q('[data-tour="cats"] input[type="color"]'), text: 'Chạm ô **màu** và chọn màu bạn thích. Màu này hiện ở mọi biểu đồ và danh sách.', enter: (c) => { c.mem.n = sig(c, 'color'); }, until: (c) => sig(c, 'color') !== c.mem.n },
      { id: 'cats.spend', kind: 'tap', route: '/huong-dan/', target: (c) => c.q(`[data-tour="cats"] select${ariaStart('Lần chi tới {x}')}`), text: '**Lần chi tới** quyết định hôm nay được chi bao nhiêu. **Hằng ngày**: chia đều cho các ngày còn lại. **Theo lịch**: chia cho các ngày bạn đánh dấu ở Lịch. **Bất cứ lúc nào**: chi khi cần, chỉ cảnh báo khi hết quỹ. Chọn thử một kiểu.', enter: (c) => { c.mem.n = sig(c, 'spend'); }, until: (c) => sig(c, 'spend') !== c.mem.n },
      { id: 'cats.order', kind: 'tap', route: '/huong-dan/', target: '[data-tour="qorder"]', text: 'Thứ tự các ô trong **Nhập nhanh** do bạn xếp: chạm mũi tên để đưa danh mục hay dùng lên đầu.' },
      { id: 'cats.end', kind: 'info', text: 'Xong phần danh mục! Muốn đặt tên danh mục theo từng ngôn ngữ, vào **Cài đặt** (có trong chương cuối).' },
    ],
  },
  // ─────────────────────────────────────────────────────────────── 4. NHẬP NHANH
  {
    id: 'quick', icon: BookOpen, title: 'Nhập nhanh', blurb: 'Ghi thu chi, sửa, xoá, lịch chi', route: '/',
    steps: [
      { id: 'quick.intro', kind: 'info', title: 'Ghi một khoản', text: 'Mỗi khoản thu/chi bạn ghi bằng **Nhập nhanh**. Ta ghi thử một khoản chi vào **sổ tập** (không ảnh hưởng số liệu thật).' },
      { id: 'quick.open', kind: 'tap', target: FAB, text: 'Chạm nút **＋** để mở Nhập nhanh.', until: quickOpen, ensure: (k) => k.closeAll() },
      { id: 'quick.top', kind: 'info', look: true, target: '[data-quick-pin]', text: 'Phần trên: chọn **Tiền chi** hay **Tiền thu**, **ngày** (mặc định hôm nay), **ghi chú** và **số tiền**.', ensure: (k) => k.openQuick('tx') },
      { id: 'quick.notes', kind: 'tap', target: '[data-quick-notes]', text: 'Chạm các tờ tiền để **cộng dồn** số tiền: chạm **50k** hai lần = 100,000.', ensure: (k) => k.openQuick('tx') },
      { id: 'quick.amount', kind: 'type', target: (c) => amountInput(c)?.parentElement ?? null, text: 'Hoặc **gõ thẳng** số tiền: **35k** = 35,000; **1.5tr** = 1,500,000. Xoá số cũ rồi gõ thử một số khác.', enter: (c) => { c.mem.v = amountInput(c)?.value ?? ''; }, until: (c) => { const el = amountInput(c); return !!el && el.value !== c.mem.v && parseAmount(el.value) > 0; }, ensure: (k) => k.openQuick('tx') },
      { id: 'quick.cat', kind: 'tap', target: '[data-quick-cats]', text: 'Chọn **danh mục** cho khoản này.', until: (c) => !!c.q('[data-quick-cats] [aria-pressed="true"]'), ensure: (k) => k.openQuick('tx') },
      { id: 'quick.note', kind: 'info', look: true, target: (c) => c.q('[data-quick-pin] input[enterkeyhint="done"]:not([inputmode])')?.closest<HTMLElement>('.rounded-2xl') ?? null, text: '**Ghi chú** giúp bạn nhớ khoản này. Những ghi chú đã gõ trước đó sẽ hiện thành **gợi ý** để chạm cho nhanh (kèm cả số tiền).', ensure: (k) => k.openQuick('tx') },
      { id: 'quick.save', kind: 'tap', target: '[data-quick-save]', text: 'Chạm **Nhập khoản chi** để lưu. (**Nhập tiếp** thì lưu rồi để cửa sổ mở, tiện khi ghi nhiều khoản.)', enter: (c) => { c.mem.n = txCount(c); }, until: (c) => txCount(c) > (c.mem.n as number), ensure: (k) => k.openQuick('tx') },
      { id: 'quick.fx', kind: 'info', route: '/', look: true, target: '[data-no-swipe]', text: 'Khoản vừa ghi đã trừ vào **Còn được chi hôm nay**. Mọi trang đều tự cập nhật.', ensure: (k) => k.closeAll() },
      { id: 'quick.journal', kind: 'tap', route: '/', target: 'a[href$="/nhat-ky/"]', text: 'Chạm **kính lúp** để mở **Nhật ký** — nơi xem, tìm, sửa và xoá giao dịch.', until: (c) => c.path === '/nhat-ky/', ensure: (k) => k.closeAll() },
      { id: 'quick.edit', kind: 'tap', route: '/nhat-ky/', target: 'main tr.clickable, [data-tx-row]', text: 'Chạm một khoản để **sửa** hoặc **xoá**.', until: quickOpen, ensure: (k) => k.closeAll() },
      { id: 'quick.update', kind: 'tap', target: '[data-quick-save]', text: 'Sửa số tiền hoặc ghi chú rồi chạm **Lưu thay đổi**. (Muốn bỏ khoản này thì chạm **Xoá**.)', until: (c) => !quickOpen(c), ensure: (k) => k.closeAll() },
      { id: 'quick.income', kind: 'tap', target: flowBtn, text: 'Chạm **Tiền thu** để ghi lương, thưởng, tiền được cho.', until: (c) => flowBtn(c)?.getAttribute('aria-pressed') === 'true', ensure: (k, c) => { if (!quickOpen(c)) k.openQuick('tx'); } },
      { id: 'quick.lend', kind: 'info', text: 'Cho người khác mượn tiền: ghi vào **Gửi tiết kiệm**. Khi họ trả lại: ghi vào **Rút tiết kiệm**. Hai khoản này không phải chi tiêu.' },
      { id: 'quick.cal', kind: 'tap', target: '[data-sheet-tab="cal"]', text: 'Chạm thẻ **Lịch chi** (hình lịch). Ở đây bạn đánh dấu ngày định chi cho Hẹn hò, Xe, Bạn bè.', until: (c) => !!c.q('[data-cal-sheet]'), ensure: (k, c) => { if (!quickOpen(c) && !c.q('[data-cal-sheet]')) k.openQuick('cal'); } },
      { id: 'quick.mark', kind: 'tap', target: (c) => calBox(c), text: 'Chạm một ô để **đánh dấu / bỏ đánh dấu** ngày chi. Các khoản **Theo lịch** sẽ chia ngân sách theo những ngày này.', ensure: (k) => k.openQuick('cal') },
      { id: 'quick.swipe', kind: 'swipe', dir: 'ltr', only: 'phone', text: 'Trong cửa sổ này cũng **vuốt ngang** được: vuốt từ **trái sang phải** để quay về **Tiền chi / Tiền thu**.', until: (c) => !c.q('[data-cal-sheet]'), ensure: (k) => k.openQuick('cal') },
      { id: 'quick.end', kind: 'info', text: 'Bạn đã biết cách ghi, sửa, xoá khoản chi và đánh dấu lịch chi.', ensure: (k) => k.closeAll() },
    ],
  },
  // ─────────────────────────────────────────────────────────────── 5. HÔM NAY
  {
    id: 'today', icon: Sun, title: 'Hôm nay', blurb: 'Còn được chi bao nhiêu hôm nay', route: '/',
    steps: [
      { id: 'today.period', kind: 'info', title: 'Kỳ lương 25 → 24', text: 'App tính theo **kỳ lương**: từ ngày **25** đến ngày **24** tháng sau. Qua ngày 25 là sang kỳ mới.' },
      { id: 'today.hero', kind: 'info', look: true, route: '/', target: '[data-no-swipe]', text: 'Số lớn là **Còn được chi hôm nay**. Thanh bên dưới cho thấy đã chi bao nhiêu so với mức được chi.' },
      { id: 'today.next', kind: 'tap', target: '[data-no-swipe] [data-day-next]', text: 'Chạm **›** để xem ngày mai.', until: (c) => !!c.q('[data-back-today]') },
      { id: 'today.back', kind: 'tap', target: '[data-back-today]', text: 'Chạm nút **về hôm nay** (hình lịch có dấu tích).', until: (c) => !c.q('[data-back-today]') },
      { id: 'today.swipe', kind: 'swipe', only: 'phone', target: '[data-no-swipe]', text: 'Trên điện thoại còn **vuốt ngang** ngay trên thẻ này để đổi ngày. Vuốt sang **trái** để xem ngày mai.', until: (c) => !!c.q('[data-back-today]') },
      { id: 'today.back2', kind: 'tap', only: 'phone', target: '[data-back-today]', text: 'Chạm nút **về hôm nay**.', until: (c) => !c.q('[data-back-today]') },
      { id: 'today.cats', kind: 'info', look: true, target: (c) => card(c.q(aria('Hạng mục hiển thị'))), text: '**Theo danh mục**: mỗi thanh cho biết hôm nay còn được chi bao nhiêu cho từng danh mục.' },
      { id: 'today.seg', kind: 'tap', target: aria('Hạng mục hiển thị'), text: 'Chạm **Tất cả** để xem cả những danh mục hôm nay chưa được chi.' },
      { id: 'today.timeline', kind: 'info', look: true, target: (c) => card(c.q('[data-tl-scroll]')), text: '**Time-Line**: các ngày trong kỳ. Chấm là ngày có khoản dự định chi hoặc sự kiện.' },
      { id: 'today.day', kind: 'tap', target: () => tlDay(), text: 'Chạm một ngày để xem chi tiết ngày đó ngay bên dưới.' },
      { id: 'today.colors', kind: 'info', text: 'App chỉ dùng **hai màu cảnh báo**: **Đỏ** = vượt ngân sách / hết quỹ; **Vàng** = sắp hết, sắp tới sự kiện. **Không màu** = ổn.' },
      { id: 'today.table', kind: 'info', look: true, target: (c) => card(c.q(aria('Nhóm danh mục'))), text: '**Chi tiết từng danh mục**: ngân sách kỳ và phần đã chi, lọc theo nhóm Cố định / Linh động / Trả nợ.' },
    ],
  },
  // ─────────────────────────────────────────────────────────────── 6. BÁO CÁO
  {
    id: 'report', icon: ChartPie, title: 'Báo cáo', blurb: 'Xem kỳ lương đã chi ra sao', route: '/bao-cao/',
    steps: [
      { id: 'report.intro', kind: 'info', look: true, route: '/bao-cao/', target: '[data-period-nav]', text: 'Báo cáo cho biết **một kỳ lương** tiền đi đâu. Mặc định là kỳ này.' },
      { id: 'report.prev', kind: 'tap', route: '/bao-cao/', target: (c) => c.q(`main ${aria('Kỳ trước')}`), text: 'Chạm **‹** để xem **kỳ trước**.', enter: (c) => { c.mem.n = navText(c); }, until: (c) => navText(c) !== c.mem.n },
      { id: 'report.today', kind: 'tap', target: '[data-period-today]', text: 'Chạm nút **Kỳ này** để quay về kỳ hiện tại.', enter: (c) => { c.mem.n = navText(c); }, until: (c) => navText(c) !== c.mem.n },
      { id: 'report.own', kind: 'info', look: true, target: (c) => card(c.q('[data-own-card]')), text: '**Tiền của bạn đến ngày lương**: còn bao nhiêu tiền thật sự của mình, mỗi ngày tiêu được bao nhiêu và có đủ tới ngày lương không.' },
      { id: 'report.debt', kind: 'info', look: true, target: (c) => card(c.q('[data-debt-card]')), text: '**Đường hết nợ**: ghi các khoản đang nợ kèm hạn trả, app cho biết tới hạn còn thiếu bao nhiêu.' },
      { id: 'report.flow', kind: 'info', look: true, target: (c) => card(c.q('[data-flow-table-btn]')), text: '**Dòng tiền**: tiền vào, tiền ra và còn lại bao nhiêu. Chạm một cột để xem các khoản tạo nên cột đó.' },
      { id: 'report.table', kind: 'tap', target: '[data-flow-table-btn]', text: 'Chạm nút **bảng** để xem Thực tế so với Kế hoạch.', until: (c) => !!c.q('[data-flow-table]') },
      { id: 'report.close', kind: 'tap', target: '[aria-modal="true"] button[aria-label]', text: 'Chạm **✕** để đóng bảng.', until: (c) => !c.q('[data-flow-table]') },
      { id: 'report.end', kind: 'info', text: 'Phía dưới còn biểu đồ **chi theo ngày**: chọn 7 ngày hoặc cả kỳ, chọn danh mục để xem ngày nào chi nhiều.' },
    ],
  },
  // ─────────────────────────────────────────────────────────────── 7. NGÂN SÁCH
  {
    id: 'plan', icon: Wallet, title: 'Ngân sách', blurb: 'Lập kế hoạch từng kỳ lương', route: '/ngan-sach/',
    steps: [
      { id: 'plan.intro', kind: 'info', look: true, route: '/ngan-sach/', target: '[data-plan-table]', text: 'Đây là **kế hoạch từng kỳ lương**. Các **ô vàng** là ô bạn gõ số vào được; các số còn lại app tự tính.' },
      { id: 'plan.cell', kind: 'type', target: (c) => c.q(`[data-plan-table] input${ariaStart('Kế hoạch')}`), text: 'Gõ một **số mới** vào ô kế hoạch rồi chạm **Tiếp** (hoặc bấm Enter). Tổng chi bên dưới đổi theo.', enter: (c) => { c.mem.n = JSON.stringify(c.app.data.budgets); c.mem.v = (c.q(`[data-plan-table] input${ariaStart('Kế hoạch')}`) as HTMLInputElement | null)?.value ?? ''; }, until: (c) => JSON.stringify(c.app.data.budgets) !== c.mem.n || (c.q(`[data-plan-table] input${ariaStart('Kế hoạch')}`) as HTMLInputElement | null)?.value !== c.mem.v },
      { id: 'plan.carry', kind: 'info', look: true, target: `[data-plan-table] tr[data-row="${'Số dư chuyển sang'}"]`, text: '**Dư chuyển sang**: app tự lấy số cuối kỳ trước. Muốn khác thì gõ **số tiền bạn đang có** vào ô này, kỳ nào cũng được.' },
      { id: 'plan.fill', kind: 'info', look: true, target: '[data-actual-head]', text: 'Cột **Thực tế** là số đã chi của kỳ đang chọn. **Chạm một số** ở đó để đặt kế hoạch bằng đúng số này; nút **Lấy số chi thực tế** ở đầu bảng làm cả bảng một lượt.' },
      { id: 'plan.next', kind: 'tap', target: (c) => c.q(`[data-plan-picker] ${aria('Kỳ sau')}`), text: 'Chạm **›** để sang kỳ sau (chưa có kế hoạch).', until: (c) => !!c.q('[data-copy-prev]') },
      { id: 'plan.copy', kind: 'tap', target: '[data-copy-prev]', text: 'Chạm nút **Sao chép kỳ trước** để lấy luôn kế hoạch kỳ trước làm điểm xuất phát.', until: (c) => !c.q('[data-copy-prev]') },
      { id: 'plan.cur', kind: 'tap', target: (c) => c.q(`[data-plan-picker] ${aria('Kỳ này')}`), text: 'Chạm nút **Kỳ này** để quay về kỳ hiện tại.', until: (c) => !c.q(`[data-plan-picker] ${aria('Kỳ này')}`) },
      { id: 'plan.avg', kind: 'tap', target: '[data-take-avg]', text: 'Chạm **Take Average** (hình Σ): app tính trung bình chi các kỳ trước để đề xuất kế hoạch.', until: (c) => !!c.q('[data-avg-preview]') },
      { id: 'plan.preview', kind: 'info', look: true, target: '[data-avg-preview]', text: 'Đây là **bản xem trước**: số hiện tại → số đề xuất cho từng danh mục chi. Chưa lưu gì cho đến khi bạn bấm Áp dụng.' },
      { id: 'plan.apply', kind: 'tap', target: '[data-avg-apply]', text: 'Chạm **Áp dụng**.', until: (c) => !c.q('[data-avg-preview]') },
      { id: 'plan.undo', kind: 'tap', target: '[data-avg-undo] button', text: 'Không ưng thì chạm **Hoàn tác** để trả lại như cũ.', until: (c) => !c.q('[data-avg-undo]') },
      { id: 'plan.row', kind: 'tap', only: 'phone', target: '[data-plan-table] tr[data-row] button[aria-expanded]', text: 'Trên điện thoại, chạm tên một dòng để xem **các kỳ trước** và **ghi chú** của dòng đó.', until: (c) => !!c.q('[data-plan-table] tr[data-detail]') },
      { id: 'plan.end', kind: 'info', text: 'Kế hoạch càng sát thực tế thì trang **Hôm nay** và **Thông báo** càng đúng.' },
    ],
  },
  // ─────────────────────────────────────────────────────────────── 8. THÔNG BÁO
  {
    id: 'notice', icon: Bell, title: 'Thông báo', blurb: 'Cảnh báo, sự kiện sắp tới', route: '/',
    steps: [
      { id: 'notice.open', kind: 'tap', route: '/', target: BELL, text: 'Chạm **chuông** ở góc trên. Số đỏ trên chuông là số mục **chưa đọc**.', until: (c) => !!c.q('[data-notice-panel]'), ensure: (k) => k.closeAll() },
      { id: 'notice.panel', kind: 'info', look: true, target: '[data-notice-panel]', text: 'Bảng thông báo gồm **cảnh báo hôm nay**, **kế hoạch chi sắp tới** và **sự kiện**. Đỏ là việc cần xử lý trước, vàng là cần chú ý.', ensure: (k) => k.openNotice() },
      { id: 'notice.advice', kind: 'tap', target: '[data-advice] button', text: 'Chạm một cảnh báo để xem **vì sao** app cảnh báo. Xem là coi như **đã đọc**.', until: (c) => !!c.q('[data-adv-list]'), ensure: (k) => k.openNotice() },
      { id: 'notice.why', kind: 'info', look: true, target: '[data-adv-list]', text: 'Đây là **các khoản chi** làm nên cảnh báo đó.' },
      { id: 'notice.close', kind: 'tap', target: '[aria-modal="true"] button[aria-label]', text: 'Chạm **✕** để đóng.', until: (c) => !c.q('[data-adv-list]') },
      { id: 'notice.end', kind: 'info', text: 'Mở chuông mỗi sáng là biết hôm nay cần chú ý gì. Chạm ra ngoài hoặc vuốt sang phải để ẩn bảng.', ensure: (k) => k.closeAll() },
    ],
  },
  // ─────────────────────────────────────────────────────────────── 9. CÀI ĐẶT
  {
    id: 'settings', icon: Settings, title: 'Cài đặt', blurb: 'Màn hình chờ, tên danh mục, sao lưu', route: '/cai-dat/',
    steps: [
      { id: 'set.veil', kind: 'tap', route: '/cai-dat/', target: '[data-veil-switch]', text: 'Màn hình chờ hiện một câu trích dẫn mỗi lần đổi tab. Chạm **nút gạt** để bật/tắt.' },
      { id: 'set.names', kind: 'tap', target: '#catnames > h2 > button', text: 'Chạm để mở **Tên danh mục theo ngôn ngữ**.', until: (c) => c.q('#catnames > h2 > button')?.getAttribute('aria-expanded') === 'true' },
      { id: 'set.names2', kind: 'info', look: true, target: '#catnames', text: 'Mỗi danh mục có thể có **tên riêng** cho từng ngôn ngữ. Dòng **EN** bên dưới luôn là tên tiếng Anh để bạn đối chiếu.' },
      { id: 'set.sync', kind: 'info', look: true, target: (c) => card(c.q(`[aria-label^="${t('Làm mới')}"]`)), text: '**Đồng bộ**: dữ liệu tự lưu lên máy chủ. Chạm **làm mới** để tải bản mới nhất khi dùng nhiều thiết bị.' },
      { id: 'set.backup', kind: 'info', look: true, target: (c) => card(c.q('[data-backup]')), text: '**Sao lưu** tải về một file .zip chứa toàn bộ dữ liệu. **Nhập dữ liệu** thay **toàn bộ** sổ hiện tại bằng một file sao lưu — chỉ dùng khi chắc chắn. Hướng dẫn sẽ không bấm hộ bạn nút này.' },
      { id: 'set.conn', kind: 'tap', target: '[data-conn-toggle]', text: 'Chạm **Xem chi tiết** để xem tài khoản đang đăng nhập.', until: (c) => c.q('[data-conn-toggle]')?.getAttribute('aria-expanded') === 'true' },
      { id: 'set.lock', kind: 'info', look: true, target: (c) => c.q(aria('Khoá ngay'))?.parentElement ?? null, text: '**Khoá ngay** (ổ khoá): lần mở sau phải nhập PIN, dùng khi đưa máy cho người khác. **Đăng xuất** (mũi tên đỏ) xoá đăng nhập khỏi máy này. Hướng dẫn sẽ không bấm hộ bạn hai nút này.' },
      { id: 'set.guide', kind: 'info', look: true, target: '[data-guide-link]', text: 'Hết rồi! Muốn xem lại bất cứ phần nào: **Cài đặt → Hướng dẫn**.' },
    ],
  },
];

export const chapterOf = (id: ChapterId): Chapter => CHAPTERS.find((c) => c.id === id) ?? CHAPTERS[0];
