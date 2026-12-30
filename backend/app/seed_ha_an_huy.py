"""Nạp 5 sự kiện mẫu có Hà An Huy: ảnh thật, sơ đồ sân 30.000–50.000 chỗ, bảng câu hỏi và đủ các mục.

    python -m app.seed_ha_an_huy            # xem trước, không ghi
    python -m app.seed_ha_an_huy --apply    # ghi (nên sao lưu trước)
    python -m app.seed_ha_an_huy --pictures # chỉ đổi poster mẫu bản cũ sang bản mới, không đụng ngày diễn

ĐÂY LÀ DỮ LIỆU MÔ PHỎNG của đồ án: không có đêm diễn nào thật, địa điểm là tên tự đặt. Câu DEMO luôn đứng đầu phần
giới thiệu, lưu ý và điều khoản để người xem không nhầm là sự kiện thật.
Chạy lại bao nhiêu lần cũng được: ngày tính theo lúc chạy, vé khách đã mua và câu trả lời của khách được giữ nguyên.
`python -m app.seed` gỡ bộ này ra khỏi trang chủ → muốn có lại thì chạy lại lệnh này."""
import argparse
import json
import sys
from dataclasses import dataclass
from datetime import datetime, time, timedelta
from pathlib import Path
from typing import Callable

from sqlalchemy import delete, insert, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app import seed_stadiums as stadiums
from app.config.database import make_engine
from app.config.settings import settings
from app.models.catalog import Event, HomeSlot, MapGroup, MapSeat, MapZone, TicketTier, VenueMap
from app.models.questions import EventQuestion
from app.models.sales import SeatHold, TierStock
from app.seed import SeedReport, _load_event, _upsert
from app.seed_images import is_old_sample
from app.services import map_builder
from app.services.org_maps import tiers_for_map
from app.services.questions import DEFAULT_QUESTION
from app.services.uploads import save_image
from app.utils.textnorm import normalize_vi
from app.utils.timefmt import VN

IMAGES = Path(__file__).resolve().parent.parent / "seed" / "ha-an-huy"
DEMO = "Sự kiện mô phỏng phục vụ đồ án môn học, không phải chương trình thật và không do nghệ sĩ hay đơn vị quản lý công bố."
HOST = "TicketNow Live"
HOST_BIO = "Đơn vị tổ chức mô phỏng của đồ án TicketNow, chuyên dựng các đêm diễn quy mô sân vận động để thử hệ thống bán vé."


def _choice(qid: str, label: str, *options: str, multi: bool = False, required: bool = True, help: str | None = None) -> dict:
    return {"id": qid, "kind": "multi" if multi else "choice", "label": label, "help": help, "required": required,
            "options": list(options)}


def _text(qid: str, label: str, *, required: bool = False, help: str | None = None) -> dict:
    return {"id": qid, "kind": "text", "label": label, "help": help, "required": required, "options": None}


def _consent(qid: str, label: str, *, help: str | None = None) -> dict:
    return {"id": qid, "kind": "consent", "label": label, "help": help, "required": True, "options": None}


TERMS = DEFAULT_QUESTION
SOURCE = _choice("nguon", "Bạn biết tới chương trình qua đâu?", "Mạng xã hội", "Bạn bè giới thiệu", "Trang chủ TicketNow",
                 "Báo chí", "Khác", required=False)
CONTACT = _text("lien-he-gap", "Số điện thoại người thân khi cần liên hệ gấp", required=True,
                help="Chỉ dùng trong đêm diễn, ví dụ khi bạn cần hỗ trợ y tế.")
PHOTO = _consent("ghi-hinh", "Tôi đồng ý việc ban tổ chức quay phim, chụp ảnh khu vực khán giả",
                 help="Hình ảnh có thể xuất hiện trong phim hậu trường của chương trình.")
SUPPORT = _choice("ho-tro", "Bạn có cần hỗ trợ gì khi tới sân?", "Lối đi cho xe lăn", "Ghế gần lối ra", "Người dẫn đường",
                  "Phiên dịch ngôn ngữ ký hiệu", multi=True, required=False, help="Bỏ qua nếu bạn không cần.")


