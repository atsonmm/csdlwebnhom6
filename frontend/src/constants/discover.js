/* Nội dung trang trí (thành phố, blog, tiêu đề lịch diễn) — sự kiện lấy từ API */

/** Phần 7 · Lịch diễn */
export const schedules = {
  weekend: {
    heading: 'Cuối tuần này đi đâu?',
    sheet: 'LỊCH DIỄN · 07–08.11',
  },
  month: {
    heading: 'Tháng này có gì hay?',
    sheet: 'LỊCH DIỄN · THÁNG 11',
  },
}

/** Phần 8 · Thành phố */
// match: tên thành phố lưu ở events.city (API). "Nơi khác" = mọi nơi ngoài hai thành phố lớn
export const cities = [
  { id: 'hcm', code: 'SGN', name: 'TP. Hồ Chí Minh', match: ['TP.HCM', 'TP. Hồ Chí Minh', 'Hồ Chí Minh'] },
  { id: 'hn', code: 'HAN', name: 'Hà Nội', match: ['Hà Nội'] },
  { id: 'khac', code: 'VN', name: 'Nơi khác', match: null },
]

const KNOWN = cities.flatMap((c) => c.match || [])
/** Sự kiện (thẻ từ API, có trường city) có thuộc thành phố cityId không */
export const inCity = (cityId, eventCity) => {
  const c = cities.find((x) => x.id === cityId)
  if (!c) return false
  return c.match ? c.match.includes(eventCity) : !KNOWN.includes(eventCity)
}

/** Phần 9 · Bản tin TicketNow — 4 chuyên mục; mỗi bài có trang riêng /ban-tin/:id */
export const blogCategories = [
  { id: 'all', label: 'Tất cả' },
  { id: 'su-kien', label: 'Về sự kiện' },
  { id: 'bi-kip', label: 'Bí kíp' },
  { id: 'uu-dai', label: 'Ưu đãi' },
]

// Ảnh bài viết: src/assets/ban-tin/<id bài>.jpg (16:9)
const BLOG_IMAGES = import.meta.glob('../assets/ban-tin/*.jpg', { eager: true, import: 'default' })
export const blogImage = (id) => BLOG_IMAGES[`../assets/ban-tin/${id}.jpg`]

