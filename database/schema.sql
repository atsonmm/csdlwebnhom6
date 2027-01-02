--
-- PostgreSQL database dump
--

\restrict Ra15VUQhrcqDzc4qgB4DybrAlmjBvRoYrtyLP0zzLIx0uqTC0dv8qk2zLc0XRrp

-- Dumped from database version 18.7
-- Dumped by pg_dump version 18.7

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: pg_trgm; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;


--
-- Name: EXTENSION pg_trgm; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION pg_trgm IS 'text similarity measurement and index searching based on trigrams';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: admin_audit_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.admin_audit_log (
    id integer NOT NULL,
    admin_id integer,
    action character varying(30) NOT NULL,
    target_type character varying(20) NOT NULL,
    target_id character varying(40) NOT NULL,
    summary text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_admin_audit_action CHECK (((action)::text = ANY ((ARRAY['event_approve'::character varying, 'event_reject'::character varying, 'event_cancel'::character varying, 'withdraw_paid'::character varying, 'withdraw_reject'::character varying, 'resale_withdraw_paid'::character varying, 'resale_withdraw_reject'::character varying, 'user_lock'::character varying, 'user_unlock'::character varying, 'listing_remove'::character varying, 'money_refund'::character varying, 'money_ignore'::character varying, 'organizer_approve'::character varying, 'organizer_reject'::character varying, 'report_resolve'::character varying, 'totp_enable'::character varying, 'totp_disable'::character varying, 'order_refund'::character varying, 'order_refund_reject'::character varying])::text[])))
);


--
-- Name: TABLE admin_audit_log; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.admin_audit_log IS 'Nhật ký thao tác của Admin: duyệt / huỷ sự kiện, chuyển tiền, khoá tài khoản, gỡ tin bán lại — ghi cùng transaction với thao tác';


--
-- Name: admin_audit_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.admin_audit_log_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: admin_audit_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.admin_audit_log_id_seq OWNED BY public.admin_audit_log.id;


--
-- Name: alembic_version; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.alembic_version (
    version_num character varying(32) NOT NULL
);


--
-- Name: bank_transactions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.bank_transactions (
    id integer NOT NULL,
    provider_id bigint NOT NULL,
    order_id character varying(20),
    amount bigint NOT NULL,
    content character varying(500) NOT NULL,
    reference character varying(100),
    status character varying(10) NOT NULL,
    received_at timestamp with time zone DEFAULT now() NOT NULL,
    resolution character varying(10),
    resolved_at timestamp with time zone,
    resolved_by integer,
    resolution_note character varying(300),
    CONSTRAINT ck_bank_transactions_amount CHECK ((amount > 0)),
    CONSTRAINT ck_bank_transactions_resolution CHECK (((((resolution)::text = ANY ((ARRAY['refunded'::character varying, 'ignored'::character varying])::text[])) AND ((status)::text <> 'matched'::text) AND (resolved_at IS NOT NULL)) OR ((resolution IS NULL) AND (resolved_at IS NULL)))),
    CONSTRAINT ck_bank_transactions_status CHECK (((status)::text = ANY ((ARRAY['matched'::character varying, 'short'::character varying, 'late'::character varying, 'duplicate'::character varying, 'unknown'::character varying])::text[])))
);


--
-- Name: TABLE bank_transactions; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.bank_transactions IS 'Tiền chuyển khoản SePay báo về: khớp đơn nào, hay cần đối soát (thiếu tiền, trễ hạn, trùng, không rõ)';


--
-- Name: bank_transactions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.bank_transactions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: bank_transactions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.bank_transactions_id_seq OWNED BY public.bank_transactions.id;


--
-- Name: categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.categories (
    id character varying(40) NOT NULL,
    label text NOT NULL,
    dot text NOT NULL,
    sort_order integer NOT NULL
);


--
-- Name: TABLE categories; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.categories IS 'Thể loại sự kiện (Nhạc sống, Sân khấu…)';


--
-- Name: coupons; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.coupons (
    code character varying(30) NOT NULL,
    amount integer NOT NULL,
    min_order integer NOT NULL,
    active boolean DEFAULT true NOT NULL,
    CONSTRAINT ck_coupons_amount CHECK ((amount > 0)),
    CONSTRAINT ck_coupons_min_order CHECK ((min_order >= 0))
);


--
-- Name: TABLE coupons; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.coupons IS 'Mã giảm giá: số tiền giảm và giá trị đơn tối thiểu';


--
-- Name: event_questions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.event_questions (
    event_id integer NOT NULL,
    id character varying(30) NOT NULL,
    kind character varying(10) NOT NULL,
    label text NOT NULL,
    help text,
    required boolean DEFAULT true NOT NULL,
    options jsonb,
    sort_order integer DEFAULT 0 NOT NULL,
    CONSTRAINT ck_event_questions_kind CHECK (((kind)::text = ANY ((ARRAY['consent'::character varying, 'text'::character varying, 'choice'::character varying, 'multi'::character varying])::text[]))),
    CONSTRAINT ck_event_questions_options CHECK ((((kind)::text <> ALL ((ARRAY['choice'::character varying, 'multi'::character varying])::text[])) OR ((options IS NOT NULL) AND (jsonb_typeof(options) = 'array'::text))))
);


--
-- Name: TABLE event_questions; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.event_questions IS 'Câu hỏi khi đặt vé do ban tổ chức dựng cho từng sự kiện (đồng ý điều khoản, nhập chữ, chọn một)';


--
-- Name: event_queue; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.event_queue (
    id bigint NOT NULL,
    event_id integer NOT NULL,
    user_id integer NOT NULL,
    state character varying(7) NOT NULL,
    last_seen_at timestamp with time zone DEFAULT now() NOT NULL,
    ahead_at_join integer DEFAULT 0 NOT NULL,
    pick_until timestamp with time zone,
    expires_at timestamp with time zone,
    CONSTRAINT ck_event_queue_ahead CHECK ((ahead_at_join >= 0)),
    CONSTRAINT ck_event_queue_deadlines CHECK ((((state)::text = 'waiting'::text) OR ((pick_until IS NOT NULL) AND (expires_at IS NOT NULL)))),
    CONSTRAINT ck_event_queue_state CHECK (((state)::text = ANY ((ARRAY['waiting'::character varying, 'active'::character varying])::text[])))
);


--
-- Name: TABLE event_queue; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.event_queue IS 'Phòng chờ theo sự kiện: người đang mua (active) và người đang xếp hàng (waiting); id tăng dần là thứ tự';


--
-- Name: event_queue_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.event_queue ALTER COLUMN id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.event_queue_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: event_reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.event_reports (
    id integer NOT NULL,
    event_id integer NOT NULL,
    user_id integer NOT NULL,
    reason character varying(20) NOT NULL,
    detail text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    resolved_at timestamp with time zone,
    resolved_by integer,
    CONSTRAINT ck_event_reports_reason CHECK (((reason)::text = ANY ((ARRAY['scam'::character varying, 'wrong_info'::character varying, 'inappropriate'::character varying, 'copyright'::character varying, 'other'::character varying])::text[])))
);


--
-- Name: TABLE event_reports; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.event_reports IS 'Khách báo cáo sự kiện vi phạm (mỗi tài khoản một lần cho mỗi sự kiện); resolved_at NULL là Admin chưa xử lý';


--
-- Name: event_reports_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.event_reports_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: event_reports_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.event_reports_id_seq OWNED BY public.event_reports.id;