@dataclass(frozen=True)
class Show:
    title: str
    slug: str
    city: str
    address: str
    build: Callable[[], dict]      # hàm vẽ sơ đồ trong seed_stadiums
    prices: tuple[int, ...]        # giá theo thứ tự nhóm của sơ đồ
    sold: tuple[int, ...]          # phần trăm đã bán theo thứ tự nhóm (100 = hết)
    days: tuple[int, ...]          # mỗi suất diễn sau bao nhiêu ngày
    start: time
    end: str
    opened: int                    # mở bán sau bao nhiêu ngày (âm = đã mở)
    description: tuple[str, ...]
    notes: tuple[str, ...]
    terms: tuple[str, ...]
    questions: tuple[dict, ...]
    section: str = "featured-new"


SHOWS = (
    Show("Hà An Huy Live Concert: Giao Hưởng Đỏ", "ha-an-huy-giao-huong-do", "Hà Nội",
         "Khu thể thao Ánh Dương, Hà Nội", stadiums.giao_huong, (3_500_000, 2_200_000, 1_500_000, 1_100_000, 650_000),
         (35, 30, 20, 15, 10), (52, 53), time(19, 30), "22:30", -1,
         ("Một đêm nhạc nơi giọng hát Hà An Huy đi cùng dàn nhạc giao hưởng 60 nhạc công, dàn hợp xướng và một cây đại dương cầm đặt giữa sân khấu.",
          "Chương trình chia làm ba chương. Chương Một mở đầu bằng những bản ballad chỉ có piano và giọng hát. Chương Hai đưa cả dàn nhạc vào cuộc với các bản phối mới. Chương Ba là phần dành cho khán giả, cả sân cùng hát dưới ánh đèn đỏ.",
          "Bốn khu VIP sát dàn nhạc cho bạn chọn đúng từng số ghế trên sơ đồ. Mặt sân và hai tầng khán đài bán theo khu, trong khu ngồi theo thứ tự vào cửa.",
          "Lịch trình: 17:00 mở cổng, 18:45 ổn định chỗ ngồi, 19:30 khai màn, 20:50 nghỉ giữa giờ 15 phút, 22:30 kết thúc."),
         ("Trang phục gợi ý: tông đỏ, đen hoặc trắng.",
          "Vào sân trước 19:15. Sau giờ khai màn, khán giả tới muộn chờ tới hết bài đang diễn mới được vào chỗ.",
          "Không dùng đèn flash trong Chương Một để giữ không gian cho dàn nhạc.",
          "Túi mang vào sân tối đa 30 × 20 × 15 cm. Có quầy gửi đồ tại Cổng A và Cổng B.",
          "Trẻ em dưới 6 tuổi không vào khu VIP và mặt sân."),
         ("Vé điện tử: mỗi mã QR vào cửa một lần cho một người. Ra khỏi sân sau khi quét mã thì không vào lại được.",
          "Đổi trả: vé đã thanh toán không đổi, không trả, trừ khi chương trình bị huỷ hoặc dời ngày.",
          "Dời ngày vì thời tiết: vé giữ nguyên giá trị cho ngày diễn mới. Không tham gia được ngày mới thì được hoàn 100% giá vé.",
          "Vật cấm mang vào: chất cháy nổ, đồ uống có cồn, chai thuỷ tinh, gậy chụp ảnh dài hơn 50 cm, máy quay chuyên nghiệp."),
         (TERMS,
          _choice("bai-hat", "Bạn mong chờ phần nào nhất?", "Chương Một: piano và giọng hát", "Chương Hai: cùng dàn nhạc giao hưởng",
                  "Chương Ba: cả sân cùng hát", "Phần giao lưu khán giả"),
          _choice("di-chuyen", "Bạn tới sân bằng gì?", "Xe máy", "Ô tô riêng", "Xe buýt", "Taxi hoặc xe công nghệ",
                  help="Để ban tổ chức chuẩn bị đủ chỗ gửi xe."),
          _choice("qua-luu-niem", "Bạn quan tâm món lưu niệm nào?", "Áo thun đêm diễn", "Đĩa nhạc", "Sổ tay ảnh", "Que phát sáng",
                  multi=True, required=False),
          _text("ten-ve", "Tên muốn in trên vé lưu niệm", help="Dành cho khu Hàng ghế đầu. Bỏ trống thì in tên người đặt vé."),
          SUPPORT, CONTACT, PHOTO, SOURCE)),
    Show("Hà An Huy: Đôi Cánh Stadium Show", "ha-an-huy-doi-canh", "TP.HCM",
         "Khu thể thao Bốn Mùa, TP. Hồ Chí Minh", stadiums.san_khau_tron, (2_800_000, 1_900_000, 1_400_000, 1_100_000, 550_000),
         (100, 82, 70, 55, 45), (38,), time(19, 0), "22:00", -18,
         ("Sân khấu tròn đặt giữa sân, khán giả ngồi kín 360 độ. Ở vị trí nào bạn cũng nhìn thẳng vào sân khấu, không có hàng ghế phía sau.",
          "Đêm diễn kể câu chuyện về đôi cánh qua ba màu trang phục: cánh trắng của khởi đầu, cánh đỏ của thử thách và cánh xanh của khu rừng. Bốn đường băng đưa nghệ sĩ tới sát bốn phía khán đài.",
          "Mỗi khán giả khu Cánh Lửa và Cánh Gió nhận một vòng tay phát sáng, đổi màu theo nhạc cùng toàn sân.",
          "Lịch trình: 16:30 mở cổng khu Cánh Lửa, 17:30 mở cổng các khu còn lại, 19:00 bắt đầu, 22:00 kết thúc."),
         ("Sân khấu xoay và có hiệu ứng khói, ánh sáng nhấp nháy. Người nhạy cảm với ánh sáng mạnh nên chọn Tầng 2.",
          "Vòng tay phát sáng nhận tại bàn check-in, mỗi vé một chiếc.",
          "Khu Cánh Lửa dành cho khán giả từ 14 tuổi, khu Cánh Gió từ 12 tuổi.",
          "Đi đúng cổng in trên vé: Cổng Bắc cho khu 111–115 và 211–220, Cổng Nam cho các khu còn lại.",
          "Sân có mái che một phần, nên mang áo mưa mỏng thay cho ô."),
         ("Vé điện tử: mỗi mã QR vào cửa một lần cho một người. Không chia sẻ ảnh chụp mã QR lên mạng.",
          "Độ tuổi: nhân viên có thể kiểm tra giấy tờ tại cổng của khu có giới hạn tuổi. Không đủ tuổi thì được đổi sang Tầng 2, không hoàn phần chênh lệch.",
          "Đổi trả: vé đã thanh toán không đổi, không trả, trừ khi chương trình bị huỷ hoặc dời ngày.",
          "Bán lại: chỉ bán lại qua mục Vé của tôi trên TicketNow. Vé mua ngoài hệ thống có thể bị từ chối."),
         (TERMS,
          _choice("mau-vong", "Bạn muốn vòng tay phát sáng cỡ nào?", "Cỡ nhỏ", "Cỡ vừa", "Cỡ lớn", help="Dành cho khu Cánh Lửa và Cánh Gió."),
          _choice("lan-thu", "Đây là lần thứ mấy bạn xem Hà An Huy diễn trực tiếp?", "Lần đầu", "Lần thứ hai", "Từ ba lần trở lên"),
          _choice("mau-canh", "Màu cánh bạn thích nhất?", "Cánh trắng", "Cánh đỏ", "Cánh xanh", required=False),
          _choice("gio-toi", "Bạn dự định tới sân lúc nào?", "Trước 17:00", "17:00 – 18:00", "Sau 18:00", help="Giúp chia lượt vào cổng cho đỡ đông."),
          _text("loi-nhan", "Lời nhắn hiện trên màn hình lớn trước giờ diễn", help="Tối đa một câu ngắn. Ban tổ chức chọn ngẫu nhiên."),
          _consent("anh-sang", "Tôi đã biết chương trình có ánh sáng nhấp nháy và hiệu ứng khói"),
          SUPPORT, CONTACT, SOURCE)),
    Show("Hà An Huy Concert: Đường Chân Trời", "ha-an-huy-duong-chan-troi", "Đà Nẵng",
         "Khu thể thao Chân Mây, Đà Nẵng", stadiums.mong_ngua, (2_500_000, 1_700_000, 1_300_000, 950_000, 500_000),
         (100, 97, 95, 94, 91), (24,), time(18, 30), "22:00", -30,
         ("Đêm diễn ngoài trời bắt đầu đúng lúc mặt trời lặn. Nửa đầu hát trong ánh hoàng hôn, nửa sau dưới trời đêm.",
          "Đường chạy chữ T dài 40 mét đưa Hà An Huy ra giữa mặt sân. Ban nhạc sống chơi trọn đêm, các bài quen thuộc được phối lại theo tinh thần rock.",
          "Vé còn rất ít: khu Chân Trời sát sân khấu đã hết, các khu khác chỉ còn những chỗ cuối cùng.",
          "Lịch trình: 15:30 mở cổng và khu ẩm thực, 17:30 ban nhạc mở màn, 18:30 chương trình chính, 22:00 kết thúc."),
         ("Chương trình diễn ra ngoài trời kể cả khi mưa nhỏ. Khu Chân Trời được tặng áo mưa.",
          "Nên mang kính râm và nước, trời còn nắng tới khoảng 18:00.",
          "Bình nước nhựa dưới 500 ml được mang vào, có điểm tiếp nước miễn phí ở hai cổng.",
          "Khán giả khu T1–T8 đi Cổng 1, khu P1–P8 đi Cổng 2.",
          "Có xe đưa đón miễn phí từ trung tâm thành phố, đăng ký ở phần câu hỏi khi đặt vé."),
         ("Vé điện tử: mỗi mã QR vào cửa một lần cho một người.",
          "Thời tiết: khi có cảnh báo bão hoặc sét, chương trình tạm dừng hoặc dời ngày. Vé giữ nguyên giá trị, không tham gia được ngày mới thì được hoàn 100%.",
          "Đổi trả: vé đã thanh toán không đổi, không trả trong các trường hợp khác.",
          "An toàn: không leo trèo lan can, không đứng lên ghế, không ném đồ vật lên sân khấu."),
         (TERMS,
          _choice("xe-dua-don", "Bạn có đi xe đưa đón miễn phí không?", "Có, đi và về", "Chỉ đi", "Chỉ về", "Không"),
          _choice("do-an", "Bạn muốn thấy gì ở khu ẩm thực?", "Món Đà Nẵng", "Đồ ăn nhanh", "Món chay", "Trà và cà phê", multi=True, required=False),
          _choice("co-ao", "Cỡ áo mưa của bạn?", "S", "M", "L", "XL", required=False, help="Dành cho khu Chân Trời."),
          _text("tu-dau-toi", "Bạn tới từ tỉnh, thành phố nào?", required=True),
          _text("di-ung", "Bạn có dị ứng hoặc bệnh nền cần lưu ý không?", help="Đội y tế tại sân sẽ biết trước để hỗ trợ."),
          _consent("ngoai-troi", "Tôi hiểu chương trình diễn ra ngoài trời kể cả khi mưa nhỏ"),
          CONTACT, PHOTO, SOURCE)),
    Show("Đại nhạc hội Đêm Ngân Hà cùng Hà An Huy", "dai-nhac-hoi-dem-ngan-ha", "TP.HCM",
         "Khu đô thị Ngân Hà, TP. Hồ Chí Minh", stadiums.quat, (1_800_000, 1_300_000, 900_000, 650_000, 390_000),
         (0, 0, 0, 0, 0), (75, 76), time(16, 0), "23:00", 10,
         ("Hai ngày nhạc hội ngoài trời với hai sân khấu đặt cạnh nhau, tiết mục nối tiếp không có thời gian chết. Hà An Huy là nghệ sĩ chính của cả hai đêm.",
          "Ngày Một là đêm của ánh sáng tím và những bản nhạc nhảy. Ngày Hai khép lại bằng màn mưa giấy và phần hát cùng toàn bộ khán giả.",
          "Chỗ ngồi xoè hình quạt thành năm vòng, vòng ngoài cao hơn vòng trong nên ai cũng nhìn rõ. Quanh sân có phố ẩm thực, khu trò chơi và góc chụp ảnh.",
          "Lịch trình mỗi ngày: 14:00 mở cổng, 16:00 sân khấu Mặt Trời, 18:30 sân khấu Mặt Trăng, 21:00 Hà An Huy, 22:45 pháo sáng, 23:00 kết thúc.",
          "Danh sách nghệ sĩ khách mời sẽ cập nhật tại trang này trước ngày mở bán."),
         ("Vé bán riêng cho từng ngày. Hãy kiểm tra đúng ngày trước khi thanh toán.",
          "Khu Sao Băng dành cho khán giả từ 16 tuổi, khu Sao Mai từ 14 tuổi.",
          "Được ra vào trong ngày bằng vòng tay nhận ở cổng. Vòng tay rách hoặc tháo ra không còn giá trị.",
          "Khu ẩm thực nhận tiền mặt và chuyển khoản.",
          "Giữ vệ sinh chung: có điểm đổi vỏ chai lấy quà ở lối vào chính."),
         ("Vé điện tử: đổi mã QR lấy vòng tay tại cổng, mỗi mã đổi một lần.",
          "Nghệ sĩ khách mời có thể thay đổi. Việc thay đổi khách mời không phải lý do hoàn vé.",
          "Đổi trả: vé đã thanh toán không đổi, không trả, trừ khi cả ngày diễn bị huỷ hoặc dời.",
          "Trẻ em dưới 1 mét được vào miễn phí khi ngồi cùng người lớn ở vòng D và E."),
         (TERMS,
          _choice("san-khau", "Bạn định dành nhiều thời gian ở đâu nhất?", "Sân khấu Mặt Trời", "Sân khấu Mặt Trăng", "Phố ẩm thực", "Khu trò chơi"),
          _choice("the-loai", "Thể loại bạn muốn nghe thêm?", "Ballad", "Pop", "R&B", "Rock", "Nhạc điện tử", "Dân gian đương đại", multi=True),
          _choice("nhom", "Bạn đi cùng ai?", "Một mình", "Bạn bè", "Gia đình có trẻ em", "Người yêu"),
          _choice("luu-tru", "Bạn có cần gợi ý chỗ ở gần sân không?", "Có", "Không", required=False),
          _choice("mon-chay", "Bạn có nhu cầu ăn uống đặc biệt không?", "Ăn chay", "Không gluten", "Không có", required=False),
          _text("khach-moi", "Nghệ sĩ khách mời bạn mong muốn"),
          _consent("do-tuoi", "Tôi xác nhận mọi người dùng vé đều đủ tuổi của khu đã chọn"),
          CONTACT, PHOTO, SOURCE), section="featured-upcoming"),
    Show("Hà An Huy Fan Meeting: Gặp Nhau Dưới Trời Xanh", "ha-an-huy-gap-nhau-duoi-troi-xanh", "Hà Nội",
         "Khu thể thao Trời Xanh, Hà Nội", stadiums.gap_go, (2_000_000, 1_300_000, 800_000, 450_000),
         (60, 45, 30, 20), (31,), time(15, 0), "18:30", -4,
         ("Một buổi chiều để trò chuyện nhiều hơn là biểu diễn. Hà An Huy hát, kể chuyện hậu trường và trả lời câu hỏi khán giả gửi từ trước.",
          "Cầu sân khấu nối tới sân khấu tròn nằm giữa khán giả. Các trò chơi, phần rút thăm và màn hát theo yêu cầu đều diễn ra ở đây.",
          "Câu hỏi bạn viết khi đặt vé sẽ được bỏ vào thùng thư trên sân khấu. Khu Trời Xanh có thêm lượt rút thăm lên chụp ảnh nhóm.",
          "Lịch trình: 13:00 mở cổng và đổi quà, 15:00 mở màn, 15:40 thùng thư câu hỏi, 16:30 trò chơi, 17:30 hát theo yêu cầu, 18:30 chụp ảnh cùng toàn sân."),
         ("Mang theo bất cứ thứ gì màu xanh da trời để cả sân cùng một màu.",
          "Quà tặng theo vé nhận tại bàn riêng ở Cổng vào, từ 13:00 tới 14:45.",
          "Không gửi quà trực tiếp cho nghệ sĩ. Thư tay bỏ vào thùng thư ở lối vào.",
          "Rút thăm chụp ảnh thực hiện công khai trên sân khấu lúc 16:30.",
          "Trẻ em dưới 12 tuổi ngồi khán đài cùng người lớn."),
         ("Vé điện tử: mỗi mã QR vào cửa một lần cho một người, mỗi tài khoản mua tối đa 2 vé khu Trời Xanh.",
          "Rút thăm: người trúng có mặt trong 3 phút, quá giờ thì rút lại. Quyền chụp ảnh không chuyển nhượng.",
          "Đổi trả: vé đã thanh toán không đổi, không trả, trừ khi chương trình bị huỷ hoặc dời ngày.",
          "Ứng xử: không chen lấn, không chạm vào nghệ sĩ, không quay phát trực tiếp toàn bộ chương trình."),
         (TERMS,
          _text("cau-hoi", "Câu hỏi bạn muốn gửi Hà An Huy", required=True, help="Viết ngắn gọn, lịch sự. Câu hỏi được chọn sẽ đọc trên sân khấu."),
          _text("biet-danh", "Tên bạn muốn được gọi trên sân khấu", required=True),
          _choice("hat-gi", "Phần hát theo yêu cầu nên là gì?", "Bản ballad mộc với guitar", "Bài nhảy sôi động", "Hát song ca cùng khán giả", "Một bài chưa từng hát trực tiếp"),
          _choice("tro-choi", "Bạn muốn tham gia trò chơi nào?", "Đoán giai điệu", "Vẽ chân dung nhanh", "Đố vui về Hà An Huy", "Chỉ xem thôi", multi=True, required=False),
          _choice("the-anh", "Bạn chọn bộ thẻ ảnh nào?", "Trời xanh", "Mây trắng", "Nắng sớm", help="Tuỳ khu vé, số lượng mỗi bộ có hạn."),
          _choice("rut-tham", "Bạn có muốn tham gia rút thăm chụp ảnh không?", "Có", "Không", help="Chỉ áp dụng cho khu Trời Xanh."),
          SUPPORT, CONTACT, PHOTO, SOURCE)),
)


