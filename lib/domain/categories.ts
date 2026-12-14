import type { Category, Group } from './types';

/** Vai trò nghiệp vụ gắn với `order` của danh mục, nên đổi tên danh mục không làm hỏng quy tắc. */
export const ROLE = {
  salary: 1, overtime: 2, otherIncome: 3,
  housing: 4, utilities: 5,
  food: 6, dating: 7, vehicle: 8, living: 9, friends: 10, special: 11, other: 12,
  loanIn: 13, repay: 14, deposit: 15, withdraw: 16,
} as const;

export const COLORS = {
  income: '#2E9C8F', fixed: '#9C4A2E', fixedAlt: '#E0915F', flex: '#E0A93B', debt: '#7D8796',
  saving: '#2F6DB3', balance: '#595959', red: '#D9534F', yellow: '#FFF1C2', input: '#FFF4CC',
  header: '#404040', chartBorder: '#7F7F7F', grid: '#E7E7E7', total: '#F2F2F2', line: '#BFBFBF',
} as const;

export const GROUP_COLOR: Record<Group, string> = {
  'Thu nhập': COLORS.income, 'Cố định': COLORS.fixed, 'Linh động': COLORS.flex, 'Nợ': COLORS.debt, 'Tiết kiệm': COLORS.saving,
};

const c = (order: number, name: string, group: Group, flow: 'in' | 'out', color: string, note: string): Category =>
  ({ order, name, group, flow, color, note });

export const DEFAULT_CATEGORIES: Category[] = [
  c(1, 'Lương', 'Thu nhập', 'in', '#2E9C8F', 'Lương thực nhận ngày 25.'),
  c(2, 'Tăng ca & thưởng', 'Thu nhập', 'in', '#2E9C8F', 'Tăng ca, thưởng cải tiến, incentive, thưởng Tết. Quy tắc: 100% vào tiết kiệm.'),
  c(3, 'Thu khác', 'Thu nhập', 'in', '#2E9C8F', 'Bán đồ, hoàn tiền, quà bằng tiền.'),
  c(4, 'Nhà & điện nước', 'Cố định', 'out', '#9C4A2E', 'Tiền trọ, điện, nước, wifi.'),
  c(5, 'Cước & ứng dụng', 'Cố định', 'out', '#E0915F', 'Cước điện thoại, Spotify, Claude… Ghi tên dịch vụ ở Nội dung.'),
  c(6, 'Ăn uống', 'Linh động', 'out', '#F2A600', 'Bữa ăn, ăn vặt, nước uống, đồ ăn mua ở tạp hoá. Mục Tiêu Hôm Nay chia đều mỗi ngày.'),
  c(7, 'Hẹn hò', 'Linh động', 'out', '#EE7FAC', 'Mọi khoản khi đi cùng người yêu. Chia theo Lịch.'),
  c(8, 'Xe & đi lại', 'Linh động', 'out', '#008A17', 'Xăng, grab đi làm, gửi xe, rửa xe, thay nhớt. Chia theo Lịch.'),
  c(9, 'Sinh hoạt & cá nhân', 'Linh động', 'out', '#6A4CE2', 'Giặt, sửa đồ, cắt tóc, mỹ phẩm, gym, đồ dùng. Chia đều mỗi ngày.'),
  c(10, 'Bạn bè & hiếu hỉ', 'Linh động', 'out', '#F47230', 'Đi chơi với bạn bè, mừng cưới, quà, thăm hỏi. Chia theo Lịch.'),
  c(11, 'Dịp đặc biệt', 'Linh động', 'out', '#257DE0', 'Kỷ niệm, sinh nhật, lễ, du lịch. Quỹ cộng dồn: phần chưa dùng chuyển sang kỳ sau.'),
  c(12, 'Khác', 'Linh động', 'out', '#00B894', 'Khoản nhỏ không thuộc mục nào ở trên. Chia đều mỗi ngày.'),
  c(13, 'Vay (tiền vào)', 'Nợ', 'in', '#7D8796', 'Tiền vay nhận vào. Nội dung ghi tên người cho vay.'),
  c(14, 'Trả nợ', 'Nợ', 'out', '#7D8796', 'Trả Shopee, thẻ tín dụng, trả bạn bè. Nội dung ghi tên chủ nợ.'),
  c(15, 'Gửi tiết kiệm', 'Tiết kiệm', 'out', '#2F6DB3', 'Chuyển vào tiết kiệm. Cho người khác mượn cũng ghi ở đây.'),
  c(16, 'Rút tiết kiệm', 'Tiết kiệm', 'in', '#2F6DB3', 'Rút tiết kiệm về tiêu, hoặc nhận lại tiền đã cho mượn.'),
];

export const INCOME_ORDERS = [ROLE.salary, ROLE.overtime, ROLE.otherIncome];
export const FIXED_ORDERS = [ROLE.housing, ROLE.utilities];
export const FLEX_ORDERS = [ROLE.food, ROLE.dating, ROLE.vehicle, ROLE.living, ROLE.friends, ROLE.special, ROLE.other];
export const SPEND_ORDERS = [...FIXED_ORDERS, ...FLEX_ORDERS];
/** 6 danh mục có mặt trong "Mục Tiêu Hôm Nay" (không có Dịp đặc biệt). */
export const TODAY_ORDERS = [ROLE.food, ROLE.dating, ROLE.vehicle, ROLE.living, ROLE.friends, ROLE.other];
export type ScheduleKind = 'daily' | 'hen_ho' | 'xe' | 'ban_be';
export const SCHEDULE_OF: Record<number, ScheduleKind> = {
  [ROLE.food]: 'daily', [ROLE.dating]: 'hen_ho', [ROLE.vehicle]: 'xe',
  [ROLE.living]: 'daily', [ROLE.friends]: 'ban_be', [ROLE.other]: 'daily',
};