--
-- Name: events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.events (
    id integer NOT NULL,
    slug character varying(160) NOT NULL,
    title text NOT NULL,
    search_text text NOT NULL,
    category_id character varying(40) NOT NULL,
    city text NOT NULL,
    venue text NOT NULL,
    address text NOT NULL,
    layout character varying(10) NOT NULL,
    map_id character varying(60),
    organizer_id integer,
    host_name text,
    host_bio text,
    description text[] NOT NULL,
    notes text[] NOT NULL,
    status character varying(10) DEFAULT 'approved'::character varying NOT NULL,
    reject_reason text,
    sale_start timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    reviewed_at timestamp with time zone,
    active boolean DEFAULT true NOT NULL,
    cancel_reason text,
    cancelled_at timestamp with time zone,
    cancelled_by character varying(10),
    poster_url text,
    banner_url text,
    is_online boolean DEFAULT false NOT NULL,
    terms_and_conditions text,
    ticket_sale_end_at timestamp with time zone,
    province_code smallint,
    ward_code integer,
    street text,
    intro_images text[] DEFAULT '{}'::text[] NOT NULL,
    queue_limit integer DEFAULT 50 NOT NULL,
    contact_email character varying(254),
    CONSTRAINT ck_events_cancel_fields CHECK ((((status)::text = 'cancelled'::text) = ((cancelled_at IS NOT NULL) AND (cancelled_by IS NOT NULL) AND (cancel_reason IS NOT NULL)))),
    CONSTRAINT ck_events_cancelled_by CHECK (((cancelled_by)::text = ANY ((ARRAY['organizer'::character varying, 'admin'::character varying])::text[]))),
    CONSTRAINT ck_events_layout CHECK (((layout)::text = ANY ((ARRAY['list'::character varying, 'zones'::character varying, 'seats'::character varying, 'mixed'::character varying])::text[]))),
    CONSTRAINT ck_events_layout_map CHECK ((((layout)::text = 'list'::text) = (map_id IS NULL))),
    CONSTRAINT ck_events_queue_limit CHECK (((queue_limit >= 1) AND (queue_limit <= 1000))),
    CONSTRAINT ck_events_sale_window CHECK (((ticket_sale_end_at IS NULL) OR (sale_start IS NULL) OR (ticket_sale_end_at > sale_start))),
    CONSTRAINT ck_events_status CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying, 'cancelled'::character varying])::text[]))),
    CONSTRAINT ck_events_ward_needs_province CHECK (((ward_code IS NULL) OR (province_code IS NOT NULL)))
);


--
-- Name: TABLE events; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.events IS 'Sự kiện: của sàn (organizer_id NULL) hoặc do Ban tổ chức tạo (chờ duyệt → đã duyệt / bị trả lại)';


--
-- Name: events_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.events_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: events_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.events_id_seq OWNED BY public.events.id;


--
-- Name: home_slots; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.home_slots (
    section character varying(30) NOT NULL,
    "position" integer NOT NULL,
    event_id integer NOT NULL,
    meta jsonb NOT NULL,
    CONSTRAINT ck_home_slots_section CHECK (((section)::text = ANY ((ARRAY['hero'::character varying, 'featured-upcoming'::character varying, 'featured-new'::character varying, 'trending'::character varying, 'posters'::character varying, 'schedule-weekend'::character varying, 'schedule-month'::character varying, 'catalog'::character varying])::text[])))
);


--
-- Name: TABLE home_slots; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.home_slots IS 'Vị trí sự kiện trên các khu của trang chủ; meta chỉ chứa phần trang trí';


--
-- Name: map_groups; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.map_groups (
    map_id character varying(60) NOT NULL,
    id character varying(60) NOT NULL,
    label text NOT NULL,
    color text NOT NULL,
    ink boolean NOT NULL,
    max_per_order integer,
    perks text NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    min_age smallint,
    policy text DEFAULT ''::text NOT NULL,
    CONSTRAINT ck_map_groups_max CHECK (((max_per_order IS NULL) OR (max_per_order > 0))),
    CONSTRAINT ck_map_groups_min_age CHECK (((min_age IS NULL) OR ((min_age >= 0) AND (min_age <= 99))))
);


--
-- Name: TABLE map_groups; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.map_groups IS 'Nhóm khu / hạng ghế trong một sơ đồ (màu, quyền lợi, số vé tối đa mỗi đơn)';


--
-- Name: map_seats; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.map_seats (
    map_id character varying(60) NOT NULL,
    id character varying(30) NOT NULL,
    section character varying(20) NOT NULL,
    row_label character varying(10) NOT NULL,
    num integer NOT NULL,
    group_id character varying(60) NOT NULL,
    label text NOT NULL,
    x double precision NOT NULL,
    y double precision NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    seat_type character varying(12) DEFAULT 'standard'::character varying NOT NULL,
    CONSTRAINT ck_map_seats_type CHECK (((seat_type)::text = ANY ((ARRAY['standard'::character varying, 'accessible'::character varying])::text[])))
);


--
-- Name: TABLE map_seats; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.map_seats IS 'Ghế trên sơ đồ ghế (hàng, số, toạ độ)';


--
-- Name: map_zones; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.map_zones (
    map_id character varying(60) NOT NULL,
    id character varying(60) NOT NULL,
    label text NOT NULL,
    group_id character varying(60) NOT NULL,
    capacity integer NOT NULL,
    shape jsonb NOT NULL,
    text jsonb NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    kind character varying(8) DEFAULT 'standing'::character varying NOT NULL,
    CONSTRAINT ck_map_zones_capacity CHECK ((capacity > 0)),
    CONSTRAINT ck_map_zones_kind CHECK (((kind)::text = ANY ((ARRAY['standing'::character varying, 'seated'::character varying])::text[])))
);


--
-- Name: TABLE map_zones; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.map_zones IS 'Khu vực trên sơ đồ khu (sức chứa, hình vẽ)';


--
-- Name: money_codes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.money_codes (
    user_id integer NOT NULL,
    purpose character varying(20) NOT NULL,
    code_hash character varying(64) NOT NULL,
    payload_hash character varying(64) NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    CONSTRAINT ck_money_codes_purpose CHECK (((purpose)::text = ANY ((ARRAY['withdraw'::character varying, 'payout'::character varying, 'resale_withdraw'::character varying, 'verify_email'::character varying])::text[])))
);


--
-- Name: TABLE money_codes; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.money_codes IS 'Mã xác nhận gửi qua email cho thao tác tiền (rút tiền, đổi tài khoản nhận tiền); chỉ lưu bản băm, dùng xong thì xoá';


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    id integer NOT NULL,
    user_id integer NOT NULL,
    title text NOT NULL,
    body text NOT NULL,
    link text NOT NULL,
    dedup_key character varying(60),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    read_at timestamp with time zone
);


--
-- Name: TABLE notifications; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.notifications IS 'Thông báo trên web của từng tài khoản (chuông); read_at NULL là chưa đọc; quá 90 ngày tự xoá';


--
-- Name: notifications_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.notifications_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: notifications_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.notifications_id_seq OWNED BY public.notifications.id;


--
-- Name: order_answers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.order_answers (
    order_id character varying(20) NOT NULL,
    question_id character varying(30) NOT NULL,
    event_id integer NOT NULL,
    value text NOT NULL,
    label_snapshot text NOT NULL
);


--
-- Name: TABLE order_answers; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.order_answers IS 'Câu trả lời của người mua cho một đơn; label_snapshot chụp lại nhãn câu hỏi lúc trả lời';


--
-- Name: order_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.order_items (
    order_id character varying(20) NOT NULL,
    tier_id character varying(60) NOT NULL,
    event_id integer NOT NULL,
    price integer NOT NULL,
    qty integer NOT NULL,
    CONSTRAINT ck_order_items_price CHECK ((price >= 0)),
    CONSTRAINT ck_order_items_qty CHECK ((qty > 0))
);


--
-- Name: TABLE order_items; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.order_items IS 'Dòng đơn hàng: hạng vé × số lượng, price là giá tại thời điểm mua';