def _save_map(db: Session, s: Show) -> tuple[str, str]:
    """Lưu sơ đồ thành mẫu của sàn (mã cố định theo slug) → (mã sơ đồ, kiểu)"""
    spec = map_builder.validate_spec(s.build())
    built = map_builder.build(spec)
    mid = f"san-{s.slug}"
    _upsert(db, VenueMap, [dict(id=mid, kind=built["kind"], name=built["name"], view_box=built["view_box"],
                                decor=built["decor"], spec=spec)], ["id"])
    _upsert(db, MapGroup, [dict(map_id=mid, **g) for g in built["groups"]], ["map_id", "id"])
    _upsert(db, MapZone, [dict(map_id=mid, **z) for z in built["zones"]], ["map_id", "id"])
    if built["seats"]:
        _upsert(db, MapSeat, [dict(map_id=mid, **x) for x in built["seats"]], ["map_id", "id"])
    # Khu / ghế / nhóm không còn trong bản vẽ mới
    for model, rows in ((MapSeat, built["seats"]), (MapZone, built["zones"]), (MapGroup, built["groups"])):
        db.execute(delete(model).where(model.map_id == mid, model.id.not_in([x["id"] for x in rows] or [""])))
    return mid, built["kind"]


def _catalog_row(s: Show, now: datetime, map_id: str, kind: str, tiers: list[dict]) -> dict:
    """Show → đúng dạng một sự kiện trong seed/catalog.json"""
    today = now.astimezone(VN).date()
    venue = s.build()["name"]
    shows = [dict(id=f"suat-{i}", startsAt=datetime.combine(today + timedelta(days=d), s.start, tzinfo=VN).isoformat(), endTime=s.end)
             for i, d in enumerate(s.days, 1)]
    return dict(
        slug=s.slug, title=s.title, searchText=normalize_vi(f"{s.title} Hà An Huy {s.city} {venue}"), categoryId="nhac-song",
        city=s.city, venue=venue, address=s.address, layout=kind, mapId=map_id, hostName=HOST, hostBio=HOST_BIO,
        description=[DEMO, *s.description], notes=[DEMO, *s.notes],
        saleStart=(now + timedelta(days=s.opened)).isoformat(), shows=shows,
        tiers=[dict(id=t["id"], name=t["name"], price=t["price"], capacity=t["capacity"], maxPerOrder=t["max_per_order"],
                    perks=t["perks"], groupId=t["group_id"], sortOrder=t["sort_order"]) for t in tiers],
        presold=[], presoldSeats=[],
    )


