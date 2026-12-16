// Cầu nối để hướng dẫn đóng/mở các cửa sổ của Shell (Nhập nhanh, Giao diện, Thông báo) khi cần dựng lại bối cảnh một bước.
export interface TourControls {
  closeAll(): void;
  openQuick(tab?: 'tx' | 'cal'): void;
  openLook(): void;
  openNotice(): void;
}
let ctl: TourControls | null = null;
export const registerTourControls = (c: TourControls | null) => { ctl = c; };
export const tourControls = (): TourControls | null => ctl;