--
-- Name: orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.orders (
    id character varying(20) NOT NULL,
    user_id integer NOT NULL,
    event_id integer NOT NULL,
    show_id character varying(13) NOT NULL,
    subtotal integer NOT NULL,
    discount integer DEFAULT 0 NOT NULL,
    coupon_code character varying(30),
    total integer NOT NULL,
    method character varying(10),
    buyer_name text,
    buyer_email character varying(254),
    buyer_phone character varying(20),
    status character varying(10) DEFAULT 'paid'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    refunded_at timestamp with time zone,
    kind character varying(10) DEFAULT 'primary'::character varying NOT NULL,
    refund_amount integer,
    expires_at timestamp with time zone,
    CONSTRAINT ck_orders_buyer_known CHECK ((((status)::text = ANY ((ARRAY['pending'::character varying, 'expired'::character varying])::text[])) OR ((buyer_name IS NOT NULL) AND (buyer_email IS NOT NULL) AND (buyer_phone IS NOT NULL) AND (method IS NOT NULL)))),
    CONSTRAINT ck_orders_kind CHECK (((kind)::text = ANY ((ARRAY['primary'::character varying, 'resale'::character varying, 'gift'::character varying])::text[]))),
    CONSTRAINT ck_orders_method CHECK (((method)::text = ANY ((ARRAY['qr'::character varying, 'wallet'::character varying, 'card'::character varying])::text[]))),
    CONSTRAINT ck_orders_pending_expiry CHECK ((((status)::text <> 'pending'::text) OR (expires_at IS NOT NULL))),
    CONSTRAINT ck_orders_refund_amount CHECK (((refund_amount IS NULL) OR (((status)::text = 'refunded'::text) AND ((refund_amount >= 0) AND (refund_amount <= total))))),
    CONSTRAINT ck_orders_refunded_at CHECK (((refunded_at IS NULL) OR ((status)::text = 'refunded'::text))),
    CONSTRAINT ck_orders_status CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'paid'::character varying, 'refunded'::character varying, 'cancelled'::character varying, 'expired'::character varying])::text[]))),
    CONSTRAINT ck_orders_total CHECK (((total = (subtotal - discount)) AND (discount >= 0) AND (total >= 0)))
);


--
-- Name: TABLE orders; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.orders IS 'Đơn hàng; total = subtotal − discount (Ban tổ chức chịu giảm giá)';


--
-- Name: organizer_applications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organizer_applications (
    id integer NOT NULL,
    user_id integer NOT NULL,
    status character varying(10) DEFAULT 'pending'::character varying NOT NULL,
    kind character varying(10) NOT NULL,
    org_name text NOT NULL,
    tax_code character varying(14),
    category_id character varying(40) NOT NULL,
    description text NOT NULL,
    website text,
    logo_url text,
    contact_name text NOT NULL,
    contact_title text,
    phone character varying(20) NOT NULL,
    email text NOT NULL,
    province_code smallint NOT NULL,
    address text NOT NULL,
    bank_name text NOT NULL,
    bank_account_number text NOT NULL,
    bank_account_holder text NOT NULL,
    bank_branch text,
    reject_reason text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    decided_at timestamp with time zone,
    decided_by integer,
    edited_at timestamp with time zone,
    CONSTRAINT ck_org_applications_bank_account CHECK ((bank_account_number ~ '^[0-9]{6,20}$'::text)),
    CONSTRAINT ck_org_applications_decided CHECK ((((status)::text = 'pending'::text) = (decided_at IS NULL))),
    CONSTRAINT ck_org_applications_kind CHECK (((kind)::text = ANY ((ARRAY['individual'::character varying, 'company'::character varying])::text[]))),
    CONSTRAINT ck_org_applications_reason CHECK ((((status)::text = 'rejected'::text) = (reject_reason IS NOT NULL))),
    CONSTRAINT ck_org_applications_status CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying])::text[]))),
    CONSTRAINT ck_org_applications_tax_code CHECK ((((kind)::text = 'company'::text) = (tax_code IS NOT NULL)))
);


--
-- Name: TABLE organizer_applications; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.organizer_applications IS 'Hồ sơ đăng ký Ban tổ chức: khách gửi, Admin duyệt (ghi vào organizers) hoặc trả lại kèm lý do';


--
-- Name: organizer_applications_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.organizer_applications_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: organizer_applications_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.organizer_applications_id_seq OWNED BY public.organizer_applications.id;


--
-- Name: organizer_follows; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organizer_follows (
    user_id integer NOT NULL,
    organizer_id integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: TABLE organizer_follows; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.organizer_follows IS 'Ban tổ chức khách đang theo dõi';


--
-- Name: organizers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organizers (
    user_id integer NOT NULL,
    org_name text NOT NULL,
    phone character varying(20) NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    bank_name text,
    bank_account_number text,
    bank_account_holder text,
    bank_branch text,
    logo_url text,
    CONSTRAINT ck_organizers_bank_account CHECK (((bank_account_number IS NULL) OR (bank_account_number ~ '^[0-9]{6,20}$'::text)))
);


--
-- Name: TABLE organizers; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.organizers IS 'Hồ sơ Ban tổ chức; 1 tài khoản = 1 đơn vị tổ chức';


--
-- Name: password_resets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.password_resets (
    token_hash character varying(64) NOT NULL,
    user_id integer NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used boolean DEFAULT false NOT NULL
);


--
-- Name: TABLE password_resets; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.password_resets IS 'Yêu cầu đặt lại mật khẩu (token băm, hạn dùng, đã dùng chưa)';


--
-- Name: provinces; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.provinces (
    code smallint NOT NULL,
    name text NOT NULL,
    short_name text NOT NULL,
    division_type text NOT NULL
);


--
-- Name: TABLE provinces; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.provinces IS 'Tỉnh / thành phố sau sáp nhập 01/07/2025; short_name chính là events.city';


--
-- Name: rate_counters; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rate_counters (
    key character varying(64) NOT NULL,
    hits integer NOT NULL,
    until timestamp with time zone NOT NULL
);


--
-- Name: TABLE rate_counters; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.rate_counters IS 'Bộ đếm hạn mức gọi API và khoá đăng nhập, chung cho mọi tiến trình; key là SHA-256 nên không lộ IP hay email';


--
-- Name: refund_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.refund_requests (
    id integer NOT NULL,
    order_id character varying(20) NOT NULL,
    reason character varying(20) NOT NULL,
    detail text,
    amount integer NOT NULL,
    bank_name text NOT NULL,
    account_no character varying(20) NOT NULL,
    account_name text NOT NULL,
    status character varying(10) DEFAULT 'pending'::character varying NOT NULL,
    note text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    processed_at timestamp with time zone,
    processed_by integer,
    CONSTRAINT ck_refund_requests_amount CHECK ((amount > 0)),
    CONSTRAINT ck_refund_requests_processed CHECK ((((status)::text = 'pending'::text) = (processed_at IS NULL))),
    CONSTRAINT ck_refund_requests_reason CHECK (((reason)::text = ANY ((ARRAY['date_changed'::character varying, 'event_changed'::character varying, 'payment_error'::character varying, 'other'::character varying])::text[]))),
    CONSTRAINT ck_refund_requests_reject_note CHECK ((((status)::text <> 'rejected'::text) OR (note IS NOT NULL))),
    CONSTRAINT ck_refund_requests_status CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'paid'::character varying, 'rejected'::character varying, 'cancelled'::character varying])::text[])))
);


--
-- Name: TABLE refund_requests; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.refund_requests IS 'Khách xin hoàn tiền một đơn: chờ duyệt → Admin đã chuyển tiền (đơn hoàn) hoặc từ chối; cancelled = khách rút lại / sự kiện huỷ';


--
-- Name: refund_requests_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.refund_requests_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: refund_requests_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.refund_requests_id_seq OWNED BY public.refund_requests.id;


--
-- Name: resale_earnings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.resale_earnings (
    id integer NOT NULL,
    listing_id character varying(12) NOT NULL,
    order_id character varying(20) NOT NULL,
    seller_id integer NOT NULL,
    event_id integer NOT NULL,
    qty integer NOT NULL,
    gross integer NOT NULL,
    fee integer NOT NULL,
    net integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_resale_earnings_amounts CHECK (((qty > 0) AND (gross > 0) AND (fee >= 0))),
    CONSTRAINT ck_resale_earnings_net CHECK ((net = (gross - fee)))
);


--
-- Name: TABLE resale_earnings; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.resale_earnings IS 'Sổ tiền bán lại (escrow): mỗi đơn mua lại đã trả một dòng gross / phí / net cho người bán; sàn giữ tới khi sự kiện diễn xong';


--
-- Name: resale_earnings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.resale_earnings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: resale_earnings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.resale_earnings_id_seq OWNED BY public.resale_earnings.id;


