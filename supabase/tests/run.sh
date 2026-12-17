#!/usr/bin/env bash
# 手元の PostgreSQL 16 でスキーマと RLS（アクセス権）を確認する。
# Supabase の auth スキーマの代わりに auth_stub.sql を使う。
set -euo pipefail
cd "$(dirname "$0")"
S=/var/lib/postgresql/farmtest; B=/usr/lib/postgresql/16/bin
su postgres -c "$B/pg_ctl -D $S/data stop -m fast" >/dev/null 2>&1 || true
rm -rf "$S"; mkdir -p "$S"; chown postgres "$S"
cp auth_stub.sql rls_test.sql ../migrations/*.sql "$S"/; chown postgres "$S"/*.sql
su postgres -c "$B/initdb -D $S/data -A trust -U postgres >/dev/null && $B/pg_ctl -D $S/data -o '-p 55432 -k $S' -l $S/log start >/dev/null"
sleep 2
P="psql -h $S -p 55432 -U postgres -v ON_ERROR_STOP=1 -q"
$P -f "$S/auth_stub.sql"
for f in "$S"/2*.sql; do $P -f "$f" >/dev/null 2>&1; done
psql -h "$S" -p 55432 -U postgres -q -f "$S/rls_test.sql"
su postgres -c "$B/pg_ctl -D $S/data stop -m fast" >/dev/null
