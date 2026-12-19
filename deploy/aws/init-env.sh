#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")"
if [[ -e .env ]]; then
  echo 'Đã có .env, giữ nguyên.'
  exit 0
fi
umask 077
set -o noclobber
{
  printf 'MYSQL_ROOT_PASSWORD=%s\n' "$(openssl rand -hex 32)"
  printf 'DB_PASSWORD=%s\n' "$(openssl rand -hex 32)"
  printf 'REDIS_PASSWORD=%s\n' "$(openssl rand -hex 32)"
  printf 'MONGO_PASSWORD=%s\n' "$(openssl rand -hex 32)"
} > .env
echo 'Đã tạo .env với mật khẩu ngẫu nhiên.'