--
-- Name: resale_listing_tickets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.resale_listing_tickets (
    listing_id character varying(12) NOT NULL,
    ticket_code character varying(20) NOT NULL,
    status character varying(10) DEFAULT 'listed'::character varying NOT NULL,
    buyer_order_id character varying(20),
    new_ticket_code character varying(20),
    held_order_id character varying(20),
    CONSTRAINT ck_resale_listing_tickets_held CHECK ((((status)::text = 'held'::text) = (held_order_id IS NOT NULL))),
    CONSTRAINT ck_resale_listing_tickets_sold CHECK ((((status)::text = 'sold'::text) = ((buyer_order_id IS NOT NULL) AND (new_ticket_code IS NOT NULL)))),
    CONSTRAINT ck_resale_listing_tickets_status CHECK (((status)::text = ANY ((ARRAY['listed'::character varying, 'held'::character varying, 'sold'::character varying, 'cancelled'::character varying])::text[])))
);


--
-- Name: TABLE resale_listing_tickets; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.resale_listing_tickets IS 'Từng vé trong tin bán lại: đang bán / đã bán (đơn + vé mới của người mua) / đã gỡ';


--
-- Name: resale_listings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.resale_listings (
    id character varying(12) NOT NULL,
    seller_id integer NOT NULL,
    event_id integer NOT NULL,
    show_id character varying(13) NOT NULL,
    tier_id character varying(60) NOT NULL,
    price integer NOT NULL,
    allow_partial boolean DEFAULT true NOT NULL,
    status character varying(10) DEFAULT 'listed'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    closed_at timestamp with time zone,
    fee_pct smallint DEFAULT '0'::smallint NOT NULL,
    CONSTRAINT ck_resale_listings_closed CHECK ((((status)::text = 'listed'::text) = (closed_at IS NULL))),
    CONSTRAINT ck_resale_listings_fee_pct CHECK (((fee_pct >= 0) AND (fee_pct <= 50))),
    CONSTRAINT ck_resale_listings_price CHECK ((price > 0)),
    CONSTRAINT ck_resale_listings_status CHECK (((status)::text = ANY ((ARRAY['listed'::character varying, 'sold'::character varying, 'cancelled'::character varying])::text[])))
);


--
-- Name: TABLE resale_listings; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.resale_listings IS 'Tin bán lại vé của khách: các vé cùng suất, cùng hạng; giá mỗi vé không cao hơn giá gốc';


--
-- Name: resale_withdrawals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.resale_withdrawals (
    id integer NOT NULL,
    user_id integer NOT NULL,
    amount integer NOT NULL,
    bank_name text NOT NULL,
    account_no character varying(20) NOT NULL,
    account_name text NOT NULL,
    status character varying(10) DEFAULT 'pending'::character varying NOT NULL,
    note text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    processed_at timestamp with time zone,
    processed_by integer,
    CONSTRAINT ck_resale_withdrawals_amount CHECK ((amount > 0)),
    CONSTRAINT ck_resale_withdrawals_processed CHECK ((((status)::text = 'pending'::text) = (processed_at IS NULL))),
    CONSTRAINT ck_resale_withdrawals_reject_note CHECK ((((status)::text <> 'rejected'::text) OR (note IS NOT NULL))),
    CONSTRAINT ck_resale_withdrawals_status CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'paid'::character varying, 'rejected'::character varying])::text[])))
);


--
-- Name: TABLE resale_withdrawals; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.resale_withdrawals IS 'Yêu cầu rút tiền bán lại của người bán (khách thường): chờ xử lý → Admin đánh dấu đã chuyển hoặc từ chối';


--
-- Name: resale_withdrawals_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.resale_withdrawals_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: resale_withdrawals_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.resale_withdrawals_id_seq OWNED BY public.resale_withdrawals.id;


--
-- Name: sale_reminders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sale_reminders (
    user_id integer NOT NULL,
    event_id integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    sent_at timestamp with time zone
);


--
-- Name: TABLE sale_reminders; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.sale_reminders IS 'Lời nhắc mở bán: sent_at NULL là còn chờ, có giá trị là đã gửi email';


