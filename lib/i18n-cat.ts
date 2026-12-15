// Tên hiển thị của 16 danh mục mặc định ở các ngôn ngữ khác. Khoá = tên danh mục trong dữ liệu (tiếng Việt, giữ nguyên
// vì ngân sách và giao dịch tham chiếu bằng tên này). Danh mục người dùng tự thêm/đổi tên không có ở đây → hiện nguyên tên.
// Dùng " & " để chia tên dài: các biểu đồ lấy phần đầu làm nhãn ngắn (xem shortCat).
import type { Lang } from './prefs';

export const CAT_NAMES: Record<string, Record<Exclude<Lang, 'vi'>, string>> = {
  'Lương': { en: 'Salary', ko: '급여', zh: '工资' },
  'Tăng ca & thưởng': { en: 'Overtime & bonus', ko: '초과근무 & 보너스', zh: '加班 & 奖金' },
  'Thu khác': { en: 'Other income', ko: '기타 수입', zh: '其他收入' },
  'Nhà & điện nước': { en: 'Housing & utilities', ko: '주거 & 공과금', zh: '住房 & 水电' },
  'Cước & ứng dụng': { en: 'Phone & apps', ko: '통신 & 앱', zh: '话费 & 应用' },
  'Ăn uống': { en: 'Food & drink', ko: '식비', zh: '餐饮' },
  'Hẹn hò': { en: 'Dating', ko: '데이트', zh: '约会' },
  'Xe & đi lại': { en: 'Transport', ko: '교통', zh: '交通' },
  'Sinh hoạt & cá nhân': { en: 'Living & personal', ko: '생활 & 개인', zh: '生活 & 个人' },
  'Bạn bè & hiếu hỉ': { en: 'Friends & gifts', ko: '친구 & 경조사', zh: '朋友 & 人情' },
  'Dịp đặc biệt': { en: 'Special occasions', ko: '특별한 날', zh: '特殊场合' },
  'Khác': { en: 'Other', ko: '기타', zh: '其他' },
  'Vay (tiền vào)': { en: 'Loan (money in)', ko: '대출 (입금)', zh: '借款(入账)' },
  'Trả nợ': { en: 'Debt repayment', ko: '부채 상환', zh: '还债' },
  'Gửi tiết kiệm': { en: 'Savings deposit', ko: '저축 입금', zh: '存入储蓄' },
  'Rút tiết kiệm': { en: 'Savings withdrawal', ko: '저축 인출', zh: '取出储蓄' },
};
