#!/bin/sh
# Sao lưu database mỗi ngày một lần, giữ 14 ngày.
set -u
dir="${BACKUP_DIR:-/backups}"

while true; do
  file="$dir/$(date +%Y-%m-%d_%H%M).dump"
  # Ghi ra tên tạm trước, để file .dump luôn là bản sao lưu đã xong.
  if pg_dump --format=custom --file="$file.tmp" && mv "$file.tmp" "$file"; then
    echo "Đã sao lưu $file"
    # Chỉ xóa bản cũ khi bản mới đã thành công.
    find "$dir" -name '*.dump' -mtime +14 -delete
  else
    echo "SAO LƯU THẤT BẠI" >&2
    rm -f "$file.tmp"
  fi
  sleep 86400
done