--
-- Name: saved_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.saved_events (
    user_id integer NOT NULL,
    event_id integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: TABLE saved_events; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.saved_events IS 'Sự kiện khách bấm Lưu để xem lại';


--
-- Name: seat_holds; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.seat_holds (
    event_id integer NOT NULL,
    show_id character varying(13) NOT NULL,
    seat_id character varying(30) NOT NULL,
    order_id character varying(20)
);


--
-- Name: TABLE seat_holds; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.seat_holds IS 'Ghế đã bán theo suất; order_id NULL = đã bán sẵn. Khoá chính chặn bán trùng ghế';


--
-- Name: seller_payout_accounts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.seller_payout_accounts (
    user_id integer NOT NULL,
    bank_name text NOT NULL,
    bank_account_number text NOT NULL,
    bank_account_holder text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_seller_payout_accounts_number CHECK ((bank_account_number ~ '^[0-9]{6,20}$'::text))
);


--
-- Name: TABLE seller_payout_accounts; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.seller_payout_accounts IS 'Tài khoản ngân hàng nhận tiền bán lại vé của người bán; mỗi người một tài khoản, yêu cầu rút chụp lại từ đây';


--
-- Name: sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sessions (
    token_hash character varying(64) NOT NULL,
    user_id integer NOT NULL,
    expires_at timestamp with time zone NOT NULL
);


--
-- Name: TABLE sessions; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.sessions IS 'Phiên đăng nhập; chỉ lưu SHA-256 của token, không lưu token gốc';


--
-- Name: shows; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.shows (
    event_id integer NOT NULL,
    id character varying(13) NOT NULL,
    starts_at timestamp with time zone NOT NULL,
    end_time time without time zone NOT NULL,
    active boolean DEFAULT true NOT NULL
);


--
-- Name: TABLE shows; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.shows IS 'Suất diễn của sự kiện; id dạng YYYYMMDD-HHMM theo giờ Việt Nam';


--
-- Name: signup_codes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.signup_codes (
    email character varying(254) NOT NULL,
    code_hash character varying(64) NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL
);


--
-- Name: TABLE signup_codes; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.signup_codes IS 'Mã xác nhận email khi đăng ký (chưa có tài khoản nên khoá theo email); chỉ lưu bản băm, dùng xong thì xoá';


--
-- Name: ticket_gifts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ticket_gifts (
    ticket_code character varying(20) NOT NULL,
    new_ticket_code character varying(20) NOT NULL,
    from_contact character varying(254) NOT NULL,
    to_email character varying(254) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: TABLE ticket_gifts; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.ticket_gifts IS 'Vé đã tặng: mã cũ (hết hiệu lực) → mã mới trong đơn ''gift'' của người nhận; chụp lại email hai bên';


--
-- Name: ticket_tiers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ticket_tiers (
    event_id integer NOT NULL,
    id character varying(60) NOT NULL,
    name text NOT NULL,
    price integer NOT NULL,
    capacity integer NOT NULL,
    max_per_order integer NOT NULL,
    perks text NOT NULL,
    group_id character varying(60),
    sort_order integer NOT NULL,
    active boolean DEFAULT true NOT NULL,
    seated boolean DEFAULT false NOT NULL,
    CONSTRAINT ck_ticket_tiers_capacity CHECK ((capacity >= 0)),
    CONSTRAINT ck_ticket_tiers_max CHECK ((max_per_order > 0)),
    CONSTRAINT ck_ticket_tiers_price CHECK ((price >= 0))
);


--
-- Name: TABLE ticket_tiers; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.ticket_tiers IS 'Hạng vé của sự kiện (với sơ đồ khu/ghế: mỗi khu hoặc hạng ghế là một hạng)';


--
-- Name: tickets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tickets (
    code character varying(20) NOT NULL,
    order_id character varying(20) NOT NULL,
    event_id integer NOT NULL,
    tier_id character varying(60) NOT NULL,
    price integer NOT NULL,
    seat_id character varying(30),
    checked_in_at timestamp with time zone,
    transferred_at timestamp with time zone,
    CONSTRAINT ck_tickets_price CHECK ((price >= 0))
);


--
-- Name: TABLE tickets; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.tickets IS 'Vé điện tử; mỗi vé một mã check-in riêng';


--
-- Name: tier_stock; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tier_stock (
    event_id integer NOT NULL,
    show_id character varying(13) NOT NULL,
    tier_id character varying(60) NOT NULL,
    capacity integer NOT NULL,
    presold integer DEFAULT 0 NOT NULL,
    sold integer DEFAULT 0 NOT NULL,
    CONSTRAINT ck_tier_stock_capacity CHECK (((presold + sold) <= capacity)),
    CONSTRAINT ck_tier_stock_nonneg CHECK (((presold >= 0) AND (sold >= 0)))
);


--
-- Name: TABLE tier_stock; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.tier_stock IS 'Kho vé theo suất + hạng: presold (bán sẵn trước khi hệ thống chạy) + sold (bán qua hệ thống) ≤ capacity';


--
-- Name: uploaded_files; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.uploaded_files (
    name character varying(40) NOT NULL,
    user_id integer,
    bytes integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_uploaded_files_bytes CHECK ((bytes > 0))
);


--
-- Name: TABLE uploaded_files; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.uploaded_files IS 'Ảnh người dùng đã tải lên và dung lượng, để giới hạn tổng dung lượng mỗi tài khoản';


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id integer NOT NULL,
    name text NOT NULL,
    email character varying(254),
    phone character varying(20),
    password_hash text NOT NULL,
    role character varying(10) DEFAULT 'customer'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    locked_at timestamp with time zone,
    locked_reason text,
    google_sub character varying(255),
    avatar_url text,
    birth_date date,
    gender character varying(6),
    totp_secret character varying(64),
    totp_enabled_at timestamp with time zone,
    totp_last_step bigint,
    email_verified_at timestamp with time zone,
    CONSTRAINT ck_users_contact CHECK (((email IS NOT NULL) OR (phone IS NOT NULL))),
    CONSTRAINT ck_users_email_verified CHECK (((email_verified_at IS NULL) OR (email IS NOT NULL))),
    CONSTRAINT ck_users_gender CHECK (((gender)::text = ANY ((ARRAY['male'::character varying, 'female'::character varying, 'other'::character varying])::text[]))),
    CONSTRAINT ck_users_locked_reason CHECK (((locked_at IS NOT NULL) OR (locked_reason IS NULL))),
    CONSTRAINT ck_users_role CHECK (((role)::text = ANY ((ARRAY['customer'::character varying, 'organizer'::character varying, 'admin'::character varying])::text[]))),
    CONSTRAINT ck_users_totp CHECK (((totp_enabled_at IS NULL) OR (totp_secret IS NOT NULL)))
);


--
-- Name: TABLE users; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.users IS 'Tài khoản: khách (customer), Ban tổ chức (organizer), quản trị sàn (admin)';


--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: v_daily_revenue; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.v_daily_revenue AS
 SELECT e.organizer_id,
    ((o.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh'::text))::date AS day,
    sum(o.total) AS revenue,
    (sum(( SELECT COALESCE(sum(i.qty), (0)::bigint) AS "coalesce"
           FROM public.order_items i
          WHERE ((i.order_id)::text = (o.id)::text))))::bigint AS tickets
   FROM (public.orders o
     JOIN public.events e ON ((e.id = o.event_id)))
  WHERE (((o.status)::text = 'paid'::text) AND ((o.kind)::text = 'primary'::text))
  GROUP BY e.organizer_id, (((o.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh'::text))::date);


--
-- Name: VIEW v_daily_revenue; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON VIEW public.v_daily_revenue IS 'Doanh thu (tiền khách trả) và số vé theo ngày giờ Việt Nam, theo Ban tổ chức (NULL = sự kiện của sàn)';


--
-- Name: v_event_sales; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.v_event_sales AS
 SELECT o.event_id,
    o.show_id,
    i.tier_id,
    sum(i.qty) AS sold,
    sum((i.price * i.qty)) AS revenue
   FROM (public.order_items i
     JOIN public.orders o ON (((o.id)::text = (i.order_id)::text)))
  WHERE (((o.status)::text = 'paid'::text) AND ((o.kind)::text = 'primary'::text))
  GROUP BY o.event_id, o.show_id, i.tier_id;


--
-- Name: VIEW v_event_sales; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON VIEW public.v_event_sales IS 'Số vé đã bán và doanh thu (giá × số lượng) theo sự kiện, suất, hạng — chỉ đơn đã thanh toán';


--
-- Name: venue_maps; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.venue_maps (
    id character varying(60) NOT NULL,
    kind character varying(10) NOT NULL,
    name text NOT NULL,
    view_box text,
    decor jsonb NOT NULL,
    organizer_id integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    spec jsonb,
    image_url text,
    CONSTRAINT ck_venue_maps_kind CHECK (((kind)::text = ANY ((ARRAY['zones'::character varying, 'seats'::character varying, 'mixed'::character varying])::text[])))
);


--
-- Name: TABLE venue_maps; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.venue_maps IS 'Sơ đồ địa điểm: sơ đồ khu vực (zones) hoặc sơ đồ ghế (seats)';


--
-- Name: wards; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.wards (
    code integer NOT NULL,
    province_code smallint NOT NULL,
    name text NOT NULL,
    division_type text NOT NULL
);


--
-- Name: TABLE wards; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.wards IS 'Phường / xã / đặc khu sau sáp nhập 01/07/2025, thuộc một tỉnh';


--
-- Name: withdrawals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.withdrawals (
    id integer NOT NULL,
    organizer_id integer NOT NULL,
    amount integer NOT NULL,
    bank_name text NOT NULL,
    account_no character varying(20) NOT NULL,
    account_name text NOT NULL,
    status character varying(10) DEFAULT 'pending'::character varying NOT NULL,
    note text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    processed_at timestamp with time zone,
    processed_by integer,
    CONSTRAINT ck_withdrawals_amount CHECK ((amount > 0)),
    CONSTRAINT ck_withdrawals_processed CHECK ((((status)::text = 'pending'::text) = (processed_at IS NULL))),
    CONSTRAINT ck_withdrawals_reject_note CHECK ((((status)::text <> 'rejected'::text) OR (note IS NOT NULL))),
    CONSTRAINT ck_withdrawals_status CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'paid'::character varying, 'rejected'::character varying])::text[])))
);


--
-- Name: TABLE withdrawals; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.withdrawals IS 'Yêu cầu rút tiền của Ban tổ chức: chờ xử lý → Admin đánh dấu đã chuyển hoặc từ chối (kèm lý do)';


--
-- Name: withdrawals_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.withdrawals_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: withdrawals_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.withdrawals_id_seq OWNED BY public.withdrawals.id;


--
-- Name: admin_audit_log id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_audit_log ALTER COLUMN id SET DEFAULT nextval('public.admin_audit_log_id_seq'::regclass);


--
-- Name: bank_transactions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bank_transactions ALTER COLUMN id SET DEFAULT nextval('public.bank_transactions_id_seq'::regclass);


--
-- Name: event_reports id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_reports ALTER COLUMN id SET DEFAULT nextval('public.event_reports_id_seq'::regclass);


--
-- Name: events id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events ALTER COLUMN id SET DEFAULT nextval('public.events_id_seq'::regclass);


--
-- Name: notifications id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications ALTER COLUMN id SET DEFAULT nextval('public.notifications_id_seq'::regclass);


--
-- Name: organizer_applications id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizer_applications ALTER COLUMN id SET DEFAULT nextval('public.organizer_applications_id_seq'::regclass);


--
-- Name: refund_requests id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refund_requests ALTER COLUMN id SET DEFAULT nextval('public.refund_requests_id_seq'::regclass);


--
-- Name: resale_earnings id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resale_earnings ALTER COLUMN id SET DEFAULT nextval('public.resale_earnings_id_seq'::regclass);


--
-- Name: resale_withdrawals id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resale_withdrawals ALTER COLUMN id SET DEFAULT nextval('public.resale_withdrawals_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: withdrawals id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.withdrawals ALTER COLUMN id SET DEFAULT nextval('public.withdrawals_id_seq'::regclass);


--
-- Name: admin_audit_log admin_audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_audit_log
    ADD CONSTRAINT admin_audit_log_pkey PRIMARY KEY (id);


--
-- Name: alembic_version alembic_version_pkc; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alembic_version
    ADD CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num);


--
-- Name: bank_transactions bank_transactions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bank_transactions
    ADD CONSTRAINT bank_transactions_pkey PRIMARY KEY (id);


--
-- Name: bank_transactions bank_transactions_provider_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bank_transactions
    ADD CONSTRAINT bank_transactions_provider_id_key UNIQUE (provider_id);


--
-- Name: categories categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_pkey PRIMARY KEY (id);


--
-- Name: coupons coupons_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coupons
    ADD CONSTRAINT coupons_pkey PRIMARY KEY (code);


--
-- Name: event_questions event_questions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_questions
    ADD CONSTRAINT event_questions_pkey PRIMARY KEY (event_id, id);


--
-- Name: event_queue event_queue_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_queue
    ADD CONSTRAINT event_queue_pkey PRIMARY KEY (id);


--
-- Name: event_reports event_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_reports
    ADD CONSTRAINT event_reports_pkey PRIMARY KEY (id);


--
-- Name: events events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_pkey PRIMARY KEY (id);


--
-- Name: events events_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_slug_key UNIQUE (slug);


--
-- Name: home_slots home_slots_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.home_slots
    ADD CONSTRAINT home_slots_pkey PRIMARY KEY (section, "position");


--
-- Name: map_groups map_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.map_groups
    ADD CONSTRAINT map_groups_pkey PRIMARY KEY (map_id, id);


--
-- Name: map_seats map_seats_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.map_seats
    ADD CONSTRAINT map_seats_pkey PRIMARY KEY (map_id, id);


--
-- Name: map_zones map_zones_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.map_zones
    ADD CONSTRAINT map_zones_pkey PRIMARY KEY (map_id, id);


--
-- Name: money_codes money_codes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.money_codes
    ADD CONSTRAINT money_codes_pkey PRIMARY KEY (user_id, purpose);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);


