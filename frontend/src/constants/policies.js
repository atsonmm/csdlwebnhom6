/* ==========================================================================
   ĐIỀU KHOẢN SỬ DỤNG & CHÍNH SÁCH BẢO MẬT THÔNG TIN CÁ NHÂN
   Bản mẫu soạn theo đúng cách hệ thống TicketNow đang vận hành.
   Thay các mục [TRONG NGOẶC VUÔNG] bằng thông tin doanh nghiệp và nhờ
   luật sư rà soát trước khi đưa vào sử dụng chính thức.
   ========================================================================== */

export const COMPANY = {
  name: 'Nhà Soạn Code',
  address: '334 Nguyễn Trãi, Thanh Xuân, Hà Nội, Việt Nam',
  email: 'claudeaihus@gmail.com',
  hotline: '0973733JQK',
  businessCode: '88',
  representative: 'Chẳng phải là anh',
}

const C = COMPANY

export const POLICIES = {
  terms: {
    path: '/dieu-khoan-su-dung',
    title: 'Điều khoản sử dụng',
    updated: '06/11/2026',
    intro: `Chào mừng bạn đến với TicketNow, nền tảng phân phối vé sự kiện do ${C.name} (“TicketNow”, “chúng tôi”) vận hành. Khi tạo tài khoản, đăng nhập hoặc mua vé, bạn xác nhận đã đọc, hiểu và đồng ý với các điều khoản dưới đây.`,
    sections: [
      {
        heading: '1. Phạm vi dịch vụ',
        paragraphs: [
          'TicketNow là nơi kết nối khán giả với các Ban tổ chức sự kiện (ca nhạc, sân khấu, thể thao, hội thảo, tham quan…). Chúng tôi cung cấp công cụ đăng bán vé, thanh toán, phát hành vé điện tử và soát vé.',
          'Ban tổ chức là đơn vị chịu trách nhiệm chính về nội dung, chất lượng và việc diễn ra sự kiện. TicketNow chịu trách nhiệm về việc bán vé, thu tiền và phát hành vé hợp lệ trên nền tảng.',
        ],
      },
      {
        heading: '2. Tài khoản',
        list: [
          'Bạn đăng ký bằng email hoặc số điện thoại chính chủ và chịu trách nhiệm về tính chính xác của thông tin cung cấp.',
          'Mật khẩu cần tối thiểu 8 ký tự. Bạn có trách nhiệm giữ bí mật mật khẩu; mọi giao dịch phát sinh từ tài khoản được xem là do bạn thực hiện.',
          'Để bảo vệ tài khoản, hệ thống tạm khoá đăng nhập 15 phút sau 5 lần nhập sai mật khẩu liên tiếp.',
          'Khi đặt lại mật khẩu, liên kết khôi phục chỉ có hiệu lực 15 phút và dùng được một lần; mọi phiên đăng nhập cũ trên các thiết bị khác sẽ bị đăng xuất.',
          'Chúng tôi có quyền tạm khoá hoặc chấm dứt tài khoản vi phạm điều khoản này, gian lận hoặc gây ảnh hưởng đến người dùng khác.',
        ],
      },
      {
        heading: '3. Mua vé và thanh toán',
        list: [
          'Giá vé, hạng vé, sơ đồ chỗ ngồi và số lượng còn lại do Ban tổ chức thiết lập và được hiển thị tại thời điểm đặt mua. Giá đã bao gồm VAT, không thu thêm phí dịch vụ.',
          'Mỗi đơn hàng mua tối đa 10 vé; một số hạng vé có giới hạn riêng cho mỗi đơn.',
          'Sau khi bạn chọn vé, chỗ của bạn được giữ trong 15 phút để hoàn tất thanh toán. Hết thời gian, vé được trả lại cho người mua khác.',
          'Đơn hàng chỉ được xác nhận khi thanh toán thành công. Trường hợp nhiều người cùng chọn một chỗ, người thanh toán thành công trước sẽ nhận được chỗ đó.',
          'Mã giảm giá có điều kiện áp dụng riêng (ví dụ giá trị đơn tối thiểu) và không quy đổi thành tiền mặt.',
        ],
      },
      {
        heading: '4. Vé điện tử và check-in',
        list: [
          'Mỗi vé được cấp một mã check-in và mã QR riêng. Vé có ghế ngồi ghi rõ khu, hàng và số ghế.',
          'Mỗi mã chỉ được dùng để vào cửa một lần. Không chia sẻ mã QR lên mạng xã hội; TicketNow và Ban tổ chức không chịu trách nhiệm nếu mã bị người khác sử dụng trước.',
          'Khi check-in, bạn có thể được yêu cầu xuất trình giấy tờ tuỳ thân trùng với thông tin người nhận vé.',
          'Bạn cần tuân thủ quy định của địa điểm và Ban tổ chức (độ tuổi, vật dụng mang theo, an ninh…).',
        ],
      },
      {
        heading: '5. Đổi, trả và hoàn tiền',
        list: [
          'Vé đã mua không hỗ trợ đổi, trả hoặc hoàn tiền, trừ khi sự kiện bị huỷ, hoãn hoặc thay đổi đáng kể (thời gian, địa điểm, nghệ sĩ chính).',
          'Khi sự kiện bị huỷ, tiền vé được hoàn về phương thức thanh toán ban đầu trong vòng 30 ngày làm việc kể từ ngày công bố huỷ.',
          'Khi tính năng “Chợ vé sang tay” được mở, nếu không thể tham dự bạn có thể bán lại vé trên nền tảng: mã QR cũ bị huỷ và người mua nhận mã mới.',
        ],
      },
      {
        heading: '6. Dành cho Ban tổ chức',
        list: [
          'Ban tổ chức cam kết sự kiện hợp pháp, có đủ giấy phép theo quy định và thông tin đăng bán là trung thực.',
          'Mọi sự kiện được sàn xem xét và đóng dấu duyệt trước khi mở bán. Sàn có quyền trả lại hồ sơ kèm lý do hoặc gỡ sự kiện vi phạm.',
          'Phí sàn là 5% trên giá trị mỗi vé bán ra; số dư sau khi trừ phí được đối soát và chuyển về tài khoản ngân hàng của Ban tổ chức.',
          'Ban tổ chức chịu trách nhiệm hoàn tiền cho khán giả nếu sự kiện bị huỷ hoặc thay đổi do lỗi của mình.',
        ],
      },
      {
        heading: '7. Hành vi bị cấm',
        list: [
          'Dùng công cụ tự động (bot) để mua vé, giữ chỗ hàng loạt hoặc vượt hàng chờ.',
          'Mua vé để đầu cơ, bán lại với giá cao hơn ngoài nền tảng.',
          'Giả mạo danh tính, sử dụng phương thức thanh toán không thuộc quyền sở hữu của mình.',
          'Can thiệp, dò quét, khai thác lỗ hổng hoặc làm gián đoạn hệ thống.',
        ],
      },
      {
        heading: '8. Giới hạn trách nhiệm',
        paragraphs: [
          'TicketNow nỗ lực duy trì dịch vụ ổn định nhưng không bảo đảm hệ thống hoạt động liên tục, không gián đoạn. Chúng tôi không chịu trách nhiệm với thiệt hại gián tiếp phát sinh từ việc sự kiện thay đổi do Ban tổ chức hoặc do sự kiện bất khả kháng.',
        ],
      },
      {
        heading: '9. Thay đổi điều khoản & liên hệ',
        paragraphs: [
          'Chúng tôi có thể cập nhật điều khoản này. Phiên bản mới có hiệu lực kể từ ngày đăng; thay đổi quan trọng sẽ được thông báo qua email hoặc trên trang chủ.',
          `Điều khoản được điều chỉnh bởi pháp luật Việt Nam. Mọi thắc mắc vui lòng liên hệ ${C.name}: hotline ${C.hotline}, email ${C.email}, địa chỉ ${C.address}.`,
        ],
      },
    ],
  },

  privacy: {
    path: '/chinh-sach-bao-mat',
    title: 'Chính sách bảo mật thông tin cá nhân',
    updated: '06/11/2026',
    intro: `Chính sách này giải thích TicketNow (${C.name}) thu thập, sử dụng, chia sẻ và bảo vệ dữ liệu cá nhân của bạn như thế nào, phù hợp với quy định pháp luật Việt Nam về bảo vệ dữ liệu cá nhân.`,
    sections: [
      {
        heading: '1. Dữ liệu chúng tôi thu thập',
        list: [
          'Thông tin tài khoản: họ tên, email hoặc số điện thoại, mật khẩu (chỉ lưu dưới dạng đã mã hoá).',
          'Thông tin đơn hàng: sự kiện, suất diễn, hạng vé, số ghế, mã check-in, số tiền, phương thức thanh toán và thông tin người nhận vé (họ tên, email, số điện thoại).',
          'Thông tin Ban tổ chức: tên đơn vị, số điện thoại liên hệ, giới thiệu, nội dung sự kiện đăng bán.',
          'Dữ liệu kỹ thuật: cookie phiên đăng nhập, địa chỉ IP (dùng để chống dò mật khẩu), thời điểm truy cập.',
          'Chúng tôi không lưu số thẻ ngân hàng của bạn; việc thanh toán do đối tác thanh toán xử lý.',
        ],
      },
      {
        heading: '2. Mục đích sử dụng',
        list: [
          'Tạo và quản lý tài khoản, xác thực đăng nhập, khôi phục mật khẩu.',
          'Xử lý đơn hàng, phát hành vé điện tử và gửi vé tới email người nhận.',
          'Hỗ trợ check-in, chăm sóc khách hàng, xử lý hoàn tiền khi sự kiện bị huỷ.',
          'Bảo đảm an toàn hệ thống: phát hiện gian lận, chặn đăng nhập trái phép.',
          'Gửi thông báo liên quan đến sự kiện bạn đã mua (thay đổi giờ, địa điểm). Thông tin khuyến mãi chỉ được gửi khi bạn đồng ý.',
        ],
      },
      {
        heading: '3. Chia sẻ dữ liệu',
        list: [
          'Ban tổ chức sự kiện bạn mua vé: họ tên người nhận vé, mã check-in, hạng vé, số ghế để phục vụ soát vé và liên hệ khi sự kiện thay đổi.',
          'Đối tác thanh toán: thông tin cần thiết để xử lý giao dịch.',
          'Cơ quan nhà nước có thẩm quyền khi có yêu cầu theo quy định pháp luật.',
          'Chúng tôi không bán dữ liệu cá nhân của bạn cho bên thứ ba.',
        ],
      },
      {
        heading: '4. Cookie',
        paragraphs: [
          'TicketNow dùng một cookie phiên đăng nhập bảo mật (httpOnly, không đọc được bằng mã JavaScript) có hiệu lực 30 ngày để giữ bạn đăng nhập. Cookie bị xoá khi bạn đăng xuất. Chúng tôi không dùng cookie quảng cáo của bên thứ ba.',
        ],
      },
      {
        heading: '5. Bảo mật',
        list: [
          'Mật khẩu được mã hoá một chiều (scrypt) kèm chuỗi ngẫu nhiên riêng cho từng tài khoản; ngay cả nhân viên TicketNow cũng không xem được mật khẩu gốc.',
          'Mã phiên đăng nhập và liên kết đặt lại mật khẩu chỉ được lưu dưới dạng mã băm.',
          'Giá vé và số chỗ còn lại luôn được máy chủ kiểm tra; dữ liệu gửi từ trình duyệt không thể thay đổi giá.',
          'Quyền truy cập khu vực Ban tổ chức và Quản trị được phân quyền theo vai trò tài khoản.',
        ],
      },
      {
        heading: '6. Thời gian lưu trữ',
        paragraphs: [
          'Dữ liệu tài khoản được lưu đến khi bạn yêu cầu xoá. Dữ liệu đơn hàng và hoá đơn được lưu theo thời hạn quy định của pháp luật về kế toán, thuế. Liên kết đặt lại mật khẩu hết hạn sau 15 phút; phiên đăng nhập hết hạn sau 30 ngày.',
        ],
      },
      {
        heading: '7. Quyền của bạn',
        list: [
          'Được biết và đồng ý (hoặc rút lại sự đồng ý) về việc xử lý dữ liệu của mình.',
          'Truy cập, chỉnh sửa thông tin tài khoản; yêu cầu cung cấp bản sao dữ liệu.',
          'Yêu cầu xoá tài khoản và dữ liệu, trừ dữ liệu phải lưu theo quy định pháp luật.',
          'Khiếu nại về việc xử lý dữ liệu cá nhân theo kênh liên hệ bên dưới.',
        ],
      },
      {
        heading: '8. Liên hệ',
        paragraphs: [
          `Mọi yêu cầu liên quan đến dữ liệu cá nhân, vui lòng gửi tới ${C.email} hoặc gọi ${C.hotline}. Chúng tôi phản hồi trong vòng 72 giờ làm việc. Đơn vị kiểm soát dữ liệu: ${C.name}, ${C.address}, GCN ĐKDN số ${C.businessCode}.`,
        ],
      },
    ],
  },
}

