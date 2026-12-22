import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './en.json'

/**
 * i18n kiểu gettext: CHÍNH câu tiếng Việt là khóa → t('Tất cả').
 * - Chế độ VI: t() trả về nguyên khóa (không cần file vi).
 * - Chế độ EN: tra trong en.json; thiếu thì vẫn hiện tiếng Việt (không lộ khóa lạ).
 * - Thêm chữ mới: viết t('câu tiếng Việt') rồi thêm "câu tiếng Việt": "English" vào en.json.
 * Chạy `npm run i18n:check` để liệt kê khóa còn thiếu.
 */
const STORAGE_KEY = 'lang'

function readSaved() {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    return v === 'en' || v === 'vi' ? v : 'vi'
  } catch {
    return 'vi'
  }
}

i18n.use(initReactI18next).init({
  resources: { en: { translation: en } },
  lng: readSaved(),
  fallbackLng: false,
  keySeparator: false,
  nsSeparator: false,
  returnEmptyString: false,
  interpolation: { escapeValue: false },
})

if (typeof document !== 'undefined') document.documentElement.lang = i18n.language

i18n.on('languageChanged', (lng) => {
  try {
    localStorage.setItem(STORAGE_KEY, lng)
  } catch {
    /* bỏ qua: trình duyệt chặn lưu trữ */
  }
  if (typeof document !== 'undefined') document.documentElement.lang = lng
})

/** Dịch ngoài component (hook, util, hàm thuần) — gọi lúc render, không gọi ở mức module */
export const tx = (key, opts) => i18n.t(key, opts)

export default i18n