--
-- Name: order_answers order_answers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_answers
    ADD CONSTRAINT order_answers_pkey PRIMARY KEY (order_id, question_id);


--
-- Name: order_items order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_pkey PRIMARY KEY (order_id, tier_id);


--
-- Name: orders orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_pkey PRIMARY KEY (id);


--
-- Name: organizer_applications organizer_applications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizer_applications
    ADD CONSTRAINT organizer_applications_pkey PRIMARY KEY (id);


--
-- Name: organizer_follows organizer_follows_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizer_follows
    ADD CONSTRAINT organizer_follows_pkey PRIMARY KEY (user_id, organizer_id);


--
-- Name: organizers organizers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizers
    ADD CONSTRAINT organizers_pkey PRIMARY KEY (user_id);


--
-- Name: password_resets password_resets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_resets
    ADD CONSTRAINT password_resets_pkey PRIMARY KEY (token_hash);


--
-- Name: provinces provinces_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.provinces
    ADD CONSTRAINT provinces_pkey PRIMARY KEY (code);


--
-- Name: provinces provinces_short_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.provinces
    ADD CONSTRAINT provinces_short_name_key UNIQUE (short_name);


--
-- Name: rate_counters rate_counters_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rate_counters
    ADD CONSTRAINT rate_counters_pkey PRIMARY KEY (key);


--
-- Name: refund_requests refund_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refund_requests
    ADD CONSTRAINT refund_requests_pkey PRIMARY KEY (id);


--
-- Name: resale_earnings resale_earnings_order_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resale_earnings
    ADD CONSTRAINT resale_earnings_order_id_key UNIQUE (order_id);


--
-- Name: resale_earnings resale_earnings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resale_earnings
    ADD CONSTRAINT resale_earnings_pkey PRIMARY KEY (id);


--
-- Name: resale_listing_tickets resale_listing_tickets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resale_listing_tickets
    ADD CONSTRAINT resale_listing_tickets_pkey PRIMARY KEY (listing_id, ticket_code);


--
-- Name: resale_listings resale_listings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resale_listings
    ADD CONSTRAINT resale_listings_pkey PRIMARY KEY (id);


--
-- Name: resale_withdrawals resale_withdrawals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resale_withdrawals
    ADD CONSTRAINT resale_withdrawals_pkey PRIMARY KEY (id);


--
-- Name: sale_reminders sale_reminders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sale_reminders
    ADD CONSTRAINT sale_reminders_pkey PRIMARY KEY (user_id, event_id);


--
-- Name: saved_events saved_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_events
    ADD CONSTRAINT saved_events_pkey PRIMARY KEY (user_id, event_id);


--
-- Name: seat_holds seat_holds_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.seat_holds
    ADD CONSTRAINT seat_holds_pkey PRIMARY KEY (event_id, show_id, seat_id);


--
-- Name: seller_payout_accounts seller_payout_accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.seller_payout_accounts
    ADD CONSTRAINT seller_payout_accounts_pkey PRIMARY KEY (user_id);


--
-- Name: sessions sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (token_hash);


--
-- Name: shows shows_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shows
    ADD CONSTRAINT shows_pkey PRIMARY KEY (event_id, id);


--
-- Name: signup_codes signup_codes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.signup_codes
    ADD CONSTRAINT signup_codes_pkey PRIMARY KEY (email);


--
-- Name: ticket_gifts ticket_gifts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ticket_gifts
    ADD CONSTRAINT ticket_gifts_pkey PRIMARY KEY (ticket_code);


--
-- Name: ticket_tiers ticket_tiers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ticket_tiers
    ADD CONSTRAINT ticket_tiers_pkey PRIMARY KEY (event_id, id);


--
-- Name: tickets tickets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tickets
    ADD CONSTRAINT tickets_pkey PRIMARY KEY (code);


--
-- Name: tier_stock tier_stock_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tier_stock
    ADD CONSTRAINT tier_stock_pkey PRIMARY KEY (event_id, show_id, tier_id);


--
-- Name: uploaded_files uploaded_files_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.uploaded_files
    ADD CONSTRAINT uploaded_files_pkey PRIMARY KEY (name);


--
-- Name: event_queue uq_event_queue_event_user; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_queue
    ADD CONSTRAINT uq_event_queue_event_user UNIQUE (event_id, user_id);


--
-- Name: event_reports uq_event_reports_event_user; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_reports
    ADD CONSTRAINT uq_event_reports_event_user UNIQUE (event_id, user_id);


--
-- Name: notifications uq_notifications_dedup; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT uq_notifications_dedup UNIQUE (user_id, dedup_key);


--
-- Name: orders uq_orders_id_event; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT uq_orders_id_event UNIQUE (id, event_id);


--
-- Name: ticket_gifts uq_ticket_gifts_new_code; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ticket_gifts
    ADD CONSTRAINT uq_ticket_gifts_new_code UNIQUE (new_ticket_code);


--
-- Name: wards uq_wards_province_code; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wards
    ADD CONSTRAINT uq_wards_province_code UNIQUE (province_code, code);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_google_sub_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_google_sub_key UNIQUE (google_sub);


--
-- Name: users users_phone_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_phone_key UNIQUE (phone);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: venue_maps venue_maps_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.venue_maps
    ADD CONSTRAINT venue_maps_pkey PRIMARY KEY (id);


--
-- Name: wards wards_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wards
    ADD CONSTRAINT wards_pkey PRIMARY KEY (code);


--
-- Name: withdrawals withdrawals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.withdrawals
    ADD CONSTRAINT withdrawals_pkey PRIMARY KEY (id);


--
-- Name: ix_admin_audit_action_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_admin_audit_action_created ON public.admin_audit_log USING btree (action, created_at);


--
-- Name: ix_admin_audit_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_admin_audit_created ON public.admin_audit_log USING btree (created_at);


--
-- Name: ix_bank_transactions_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_bank_transactions_order_id ON public.bank_transactions USING btree (order_id);


--
-- Name: ix_event_queue_line; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_event_queue_line ON public.event_queue USING btree (event_id, state, id);


--
-- Name: ix_event_queue_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_event_queue_user_id ON public.event_queue USING btree (user_id);


--
-- Name: ix_event_reports_open; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_event_reports_open ON public.event_reports USING btree (event_id) WHERE (resolved_at IS NULL);


--
-- Name: ix_event_reports_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_event_reports_user_id ON public.event_reports USING btree (user_id);


--
-- Name: ix_events_organizer_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_events_organizer_id ON public.events USING btree (organizer_id);


--
-- Name: ix_notifications_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_notifications_created ON public.notifications USING btree (created_at);


--
-- Name: ix_notifications_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_notifications_user ON public.notifications USING btree (user_id, id);