/* ---------- Các văn bản khác (liên kết ở footer) ---------- */
Object.assign(POLICIES, {
  refund: {
    path: '/chinh-sach-doi-tra',
    title: 'Chính sách đổi trả vé',
    updated: '02/01/2027',
    intro: 'Vé sự kiện gắn với một suất diễn, một khu vực hoặc một ghế cụ thể nên không thể bán lại cho người khác sau khi suất diễn đã qua. Vì vậy TicketNow áp dụng chính sách đổi trả dưới đây để cân bằng quyền lợi giữa khán giả và Ban tổ chức.',
    sections: [
      {
        heading: '1. Nguyên tắc chung',
        list: [
          'Vé đã thanh toán thành công không được đổi, trả hoặc hoàn tiền vì lý do cá nhân (bận việc, đặt nhầm số lượng, thay đổi kế hoạch…).',
          'Bạn nên kiểm tra kỹ sự kiện, suất diễn, khu vực/ghế và số lượng trước khi xác nhận thanh toán. Mỗi đơn tối đa 10 vé.',
          'Một số sự kiện có thể áp dụng điều kiện riêng do Ban tổ chức công bố tại trang sự kiện; điều kiện riêng được ưu tiên áp dụng nếu có lợi hơn cho khán giả.',
        ],
      },
      {
        heading: '2. Trường hợp được hoàn tiền 100%',
        list: [
          'Sự kiện bị huỷ.',
          'Sự kiện dời sang ngày khác và bạn không thể tham dự vào ngày mới (gửi yêu cầu trong thời hạn TicketNow thông báo, thường là 7 ngày kể từ ngày công bố lịch mới).',
          'Sự kiện thay đổi địa điểm sang tỉnh/thành phố khác, hoặc thay đổi nghệ sĩ chính đã được quảng bá.',
          'Lỗi hệ thống khiến bạn bị trừ tiền nhưng không nhận được vé, hoặc bị trừ tiền nhiều lần cho cùng một đơn hàng.',
        ],
      },
      {
        heading: '3. Thay đổi trong cùng sự kiện',
        paragraphs: [
          'Việc đổi sang suất diễn khác, khu vực khác hoặc ghế khác chỉ thực hiện được khi Ban tổ chức đồng ý và còn chỗ trống. Bạn gửi yêu cầu qua kênh hỗ trợ ít nhất 48 giờ trước giờ diễn; phần chênh lệch giá (nếu có) sẽ được thu thêm hoặc hoàn lại.',
        ],
      },
      {
        heading: '4. Cách gửi yêu cầu và thời gian hoàn tiền',
        list: [
          'Trước giờ diễn: vào “Vé của tôi”, mở “Chi tiết đơn” rồi bấm “Yêu cầu hoàn tiền”. Chọn lý do và nhập tài khoản nhận tiền. Yêu cầu áp dụng cho cả đơn và được theo dõi ngay tại trang đó.',
          'Trong lúc chờ duyệt, vé của đơn tạm khoá. Bạn có thể rút yêu cầu để dùng vé lại.',
          `Không gửi được trên web (ví dụ suất đã diễn): gửi email tới ${C.email} với tiêu đề “Hoàn vé – [mã đơn hàng]”, kèm họ tên và số điện thoại đặt vé.`,
          'Vé thuộc đơn hàng được hoàn sẽ bị vô hiệu ngay khi yêu cầu được chấp nhận; mã check-in của các vé đó không còn sử dụng được.',
          'Tiền được hoàn về tài khoản ngân hàng bạn đã nhập, hoặc phương thức đã thanh toán nếu sự kiện bị huỷ, trong 7–15 ngày làm việc, tuỳ thời gian xử lý của ngân hàng hoặc ví điện tử.',
          'Phí dịch vụ và phí thanh toán được hoàn đầy đủ khi sự kiện bị huỷ; các trường hợp khác hoàn theo thông báo cụ thể.',
        ],
      },
    ],
  },

  payment: {
    path: '/phuong-thuc-thanh-toan',
    title: 'Phương thức thanh toán',
    updated: '06/11/2026',
    intro: 'TicketNow chấp nhận các phương thức thanh toán dưới đây. Giá hiển thị đã bao gồm thuế; phí dịch vụ (nếu có) được ghi rõ ở bước thanh toán trước khi bạn xác nhận.',
    sections: [
      {
        heading: '1. Các phương thức được chấp nhận',
        list: [
          'QR ngân hàng: quét mã bằng ứng dụng ngân hàng hỗ trợ VietQR/Napas 247. Tiền được ghi nhận gần như ngay lập tức.',
          'Ví điện tử: thanh toán qua các ví điện tử liên kết với TicketNow.',
          'Thẻ ATM nội địa (có đăng ký thanh toán trực tuyến) và thẻ quốc tế Visa, Mastercard, JCB.',
        ],
      },
      {
        heading: '2. Quy trình thanh toán',
        list: [
          'Chọn suất diễn, loại vé hoặc ghế, sau đó nhập thông tin người nhận vé (họ tên, email, số điện thoại).',
          'Hệ thống giữ vé/ghế cho bạn trong 15 phút. Hết thời gian này mà chưa thanh toán, vé được trả lại để người khác có thể mua.',
          'Áp dụng mã giảm giá (nếu có) trước khi thanh toán. Mỗi mã có điều kiện giá trị đơn tối thiểu riêng.',
          'Sau khi thanh toán thành công, vé điện tử xuất hiện ngay tại mục “Vé của tôi”; mỗi vé có một mã QR và mã check-in riêng.',
        ],
      },
      {
        heading: '3. Hoá đơn',
        paragraphs: [
          `Nếu cần hoá đơn giá trị gia tăng, vui lòng gửi email tới ${C.email} trong vòng 7 ngày kể từ ngày mua, kèm mã đơn hàng và thông tin xuất hoá đơn (tên đơn vị, mã số thuế, địa chỉ).`,
        ],
      },
      {
        heading: '4. Khi gặp sự cố',
        paragraphs: [
          'Nếu tài khoản đã bị trừ tiền nhưng chưa nhận được vé sau 15 phút, đừng thanh toán lại. Hãy liên hệ hotline hoặc email hỗ trợ kèm ảnh chụp giao dịch; chúng tôi sẽ đối soát và phát hành vé hoặc hoàn tiền theo Chính sách đổi trả.',
        ],
      },
    ],
  },

  organizer: {
    path: '/dieu-khoan-ban-to-chuc',
    title: 'Điều khoản cho Ban tổ chức',
    updated: '06/11/2026',
    intro: `Điều khoản này áp dụng cho cá nhân, tổ chức đăng ký tài khoản Ban tổ chức (“BTC”) để đăng bán vé trên TicketNow, bổ sung cho Điều khoản sử dụng chung. Khi gửi sự kiện lên sàn, BTC xác nhận đã đồng ý với các điều khoản này.`,
    sections: [
      {
        heading: '1. Đăng ký Ban tổ chức',
        list: [
          'Từ tài khoản khách hàng, chọn “Tạo sự kiện” và gửi hồ sơ gồm thông tin đơn vị, người đại diện và tài khoản nhận tiền. Kênh Ban tổ chức được mở sau khi TicketNow duyệt hồ sơ.',
          'Hồ sơ chưa đạt được trả lại kèm lý do; bạn có thể sửa và gửi lại.',
          'BTC cam kết thông tin cung cấp là chính xác và có đủ tư cách pháp lý để tổ chức sự kiện, bao gồm giấy phép biểu diễn hoặc văn bản chấp thuận của cơ quan có thẩm quyền khi pháp luật yêu cầu.',
        ],
      },
      {
        heading: '2. Duyệt sự kiện',
        list: [
          'Mọi sự kiện mới đều ở trạng thái “Chờ duyệt” và chỉ được mở bán sau khi đội ngũ quản trị sàn phê duyệt.',
          'TicketNow có quyền từ chối (kèm lý do) hoặc gỡ sự kiện có nội dung vi phạm pháp luật, thuần phong mỹ tục, thông tin sai lệch hoặc thiếu giấy phép.',
          'Sau khi sự kiện đã mở bán, BTC không được tự ý thay đổi giá vé, thời gian, địa điểm hay sơ đồ chỗ ngồi mà không thông báo cho TicketNow ít nhất 72 giờ trước.',
        ],
      },
      {
        heading: '3. Phí dịch vụ và đối soát',
        list: [
          'Phí nền tảng là 5% trên doanh thu vé bán thành công (chưa gồm thuế GTGT), trừ khi hai bên có hợp đồng riêng.',
          'Doanh thu được đối soát và chuyển cho BTC trong vòng 7 ngày làm việc sau khi sự kiện kết thúc, sau khi trừ phí nền tảng và các khoản hoàn tiền cho khán giả (nếu có).',
          'BTC có thể theo dõi doanh thu, số vé bán và tỷ lệ lấp đầy theo thời gian thực tại Kênh Ban tổ chức.',
        ],
      },
      {
        heading: '4. Trách nhiệm của Ban tổ chức',
        list: [
          'Tổ chức sự kiện đúng nội dung, thời gian, địa điểm đã công bố; bảo đảm an ninh, an toàn cho khán giả.',
          'Soát vé bằng mã check-in do TicketNow phát hành; không bán vé cùng chỗ ngồi qua kênh khác gây trùng chỗ.',
          'Khi huỷ hoặc dời sự kiện, thông báo ngay cho TicketNow và chịu chi phí hoàn tiền cho khán giả theo Chính sách đổi trả.',
          'Bảo mật dữ liệu khách hàng được chia sẻ (họ tên, mã vé) và chỉ dùng cho mục đích tổ chức sự kiện.',
        ],
      },
      {
        heading: '5. Tạm ngưng và chấm dứt',
        paragraphs: [
          'TicketNow có quyền tạm giữ doanh thu, tạm ngưng bán vé hoặc khoá tài khoản BTC khi có dấu hiệu gian lận, khiếu nại nghiêm trọng từ khán giả hoặc yêu cầu từ cơ quan nhà nước có thẩm quyền.',
        ],
      },
    ],
  },

  checkin: {
    path: '/ung-dung-soat-ve',
    title: 'Ứng dụng soát vé',
    updated: '06/11/2026',
    intro: 'Công cụ soát vé của TicketNow giúp Ban tổ chức kiểm tra vé tại cửa nhanh chóng, chống vé giả và vé dùng hai lần.',
    sections: [
      {
        heading: '1. Mỗi vé một mã',
        paragraphs: [
          'Mỗi vé phát hành trên TicketNow có một mã QR và một mã check-in gồm 8 ký tự (dạng K7QF-29XM). Một đơn hàng nhiều vé sẽ có nhiều mã khác nhau, nên các thành viên trong nhóm có thể vào cửa riêng lẻ.',
        ],
      },
      {
        heading: '2. Cách soát vé',
        list: [
          'Nhân sự soát vé đăng nhập bằng tài khoản Ban tổ chức hoặc tài khoản nhân viên được BTC cấp quyền.',
          'Chọn sự kiện và suất diễn cần soát, sau đó quét mã QR trên điện thoại của khán giả hoặc nhập tay mã check-in.',
          'Hệ thống báo một trong ba kết quả: Hợp lệ (cho vào và đánh dấu đã sử dụng), Đã sử dụng (kèm thời điểm quét lần đầu), hoặc Không hợp lệ / sai suất diễn.',
          'Số lượt check-in được cập nhật theo thời gian thực trên Kênh Ban tổ chức.',
        ],
      },
      {
        heading: '3. Lưu ý cho khán giả',
        list: [
          'Mở vé tại mục “Vé của tôi” và tăng độ sáng màn hình khi đến cửa.',
          'Không chia sẻ ảnh chụp mã vé lên mạng xã hội: người khác có thể dùng mã trước bạn.',
          'Vé chỉ có giá trị cho đúng suất diễn ghi trên vé.',
        ],
      },
      {
        heading: '4. Hỗ trợ',
        paragraphs: [`Ban tổ chức cần tài khoản soát vé hoặc gặp sự cố tại cửa, vui lòng gọi hotline ${C.hotline} hoặc email ${C.email}.`],
      },
    ],
  },

  rules: {
    path: '/quy-che-hoat-dong',
    title: 'Quy chế hoạt động',
    updated: '06/11/2026',
    intro: `Quy chế này quy định hoạt động của sàn giao dịch thương mại điện tử TicketNow do ${C.name} (GCN ĐKDN số ${C.businessCode}, người đại diện: ${C.representative}) thiết lập và vận hành, áp dụng cho mọi Ban tổ chức và khách hàng tham gia giao dịch trên sàn.`,
    sections: [
      {
        heading: '1. Nguyên tắc chung',
        list: [
          'TicketNow là sàn giao dịch trung gian kết nối Ban tổ chức sự kiện (bên bán) và khán giả (bên mua).',
          'Các bên tham gia giao dịch tự nguyện, bình đẳng, thiện chí và tuân thủ pháp luật Việt Nam.',
          'Mọi sự kiện được kiểm duyệt trước khi mở bán; thông tin giá vé, thời gian, địa điểm phải công khai, minh bạch.',
        ],
      },
      {
        heading: '2. Các bên tham gia',
        list: [
          'Khách hàng: người dùng có tài khoản, mua vé và nhận vé điện tử trên sàn.',
          'Ban tổ chức: đơn vị đăng bán vé sự kiện, chịu trách nhiệm về nội dung và việc tổ chức sự kiện.',
          'Quản trị sàn: đội ngũ TicketNow, kiểm duyệt sự kiện, xử lý khiếu nại và đối soát doanh thu.',
        ],
      },
      {
        heading: '3. Quy trình giao dịch',
        list: [
          'Ban tổ chức tạo sự kiện → Quản trị sàn duyệt → sự kiện mở bán.',
          'Khách hàng chọn vé → hệ thống giữ chỗ 15 phút → thanh toán → nhận vé điện tử với mã check-in riêng cho từng vé.',
          'Khách hàng xuất trình vé tại cửa → Ban tổ chức soát vé → sau sự kiện, TicketNow đối soát và thanh toán doanh thu cho Ban tổ chức.',
        ],
      },
      {
        heading: '4. Quyền và nghĩa vụ của TicketNow',
        list: [
          'Bảo đảm hệ thống hoạt động ổn định, an toàn; lưu trữ dữ liệu giao dịch theo quy định pháp luật.',
          'Kiểm duyệt, từ chối hoặc gỡ bỏ sự kiện vi phạm; cảnh báo, tạm ngưng tài khoản có hành vi gian lận.',
          'Tiếp nhận và giải quyết khiếu nại theo Cơ chế giải quyết khiếu nại.',
          'Hợp tác với cơ quan nhà nước có thẩm quyền khi được yêu cầu.',
        ],
      },
      {
        heading: '5. Hành vi bị nghiêm cấm',
        list: [
          'Đăng bán sự kiện không có thật, sai sự thật hoặc chưa được cấp phép.',
          'Dùng công cụ tự động để mua vé hàng loạt, đầu cơ, phe vé.',
          'Làm giả, sao chép, mua bán mã vé ngoài hệ thống nhằm trục lợi.',
          'Can thiệp, tấn công hoặc khai thác lỗ hổng của hệ thống.',
        ],
      },
      {
        heading: '6. Hiệu lực',
        paragraphs: [
          'Quy chế có hiệu lực kể từ ngày đăng tải. TicketNow có thể sửa đổi quy chế và sẽ thông báo trên website ít nhất 5 ngày trước khi áp dụng.',
        ],
      },
    ],
  },

  complaints: {
    path: '/co-che-giai-quyet-khieu-nai',
    title: 'Cơ chế giải quyết khiếu nại',
    updated: '06/11/2026',
    intro: 'TicketNow cam kết tiếp nhận và giải quyết mọi khiếu nại liên quan đến giao dịch trên sàn một cách nhanh chóng, khách quan.',
    sections: [
      {
        heading: '1. Kênh tiếp nhận',
        list: [
          `Hotline: ${C.hotline} (8:00–23:00, thứ Hai đến Chủ nhật).`,
          `Email: ${C.email}.`,
          `Trực tiếp tại văn phòng: ${C.address}.`,
        ],
      },
      {
        heading: '2. Quy trình giải quyết',
        list: [
          'Bước 1 – Gửi khiếu nại: nêu rõ mã đơn hàng, nội dung khiếu nại và tài liệu kèm theo (ảnh chụp, biên lai giao dịch…).',
          'Bước 2 – Xác nhận: TicketNow xác nhận đã nhận khiếu nại trong vòng 24 giờ.',
          'Bước 3 – Xác minh: chúng tôi kiểm tra dữ liệu giao dịch và làm việc với Ban tổ chức liên quan (nếu cần).',
          'Bước 4 – Phản hồi kết quả trong tối đa 7 ngày làm việc kể từ khi nhận đủ thông tin.',
        ],
      },
      {
        heading: '3. Trách nhiệm các bên',
        paragraphs: [
          'Khiếu nại về nội dung, chất lượng sự kiện thuộc trách nhiệm của Ban tổ chức; TicketNow làm đầu mối tiếp nhận, chuyển và theo dõi việc giải quyết. Khiếu nại về thanh toán, phát hành vé, tài khoản do TicketNow trực tiếp giải quyết.',
        ],
      },
      {
        heading: '4. Khi không đạt được thoả thuận',
        paragraphs: [
          'Nếu hai bên không thống nhất được, khách hàng có thể gửi đơn tới cơ quan quản lý nhà nước về bảo vệ quyền lợi người tiêu dùng, hoặc yêu cầu Toà án có thẩm quyền giải quyết theo quy định pháp luật Việt Nam.',
        ],
      },
    ],
  },

  paymentSecurity: {
    path: '/chinh-sach-bao-mat-thanh-toan',
    title: 'Chính sách bảo mật thanh toán',
    updated: '06/11/2026',
    intro: 'Hệ thống thanh toán của TicketNow được thiết kế để thông tin tài chính của bạn không bao giờ bị lộ, kể cả với chúng tôi.',
    sections: [
      {
        heading: '1. Chúng tôi không lưu thông tin thẻ',
        paragraphs: [
          'Số thẻ, ngày hết hạn, mã CVV/CVC và mật khẩu ngân hàng được nhập trực tiếp trên trang của đối tác cổng thanh toán đạt chuẩn PCI DSS. TicketNow chỉ nhận kết quả giao dịch (thành công/thất bại, mã giao dịch, số tiền).',
        ],
      },
      {
        heading: '2. Các lớp bảo vệ',
        list: [
          'Toàn bộ dữ liệu truyền giữa trình duyệt và máy chủ được mã hoá bằng giao thức HTTPS/TLS.',
          'Thẻ nội địa xác thực bằng OTP; thẻ quốc tế xác thực 3-D Secure theo yêu cầu của ngân hàng phát hành.',
          'Đơn hàng chỉ được ghi nhận khi số tiền và mã giao dịch khớp với dữ liệu từ cổng thanh toán.',
          'Mật khẩu tài khoản được băm một chiều (scrypt); phiên đăng nhập dùng cookie bảo mật không thể đọc bằng mã JavaScript.',
        ],
      },
      {
        heading: '3. Khuyến nghị cho bạn',
        list: [
          'Chỉ thanh toán trên trang có địa chỉ chính thức của TicketNow và biểu tượng ổ khoá trên thanh địa chỉ.',
          'Không cung cấp mã OTP cho bất kỳ ai, kể cả người tự xưng là nhân viên TicketNow.',
          'Không mua vé qua đường dẫn lạ được gửi qua tin nhắn hay mạng xã hội.',
        ],
      },
      {
        heading: '4. Khi phát hiện giao dịch bất thường',
        paragraphs: [
          `Liên hệ ngay ngân hàng phát hành thẻ để khoá thẻ, đồng thời báo cho TicketNow qua hotline ${C.hotline} hoặc email ${C.email} để được hỗ trợ tra soát.`,
        ],
      },
    ],
  },
})

/** Nhóm văn bản — dùng cho footer và thanh điều hướng trang văn bản. short = tên ngắn ở footer */
export const POLICY_GROUPS = [
  { title: 'Dành cho khách hàng', ids: ['terms', 'refund', 'payment'] },
  { title: 'Dành cho Ban tổ chức', ids: ['organizer', 'checkin'] },
  { title: 'Về TicketNow', ids: ['rules', 'privacy', 'complaints', 'paymentSecurity'] },
]

/** Tên hiển thị ở footer (ngắn hơn tiêu đề trang) */
export const POLICY_SHORT = {
  refund: 'Chính sách đổi trả',
  privacy: 'Chính sách bảo mật thông tin',
}