def _presold(db: Session, ev: Event, share: dict[str, int], seated: set[str]) -> None:
    """Bán sẵn theo phần trăm của từng nhóm, lệch nhẹ giữa các khu cho tự nhiên; không đụng vé khách đã mua"""
    db.execute(delete(TierStock).where(TierStock.event_id == ev.id, TierStock.tier_id.in_(seated)))  # hạng ghế tính theo seat_holds
    group = dict(db.execute(select(TicketTier.id, TicketTier.group_id).where(TicketTier.event_id == ev.id)).all())
    rows = db.scalars(select(TierStock).where(TierStock.event_id == ev.id).order_by(TierStock.show_id, TierStock.tier_id)
                      .with_for_update().execution_options(populate_existing=True))  # _load_event ghi thẳng bằng SQL
    for i, st in enumerate(rows):
        pct = share[group[st.tier_id]]
        if 0 < pct < 90:
            pct = min(100, max(1, pct + (i * 7) % 19 - 9))
        st.presold = max(0, min(st.capacity * pct // 100, st.capacity - st.sold))
    if not seated:
        return
    show_ids = {k for (k,) in db.execute(select(TierStock.show_id).where(TierStock.event_id == ev.id).distinct())}
    seats = db.execute(select(MapSeat.id, MapSeat.group_id).where(MapSeat.map_id == ev.map_id).order_by(MapSeat.sort_order)).all()
    # 37 và 100 nguyên tố cùng nhau: ghế đã bán rải đều, tỉ lệ đúng bằng phần trăm của nhóm
    holds = [dict(event_id=ev.id, show_id=sid, seat_id=seat) for sid in sorted(show_ids)
             for i, (seat, g) in enumerate(seats) if (i * 37) % 100 < share[g]]
    if holds:
        db.execute(pg_insert(SeatHold).values(holds).on_conflict_do_nothing())


def _pictures(ev: Event, folder: Path) -> None:
    """Chỉ điền ảnh còn trống, và đổi poster mẫu bản cũ (replaced.json) → chạy lại không sinh thêm tệp"""
    old = json.loads((folder.parent / "replaced.json").read_text(encoding="utf-8")).get(ev.slug, [])
    if not ev.poster_url or is_old_sample(ev.poster_url, old):
        ev.poster_url = save_image((folder / "poster.jpg").read_bytes())
    if not ev.banner_url:
        ev.banner_url = save_image((folder / "banner.jpg").read_bytes())
    if not ev.intro_images:
        ev.intro_images = [save_image(p.read_bytes()) for p in sorted(folder.glob("[0-9]*.jpg"))]


def refresh_pictures(db: Session) -> None:
    """Chỉ đổi ảnh của các sự kiện đang có, giữ nguyên ngày diễn (load_shows tính lại ngày theo lúc chạy)"""
    for ev in db.scalars(select(Event).where(Event.slug.in_([s.slug for s in SHOWS]))):
        _pictures(ev, IMAGES / ev.slug)
    db.flush()


def _place(db: Session, section: str, ids: list[int]) -> None:
    old = db.execute(select(HomeSlot.event_id, HomeSlot.meta).where(HomeSlot.section == section, HomeSlot.event_id.not_in(ids))
                     .order_by(HomeSlot.position)).all()
    db.execute(delete(HomeSlot).where(HomeSlot.section == section))
    db.execute(insert(HomeSlot).values([dict(section=section, position=i, event_id=e, meta=m)
                                        for i, (e, m) in enumerate([*((e, {}) for e in ids), *old], 1)]))


# Bốn sự kiện ở banner đầu trang chủ dùng ảnh bìa có Hà An Huy và nghệ sĩ thật (seed/images)
COVERS = ("concert-dem-4-hen-giua-tinh-ha", "fanmeeting-ve-nha", "le-hoi-am-nhac-thanh-pho", "concert-anh-em-vuot-nui")


def mark_covers(db: Session) -> list[str]:
    """Đặt câu DEMO lên đầu giới thiệu / lưu ý / điều khoản của COVERS; chạy lại không lặp câu"""
    done = []
    for ev in db.scalars(select(Event).where(Event.slug.in_(COVERS)).order_by(Event.id)):
        ev.description = [DEMO, *(p for p in ev.description or [] if p != DEMO)]
        ev.notes = [DEMO, *(p for p in ev.notes or [] if p != DEMO)]
        if not (ev.terms_and_conditions or "").startswith(DEMO):
            ev.terms_and_conditions = "\n\n".join(filter(None, [DEMO, ev.terms_and_conditions]))
        done.append(ev.slug)
    return done


def load_shows(db: Session, *, now: datetime | None = None, images: bool = False) -> dict[str, int]:
    """Nạp trong transaction hiện tại (người gọi commit) → {slug: tổng số chỗ mỗi suất}"""
    now = now or datetime.now(VN)
    done: dict[str, int] = {}
    placed: dict[str, list[int]] = {}
    for s in SHOWS:
        map_id, kind = _save_map(db, s)
        groups = db.scalars(select(MapGroup.id).where(MapGroup.map_id == map_id).order_by(MapGroup.sort_order)).all()
        tiers = tiers_for_map(db, kind, map_id, dict(zip(groups, s.prices, strict=True)))
        _load_event(db, _catalog_row(s, now, map_id, kind, tiers), SeedReport())
        ev = db.scalar(select(Event).where(Event.slug == s.slug).execution_options(populate_existing=True))
        ev.terms_and_conditions = "\n\n".join([DEMO, *s.terms])
        ev.ticket_sale_end_at = datetime.combine(now.astimezone(VN).date() + timedelta(days=s.days[-1]), s.start, tzinfo=VN) - timedelta(hours=2)
        seated = {t["id"] for t in tiers if t["seated"]}
        for t in db.scalars(select(TicketTier).where(TicketTier.event_id == ev.id)):
            t.seated = t.id in seated
        db.flush()
        _presold(db, ev, dict(zip(groups, s.sold, strict=True)), seated)
        _upsert(db, EventQuestion, [{"help": None, "options": None, **q, "event_id": ev.id, "sort_order": i}
                                    for i, q in enumerate(s.questions)], ["event_id", "id"])
        if images:
            _pictures(ev, IMAGES / s.slug)
        placed.setdefault(s.section, []).append(ev.id)
        done[s.slug] = sum(t["capacity"] for t in tiers)
    for section, ids in placed.items():
        _place(db, section, ids)
    db.flush()
    db.expire_all()
    return done


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Nạp 5 sự kiện mẫu có Hà An Huy")
    ap.add_argument("--apply", action="store_true", help="ghi vào CSDL (mặc định chỉ xem trước)")
    ap.add_argument("--pictures", action="store_true", help="chỉ đổi ảnh mẫu bản cũ, ghi ngay")
    args = ap.parse_args()
    engine = make_engine(settings.database_url)
    engine.echo = False
    if args.pictures:
        with Session(engine) as db:
            refresh_pictures(db)
            db.commit()
        print("Đã cập nhật ảnh")
        return
    with Session(engine) as db:
        done = load_shows(db, images=args.apply)
        marked = mark_covers(db)
        db.commit() if args.apply else db.rollback()
    for slug, seats in done.items():
        print(f"{seats:>7,} chỗ  {slug}".replace(",", "."))
    print(f"Câu mô phỏng ở {len(marked)} sự kiện banner")
    print(f"{'Đã nạp' if args.apply else 'XEM TRƯỚC, chưa ghi (thêm --apply để ghi)'}: {len(done)} sự kiện")


if __name__ == "__main__":
    main()
