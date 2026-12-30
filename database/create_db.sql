-- Tạo role và 2 CSDL cho TicketNow (chạy MỘT lần bằng tài khoản postgres)
-- psql -U postgres -h localhost -f backend/scripts/create_db.sql
CREATE ROLE ticketnow LOGIN PASSWORD 'ticketnow';
CREATE DATABASE ticketnow OWNER ticketnow ENCODING 'UTF8' TEMPLATE template0;
CREATE DATABASE ticketnow_test OWNER ticketnow ENCODING 'UTF8' TEMPLATE template0;
