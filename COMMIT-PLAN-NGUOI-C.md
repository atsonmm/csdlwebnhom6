# Kế hoạch commit – Người C = Người 3 (bộ database)

## Quy tắc bắt buộc
- KHÔNG commit và KHÔNG push lên `main` (hay `master`). Chỉ làm trên nhánh `feat/database`.
- KHÔNG merge. Tạo PR, người khác duyệt và merge.
- KHÔNG thêm dòng `Co-Authored-By` hay bất kỳ chữ ghi công AI nào vào thông điệp commit.
- KHÔNG commit `.env`, `backend/.env`, `_backup_truoc_tai_cau_truc_2026-11-08/`.
- Mọi lệnh git chạy trong thư mục `ticketnhip/` (thư mục `WeB` gốc không phải repo git).

Lưu ý: README ghi nhánh của Người 3 là `feat/home-sections` (phần giao diện). Phần database dùng nhánh riêng `feat/database` để không lẫn với nhánh đó.

## Chuẩn bị
```
git branch -a                 # xem nhánh chính là main hay master
git checkout -b feat/database
git status                    # chắc chắn không có .env trong danh sách
```

## Danh sách commit (theo thứ tự)
Mỗi bước: `git add <file>` → `git diff --cached --stat` → `git commit -m "..."`.

1. `feat(db): script tạo role và CSDL`
   `git add database/create_db.sql database/create_extra_dbs.sql .env.example backend/.env.example`
2. `feat(db): cấu hình kết nối và settings`
   `git add backend/app/config/database.py backend/app/config/settings.py`
3. `feat(db): models SQLAlchemy`
   `git add backend/app/models`
4. `feat(db): khởi tạo Alembic`
   `git add backend/alembic.ini backend/alembic/env.py backend/alembic/script.py.mako backend/alembic/README`
5. `feat(db): migration 0001-0005 (lược đồ lõi)`
   `git add backend/alembic/versions/0001* ... 0005*`
6. `feat(db): migration 0006-0010`
   `git add backend/alembic/versions/0006* ... 0010* database/docs/migration-0006.md database/docs/migration-0006-proof.md`
7. `feat(db): migration 0011-0015`
   `git add backend/alembic/versions/0011* ... 0015*`
8. `feat(db): migration 0016-0021 (resale, order hold, intro_images)`
   `git add backend/alembic/versions/0016* ... 0021*`
9. `feat(db): xuất schema.sql và ERD`
   Xuất lại schema.sql trước (có thể chưa gồm cột của 0021).
   `git add database/schema.sql backend/scripts/export_schema.sh backend/scripts/generate_erd.py database/docs/erd.png database/docs/erd.pdf database/docs/erd.svg`
10. `feat(db): 8 truy vấn SQL và runner`
    Điền `-- Người phụ trách: Người 3` vào 8 file .sql trước.
    `git add backend/sql/queries backend/app/services/sql_queries.py database/docs/truy-van.md`
11. `feat(db): dữ liệu seed`
    `git add backend/app/seed.py backend/seed`
12. `feat(db): dữ liệu lớn và hiệu năng`
    `git add backend/app/seed_large.py backend/perf backend/scripts/explain_bench.py backend/scripts/row_counts.sql database/docs/du-lieu-lon.md database/docs/hieu-nang.md database/docs/plans`
13. `feat(db): sao lưu, khôi phục, migrate có biên bản`
    `git add backend/scripts/backup_restore.py backend/scripts/migrate_with_proof.py database/docs/sao-luu-khoi-phuc.md`
14. `test(db): test schema, migration, đồng thời`
    `git add backend/tests`
15. `docs(db): README và tài liệu CSDL`
    Sửa các chỗ lệch trước: số bảng (19 hay 20), số migration (thực tế 0021), nhắc `seed.sql` chưa có.
    `git add database/README.md database/docs/giao-dich-dong-thoi.md`

## Kiểm tra trước khi push
```
cd backend
alembic upgrade head     # trên CSDL _test
pytest
cd ..
git log --oneline        # xem lại các commit
git log --format=%B | grep -i "co-authored"   # phải không có kết quả
```

## Push (chỉ nhánh feature)
```
git push -u origin feat/database
```
Sau đó tạo Pull Request từ `feat/database`. Không merge vào `main`.