export const blogPosts = [
  {
    id: 've-nha-mo-ban',
    cat: 'su-kien',
    date: '05.11.2026',
    kicker: 'VỀ SỰ KIỆN',
    title: '“Về Nhà” — đêm gặp gỡ mở bán vé từ 799.000 ₫',
    excerpt:
      'Có những đêm nhạc để nghe, và có những đêm để gặp lại nhau. Buổi fanmeeting tại Nhà hát Hoa Mộc hứa hẹn một khoảng cách gần hơn bao giờ hết…',
    body: [
      'Fanmeeting “Về Nhà” chính thức mở bán vé trên TicketNow với ba hạng vé, giá từ 799.000 ₫. Chương trình gồm phần giao lưu, trò chơi cùng khán giả và một mini live nhiều ca khúc chưa từng biểu diễn.',
      'Mỗi tài khoản được mua tối đa 4 vé cho mỗi hạng. Khán giả nên đăng nhập trước giờ mở bán và chuẩn bị sẵn phương thức thanh toán để giữ chỗ nhanh nhất.',
      'Vé điện tử có mã QR riêng, hiển thị trong mục “Vé của tôi” ngay sau khi thanh toán thành công.',
    ],
  },
  {
    id: 'anh-em-vuot-nui-dem-3-4',
    cat: 'su-kien',
    date: '02.11.2026',
    kicker: 'VỀ SỰ KIỆN',
    title: 'Concert Anh Em Vượt Núi công bố đêm 3 và 4, vé từ 1 triệu đồng',
    excerpt: 'Ban tổ chức chính thức mở thêm hai đêm diễn sau khi hai đêm đầu bán hết chỉ trong 15 phút…',
    body: [
      'Sau khi hai đêm diễn đầu tiên bán hết vé chỉ trong 15 phút, Ban tổ chức quyết định mở thêm đêm 3 và đêm 4 tại cùng địa điểm.',
      'Sơ đồ khu vực giữ nguyên, giá vé từ 1.000.000 ₫. Khán giả đã mua vé hai đêm đầu không cần làm thêm thủ tục gì.',
    ],
  },
  {
    id: 'trang-chu-moi',
    cat: 'su-kien',
    date: '28.10.2026',
    kicker: 'VỀ SỰ KIỆN',
    title: 'TicketNow ra mắt trang chủ mới: cả thế giới giải trí trong một xấp vé',
    excerpt: 'Giao diện mới lấy cảm hứng từ những tấm vé giấy, giúp bạn tìm sự kiện nhanh hơn và vui hơn…',
    body: [
      'Trang chủ mới sắp xếp sự kiện theo thể loại, thành phố và lịch diễn cuối tuần, giúp bạn tìm được buổi diễn phù hợp chỉ sau vài lần bấm.',
      'Bạn có thể lọc theo danh mục ngay trên thanh đầu trang, hoặc gõ tên nghệ sĩ, địa điểm vào ô tìm kiếm — không dấu vẫn tìm được.',
    ],
  },
  {
    id: 'hang-cho-mua-ve',
    cat: 'bi-kip',
    date: '25.10.2026',
    kicker: 'BÍ KÍP',
    title: '5 điều cần biết trước khi vào hàng chờ mua vé concert',
    excerpt: 'Đăng nhập sớm, lưu sẵn phương thức thanh toán và đừng bao giờ tải lại trang khi đang trong hàng chờ…',
    body: [
      '1. Đăng nhập trước giờ mở bán ít nhất 10 phút. 2. Kiểm tra kết nối mạng ổn định. 3. Chọn sẵn hạng vé muốn mua để không mất thời gian cân nhắc.',
      '4. Sau khi chọn vé, chỗ của bạn được giữ 15 phút — hãy hoàn tất thanh toán trong thời gian này. 5. Không tải lại trang khi đang thanh toán để tránh mất chỗ.',
    ],
  },
  {
    id: 'chon-cho-nha-hat',
    cat: 'bi-kip',
    date: '20.10.2026',
    kicker: 'BÍ KÍP',
    title: 'Chọn chỗ ngồi nhà hát: hàng nào nghe hay, nhìn rõ nhất?',
    excerpt: 'Không phải hàng đầu lúc nào cũng là lựa chọn tốt nhất. Đây là bí kíp từ các kỹ sư âm thanh…',
    body: [
      'Với nhà hát, khu giữa từ hàng 6 đến hàng 12 thường cho âm thanh cân bằng nhất vì gần vị trí bàn điều khiển âm thanh.',
      'Ngồi quá sát sân khấu có thể phải ngước nhìn lâu; ban công tầng 1 lại cho góc nhìn toàn cảnh rất hợp với nhạc kịch có nhiều cảnh dàn dựng.',
    ],
  },
  {
    id: 'lightstick-4-gio-sang',
    cat: 'bi-kip',
    date: '15.10.2026',
    kicker: 'BÍ KÍP',
    title: 'Đi concert lần đầu: mang gì, mặc gì, đến lúc nào?',
    excerpt: 'Pin dự phòng, giấy tờ tuỳ thân và một đôi giày thật êm — danh sách ngắn gọn cho người mới đi show…',
    body: [
      'Hãy mang theo giấy tờ tuỳ thân trùng với thông tin người nhận vé, pin dự phòng và mở sẵn mã QR trong mục “Vé của tôi” trước khi tới cổng.',
      'Nên có mặt trước giờ mở cửa 45–60 phút, đặc biệt với sự kiện đứng (khu vực không có ghế).',
    ],
  },
  {
    id: 'qr-giam-50k',
    cat: 'uu-dai',
    date: '01.11.2026',
    kicker: 'ƯU ĐÃI',
    title: 'Mã NHIP50: giảm 50.000 ₫ cho đơn từ 500.000 ₫',
    excerpt: 'Nhập mã ở bước thanh toán, dùng được với mọi cách thanh toán. Xem điều kiện trước khi đặt vé…',
    body: [
      'Nhập mã NHIP50 ở bước thanh toán để được giảm 50.000 ₫ khi tổng tiền vé của đơn, tính trước khi giảm, từ 500.000 ₫ trở lên.',
      'Mã dùng được cho mọi sự kiện đang bán trên TicketNow và mọi cách thanh toán. Mỗi đơn chỉ dùng được một mã. Mã không áp dụng cho vé bán lại và không quy đổi thành tiền mặt.',
    ],
  },
  {
    id: 'the-thanh-vien',
    cat: 'uu-dai',
    date: '10.10.2026',
    kicker: 'ƯU ĐÃI',
    title: 'Thẻ thành viên Trạm Âm Thanh: ưu tiên mua vé trước 48 giờ',
    excerpt: 'Chủ thẻ được vào hàng chờ sớm và nhận quà tặng độc quyền tại mỗi đêm diễn…',
    body: [
      'Chủ thẻ thành viên được mua vé sớm 48 giờ trước giờ mở bán chung với các sự kiện tham gia chương trình.',
      'Ngoài ra, chủ thẻ nhận quà tặng độc quyền tại quầy check-in của mỗi đêm diễn.',
    ],
  },
]
