#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")"
if [[ -e backend.env ]]; then
  echo 'Đã có backend.env, giữ nguyên.'
  exit 0
fi
umask 077
set -o noclobber
{
  printf 'JWT_SECRET=%s\n' "$(openssl rand -hex 32)"
  cat backend.env.example
} > backend.env
echo 'Đã tạo backend.env.'