--
-- Name: ix_orders_buyer_trgm; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_orders_buyer_trgm ON public.orders USING gin (lower((((((((id)::text || ' '::text) || buyer_name) || ' '::text) || (buyer_email)::text) || ' '::text) || (buyer_phone)::text)) public.gin_trgm_ops);


--
-- Name: ix_orders_event_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_orders_event_created ON public.orders USING btree (event_id, created_at);


--
-- Name: ix_orders_pending_expiry; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_orders_pending_expiry ON public.orders USING btree (expires_at) WHERE ((status)::text = 'pending'::text);


--
-- Name: ix_orders_status_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_orders_status_created ON public.orders USING btree (status, created_at) INCLUDE (event_id, total);


--
-- Name: ix_orders_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_orders_user_id ON public.orders USING btree (user_id);


--
-- Name: ix_org_applications_status_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_org_applications_status_created ON public.organizer_applications USING btree (status, created_at);


--
-- Name: ix_org_applications_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_org_applications_user_id ON public.organizer_applications USING btree (user_id);


--
-- Name: ix_organizer_follows_organizer_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_organizer_follows_organizer_id ON public.organizer_follows USING btree (organizer_id);


--
-- Name: ix_rate_counters_until; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_rate_counters_until ON public.rate_counters USING btree (until);


--
-- Name: ix_refund_requests_order; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_refund_requests_order ON public.refund_requests USING btree (order_id, id);


--
-- Name: ix_refund_requests_status_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_refund_requests_status_created ON public.refund_requests USING btree (status, created_at);


--
-- Name: ix_resale_earnings_event; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_resale_earnings_event ON public.resale_earnings USING btree (event_id);


--
-- Name: ix_resale_earnings_seller_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_resale_earnings_seller_created ON public.resale_earnings USING btree (seller_id, created_at);


--
-- Name: ix_resale_listings_browse; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_resale_listings_browse ON public.resale_listings USING btree (event_id, show_id, status, price);


--
-- Name: ix_resale_listings_seller_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_resale_listings_seller_id ON public.resale_listings USING btree (seller_id);


--
-- Name: ix_resale_withdrawals_user_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_resale_withdrawals_user_created ON public.resale_withdrawals USING btree (user_id, created_at);


--
-- Name: ix_sale_reminders_waiting; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_sale_reminders_waiting ON public.sale_reminders USING btree (event_id) WHERE (sent_at IS NULL);


--
-- Name: ix_saved_events_event_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_saved_events_event_id ON public.saved_events USING btree (event_id);


--
-- Name: ix_seat_holds_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_seat_holds_order_id ON public.seat_holds USING btree (order_id);


--
-- Name: ix_sessions_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_sessions_user_id ON public.sessions USING btree (user_id);


--
-- Name: ix_tickets_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_tickets_order_id ON public.tickets USING btree (order_id);


--
-- Name: ix_uploaded_files_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_uploaded_files_user_id ON public.uploaded_files USING btree (user_id);


--
-- Name: ix_venue_maps_organizer_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_venue_maps_organizer_id ON public.venue_maps USING btree (organizer_id);


--
-- Name: ix_wards_province_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_wards_province_name ON public.wards USING btree (province_code, name);


--
-- Name: ix_withdrawals_organizer_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_withdrawals_organizer_created ON public.withdrawals USING btree (organizer_id, created_at);


--
-- Name: uq_org_applications_one_pending; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_org_applications_one_pending ON public.organizer_applications USING btree (user_id) WHERE ((status)::text = 'pending'::text);


--
-- Name: uq_refund_requests_one_pending; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_refund_requests_one_pending ON public.refund_requests USING btree (order_id) WHERE ((status)::text = 'pending'::text);


--
-- Name: uq_resale_ticket_listed; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_resale_ticket_listed ON public.resale_listing_tickets USING btree (ticket_code) WHERE ((status)::text = ANY ((ARRAY['listed'::character varying, 'held'::character varying])::text[]));


