-- Q9 · Số dư tiền bán lại của người bán (escrow): CTE gom sổ resale_earnings theo người bán, phân loại giữ / rút được
--      bằng SUM(...) FILTER, ghép với yêu cầu rút đang chờ / đã chuyển.
-- Mục đích : held = tiền chờ giải ngân (đơn mua lại còn 'paid', sự kiện đã duyệt, CHƯA diễn xong); settled = tiền của sự kiện
--            ĐÃ DIỄN (ngày VN của suất cuối < hôm nay — cùng luật với Q8 withdrawal_balance); pending / paid = yêu cầu rút
--            đang chờ / đã chuyển. available = settled − pending − paid (tính ở ứng dụng). Đơn mua lại bị hoàn hoặc sự kiện
--            bị huỷ thì dòng sổ không được tính (người mua cuối được hoàn, người bán không nhận).
-- Đầu vào  : :users (mảng mã người bán, NULL = mọi người bán), :now.
-- Dùng ở   : resale_payouts.balances → GET /api/resale/mine, /api/resale/earnings, POST /api/resale/withdrawals, /api/admin/resale-withdrawals.
-- Người phụ trách: Nguyễn Quang Tùng
WITH counted AS (
    SELECT re.seller_id, re.net,
           (timezone('Asia/Ho_Chi_Minh', (SELECT max(s.starts_at) FROM shows s WHERE s.event_id = re.event_id))::date
            < timezone('Asia/Ho_Chi_Minh', CAST(:now AS timestamptz))::date) AS ended
    FROM resale_earnings re
    JOIN orders o ON o.id = re.order_id
    JOIN events e ON e.id = re.event_id
    WHERE o.status = 'paid' AND e.status = 'approved'
      AND (CAST(:users AS integer[]) IS NULL OR re.seller_id = ANY(CAST(:users AS integer[])))
),
earned AS (
    SELECT seller_id,
           coalesce(sum(net) FILTER (WHERE ended), 0) AS settled,
           coalesce(sum(net) FILTER (WHERE NOT ended), 0) AS held
    FROM counted
    GROUP BY seller_id
),
taken AS (
    SELECT user_id AS seller_id,
           coalesce(sum(amount) FILTER (WHERE status = 'pending'), 0) AS pending,
           coalesce(sum(amount) FILTER (WHERE status = 'paid'), 0) AS paid
    FROM resale_withdrawals
    WHERE CAST(:users AS integer[]) IS NULL OR user_id = ANY(CAST(:users AS integer[]))
    GROUP BY user_id
)
SELECT coalesce(e.seller_id, t.seller_id) AS seller_id,
       coalesce(e.settled, 0) AS settled, coalesce(e.held, 0) AS held,
       coalesce(t.pending, 0) AS pending, coalesce(t.paid, 0) AS paid
FROM earned e
FULL JOIN taken t ON t.seller_id = e.seller_id
