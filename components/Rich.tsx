import { Fragment, type ReactNode } from 'react';

/**
 * Câu dịch có chỗ chèn phần tử (chữ đậm, ô màu…): `text` chứa {tên}, `parts[tên]` là phần tử thay vào.
 * Nhờ vậy mỗi ngôn ngữ tự sắp xếp thứ tự từ (tiếng Hàn đặt động từ cuối câu…) mà không phải cắt câu thành mảnh.
 */
export function Rich({ text, parts }: { text: string; parts: Record<string, ReactNode> }) {
  return <>{text.split(/(\{\w+\})/).map((s, i) => {
    const m = /^\{(\w+)\}$/.exec(s);
    return m && m[1] in parts ? <Fragment key={i}>{parts[m[1]]}</Fragment> : s;
  })}</>;
}
