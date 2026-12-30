/** Một dòng báo khu này chưa có gì để hiện, thay cho khoảng trống */
export default function EmptyNote({ className = '', children }) {
  return <p className={`border border-dashed border-line bg-surface p-8 text-center text-sm text-muted ${className}`}>{children}</p>
}
