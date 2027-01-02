import { useState } from 'react'

/** Đang gõ năm thì trình duyệt báo 0002, 0020, 0202 rồi mới tới 2027: chưa đủ năm là chưa xong */
const unfinished = (v) => v !== '' && v < '1900'

/**
 * Ô chọn ngày cho bộ lọc: giữ riêng phần đang gõ, chỉ gọi onChange(yyyy-mm-dd hoặc '') khi ngày đã đủ.
 * Nếu báo ra ngoài ngay từng phím, trang lọc lại và ghi đè lên ô khi người dùng chưa gõ xong.
 */
export default function DateInput({ value, onChange, ...props }) {
  const [draft, setDraft] = useState(value)
  const [seen, setSeen] = useState(value)
  if (value !== seen) { // bên ngoài đổi giá trị (Xoá bộ lọc, Back)
    setSeen(value)
    setDraft(value)
  }
  return (
    <input
      {...props}
      type="date"
      value={draft}
      onChange={(e) => {
        const v = e.target.value
        setDraft(v)
        if (!unfinished(v)) onChange(v)
      }}
      onBlur={() => setDraft(value)} // bỏ dở giữa chừng: trả về ngày đang lọc
    />
  )
}