--
-- Name: admin_audit_log admin_audit_log_admin_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_audit_log
    ADD CONSTRAINT admin_audit_log_admin_id_fkey FOREIGN KEY (admin_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: bank_transactions bank_transactions_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bank_transactions
    ADD CONSTRAINT bank_transactions_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE SET NULL;


--
-- Name: bank_transactions bank_transactions_resolved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bank_transactions
    ADD CONSTRAINT bank_transactions_resolved_by_fkey FOREIGN KEY (resolved_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: event_questions event_questions_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_questions
    ADD CONSTRAINT event_questions_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;


--
-- Name: event_queue event_queue_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_queue
    ADD CONSTRAINT event_queue_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;


--
-- Name: event_queue event_queue_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_queue
    ADD CONSTRAINT event_queue_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: event_reports event_reports_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_reports
    ADD CONSTRAINT event_reports_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;


--
-- Name: event_reports event_reports_resolved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_reports
    ADD CONSTRAINT event_reports_resolved_by_fkey FOREIGN KEY (resolved_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: event_reports event_reports_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_reports
    ADD CONSTRAINT event_reports_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: events events_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.categories(id);


--
-- Name: events events_map_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_map_id_fkey FOREIGN KEY (map_id) REFERENCES public.venue_maps(id);


--
-- Name: events events_organizer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_organizer_id_fkey FOREIGN KEY (organizer_id) REFERENCES public.organizers(user_id) ON DELETE CASCADE;


--
-- Name: events fk_events_province; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT fk_events_province FOREIGN KEY (province_code) REFERENCES public.provinces(code);


--
-- Name: events fk_events_ward; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT fk_events_ward FOREIGN KEY (province_code, ward_code) REFERENCES public.wards(province_code, code);


--
-- Name: order_answers fk_order_answers_order_event; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_answers
    ADD CONSTRAINT fk_order_answers_order_event FOREIGN KEY (order_id, event_id) REFERENCES public.orders(id, event_id) ON DELETE CASCADE;


--
-- Name: order_answers fk_order_answers_question; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_answers
    ADD CONSTRAINT fk_order_answers_question FOREIGN KEY (event_id, question_id) REFERENCES public.event_questions(event_id, id) ON DELETE RESTRICT;


--
-- Name: order_items fk_order_items_order_event; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT fk_order_items_order_event FOREIGN KEY (order_id, event_id) REFERENCES public.orders(id, event_id) ON DELETE CASCADE;


--
-- Name: resale_listings fk_resale_listings_show; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resale_listings
    ADD CONSTRAINT fk_resale_listings_show FOREIGN KEY (event_id, show_id) REFERENCES public.shows(event_id, id) ON DELETE CASCADE;


--
-- Name: resale_listings fk_resale_listings_tier; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resale_listings
    ADD CONSTRAINT fk_resale_listings_tier FOREIGN KEY (event_id, tier_id) REFERENCES public.ticket_tiers(event_id, id) ON DELETE CASCADE;


--
-- Name: seat_holds fk_seat_holds_order_event; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.seat_holds
    ADD CONSTRAINT fk_seat_holds_order_event FOREIGN KEY (order_id, event_id) REFERENCES public.orders(id, event_id) ON DELETE CASCADE;


--
-- Name: tickets fk_tickets_order_event; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tickets
    ADD CONSTRAINT fk_tickets_order_event FOREIGN KEY (order_id, event_id) REFERENCES public.orders(id, event_id) ON DELETE CASCADE;


--
-- Name: venue_maps fk_venue_maps_organizer; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.venue_maps
    ADD CONSTRAINT fk_venue_maps_organizer FOREIGN KEY (organizer_id) REFERENCES public.organizers(user_id) ON DELETE CASCADE;


--
-- Name: home_slots home_slots_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.home_slots
    ADD CONSTRAINT home_slots_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;


--
-- Name: map_groups map_groups_map_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.map_groups
    ADD CONSTRAINT map_groups_map_id_fkey FOREIGN KEY (map_id) REFERENCES public.venue_maps(id) ON DELETE CASCADE;


--
-- Name: map_seats map_seats_map_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.map_seats
    ADD CONSTRAINT map_seats_map_id_fkey FOREIGN KEY (map_id) REFERENCES public.venue_maps(id) ON DELETE CASCADE;


--
-- Name: map_seats map_seats_map_id_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.map_seats
    ADD CONSTRAINT map_seats_map_id_group_id_fkey FOREIGN KEY (map_id, group_id) REFERENCES public.map_groups(map_id, id) ON DELETE CASCADE;


--
-- Name: map_zones map_zones_map_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.map_zones
    ADD CONSTRAINT map_zones_map_id_fkey FOREIGN KEY (map_id) REFERENCES public.venue_maps(id) ON DELETE CASCADE;


--
-- Name: map_zones map_zones_map_id_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.map_zones
    ADD CONSTRAINT map_zones_map_id_group_id_fkey FOREIGN KEY (map_id, group_id) REFERENCES public.map_groups(map_id, id) ON DELETE CASCADE;


--
-- Name: money_codes money_codes_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.money_codes
    ADD CONSTRAINT money_codes_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: notifications notifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: order_items order_items_event_id_tier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_event_id_tier_id_fkey FOREIGN KEY (event_id, tier_id) REFERENCES public.ticket_tiers(event_id, id);


--
-- Name: orders orders_coupon_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_coupon_code_fkey FOREIGN KEY (coupon_code) REFERENCES public.coupons(code);


--
-- Name: orders orders_event_id_show_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_event_id_show_id_fkey FOREIGN KEY (event_id, show_id) REFERENCES public.shows(event_id, id);


--
-- Name: orders orders_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: organizer_applications organizer_applications_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizer_applications
    ADD CONSTRAINT organizer_applications_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.categories(id);


--
-- Name: organizer_applications organizer_applications_decided_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizer_applications
    ADD CONSTRAINT organizer_applications_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: organizer_applications organizer_applications_province_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizer_applications
    ADD CONSTRAINT organizer_applications_province_code_fkey FOREIGN KEY (province_code) REFERENCES public.provinces(code);


--
-- Name: organizer_applications organizer_applications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizer_applications
    ADD CONSTRAINT organizer_applications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: organizer_follows organizer_follows_organizer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizer_follows
    ADD CONSTRAINT organizer_follows_organizer_id_fkey FOREIGN KEY (organizer_id) REFERENCES public.organizers(user_id) ON DELETE CASCADE;


--
-- Name: organizer_follows organizer_follows_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizer_follows
    ADD CONSTRAINT organizer_follows_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: organizers organizers_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizers
    ADD CONSTRAINT organizers_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: password_resets password_resets_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_resets
    ADD CONSTRAINT password_resets_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: refund_requests refund_requests_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refund_requests
    ADD CONSTRAINT refund_requests_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;


--
-- Name: refund_requests refund_requests_processed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refund_requests
    ADD CONSTRAINT refund_requests_processed_by_fkey FOREIGN KEY (processed_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: resale_earnings resale_earnings_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resale_earnings
    ADD CONSTRAINT resale_earnings_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;


--
-- Name: resale_earnings resale_earnings_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resale_earnings
    ADD CONSTRAINT resale_earnings_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.resale_listings(id) ON DELETE CASCADE;


--
-- Name: resale_earnings resale_earnings_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resale_earnings
    ADD CONSTRAINT resale_earnings_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;


--
-- Name: resale_earnings resale_earnings_seller_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resale_earnings
    ADD CONSTRAINT resale_earnings_seller_id_fkey FOREIGN KEY (seller_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: resale_listing_tickets resale_listing_tickets_buyer_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resale_listing_tickets
    ADD CONSTRAINT resale_listing_tickets_buyer_order_id_fkey FOREIGN KEY (buyer_order_id) REFERENCES public.orders(id) ON DELETE CASCADE;


--
-- Name: resale_listing_tickets resale_listing_tickets_held_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resale_listing_tickets
    ADD CONSTRAINT resale_listing_tickets_held_order_id_fkey FOREIGN KEY (held_order_id) REFERENCES public.orders(id) ON DELETE CASCADE;


--
-- Name: resale_listing_tickets resale_listing_tickets_listing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resale_listing_tickets
    ADD CONSTRAINT resale_listing_tickets_listing_id_fkey FOREIGN KEY (listing_id) REFERENCES public.resale_listings(id) ON DELETE CASCADE;


--
-- Name: resale_listing_tickets resale_listing_tickets_new_ticket_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resale_listing_tickets
    ADD CONSTRAINT resale_listing_tickets_new_ticket_code_fkey FOREIGN KEY (new_ticket_code) REFERENCES public.tickets(code) ON DELETE CASCADE;


--
-- Name: resale_listing_tickets resale_listing_tickets_ticket_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resale_listing_tickets
    ADD CONSTRAINT resale_listing_tickets_ticket_code_fkey FOREIGN KEY (ticket_code) REFERENCES public.tickets(code) ON DELETE CASCADE;


--
-- Name: resale_listings resale_listings_seller_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resale_listings
    ADD CONSTRAINT resale_listings_seller_id_fkey FOREIGN KEY (seller_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: resale_withdrawals resale_withdrawals_processed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resale_withdrawals
    ADD CONSTRAINT resale_withdrawals_processed_by_fkey FOREIGN KEY (processed_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: resale_withdrawals resale_withdrawals_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resale_withdrawals
    ADD CONSTRAINT resale_withdrawals_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: sale_reminders sale_reminders_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sale_reminders
    ADD CONSTRAINT sale_reminders_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;


--
-- Name: sale_reminders sale_reminders_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sale_reminders
    ADD CONSTRAINT sale_reminders_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: saved_events saved_events_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_events
    ADD CONSTRAINT saved_events_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;


--
-- Name: saved_events saved_events_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_events
    ADD CONSTRAINT saved_events_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: seat_holds seat_holds_event_id_show_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.seat_holds
    ADD CONSTRAINT seat_holds_event_id_show_id_fkey FOREIGN KEY (event_id, show_id) REFERENCES public.shows(event_id, id) ON DELETE CASCADE;


--
-- Name: seller_payout_accounts seller_payout_accounts_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.seller_payout_accounts
    ADD CONSTRAINT seller_payout_accounts_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: sessions sessions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: shows shows_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shows
    ADD CONSTRAINT shows_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;


--
-- Name: ticket_gifts ticket_gifts_new_ticket_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ticket_gifts
    ADD CONSTRAINT ticket_gifts_new_ticket_code_fkey FOREIGN KEY (new_ticket_code) REFERENCES public.tickets(code) ON DELETE CASCADE;


--
-- Name: ticket_gifts ticket_gifts_ticket_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ticket_gifts
    ADD CONSTRAINT ticket_gifts_ticket_code_fkey FOREIGN KEY (ticket_code) REFERENCES public.tickets(code) ON DELETE CASCADE;


--
-- Name: ticket_tiers ticket_tiers_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ticket_tiers
    ADD CONSTRAINT ticket_tiers_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;


--
-- Name: tickets tickets_event_id_tier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tickets
    ADD CONSTRAINT tickets_event_id_tier_id_fkey FOREIGN KEY (event_id, tier_id) REFERENCES public.ticket_tiers(event_id, id);


--
-- Name: tier_stock tier_stock_event_id_show_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tier_stock
    ADD CONSTRAINT tier_stock_event_id_show_id_fkey FOREIGN KEY (event_id, show_id) REFERENCES public.shows(event_id, id) ON DELETE CASCADE;


--
-- Name: tier_stock tier_stock_event_id_tier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tier_stock
    ADD CONSTRAINT tier_stock_event_id_tier_id_fkey FOREIGN KEY (event_id, tier_id) REFERENCES public.ticket_tiers(event_id, id) ON DELETE CASCADE;


--
-- Name: uploaded_files uploaded_files_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.uploaded_files
    ADD CONSTRAINT uploaded_files_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: wards wards_province_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wards
    ADD CONSTRAINT wards_province_code_fkey FOREIGN KEY (province_code) REFERENCES public.provinces(code);


--
-- Name: withdrawals withdrawals_organizer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.withdrawals
    ADD CONSTRAINT withdrawals_organizer_id_fkey FOREIGN KEY (organizer_id) REFERENCES public.organizers(user_id) ON DELETE CASCADE;


--
-- Name: withdrawals withdrawals_processed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.withdrawals
    ADD CONSTRAINT withdrawals_processed_by_fkey FOREIGN KEY (processed_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- PostgreSQL database dump complete
--

\unrestrict Ra15VUQhrcqDzc4qgB4DybrAlmjBvRoYrtyLP0zzLIx0uqTC0dv8qk2zLc0XRrp

