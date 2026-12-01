#!/bin/bash
# Daily backup of SubtitleParrot app (incl. .env), nginx vhost and systemd unit.
# Keeps newest 7 subs-*.tgz in /home/ubuntu/backups/auto; deletes nothing else.
set -euo pipefail
umask 077
DEST=/home/ubuntu/backups/auto
APP=/home/ubuntu/ceo/subs
STAMP=$(date +%Y%m%d)
OUT="$DEST/subs-$STAMP.tgz"
mkdir -p "$DEST"; chmod 700 "$DEST"
STAGE=$(mktemp -d /tmp/subs-bak.XXXXXX)
trap 'rm -rf "$STAGE"' EXIT
mkdir -p "$STAGE/extra"
# Consistent SQLite snapshot (live DB uses WAL)
if [ -f "$APP/data/subs.db" ]; then
  python3 - "$APP/data/subs.db" "$STAGE/extra/subs.db.snapshot" <<'PY'
import sqlite3, sys
src = sqlite3.connect(f"file:{sys.argv[1]}?mode=ro", uri=True)
dst = sqlite3.connect(sys.argv[2])
src.backup(dst); dst.close(); src.close()
PY
fi
cp /etc/nginx/conf.d/subtitleparrot.conf "$STAGE/extra/" 2>/dev/null || true
cp /etc/systemd/system/ceo-subs.service "$STAGE/extra/" 2>/dev/null || true
cp -r /etc/systemd/system/ceo-subs.service.d "$STAGE/extra/" 2>/dev/null || true
crontab -l > "$STAGE/extra/crontab-ubuntu.txt" 2>/dev/null || true
tar -czf "$OUT.tmp" \
  --exclude='node_modules' --exclude='.git' --exclude='.cache' --exclude='*.log' --exclude='tmp' \
  -C /home/ubuntu/ceo subs -C "$STAGE" extra
mv "$OUT.tmp" "$OUT"
chmod 600 "$OUT"
# Retention: keep newest 7, only matching files in $DEST
ls -1t "$DEST"/subs-[0-9]*.tgz 2>/dev/null | tail -n +8 | while read -r f; do rm -f -- "$f"; done
echo "$(date '+%F %T %Z') OK $OUT $(du -h "$OUT" | cut -f1)"
