#!/bin/sh
# Logs root disk usage; marks ALERT when >= 90%
USE=$(df --output=pcent / | tail -1 | tr -dc 0-9)
TS=$(date "+%Y-%m-%d %H:%M:%S %Z")
if [ "$USE" -ge 90 ]; then echo "$TS ALERT disk / at ${USE}%" >> /home/ubuntu/disk-alert.log; logger -t disk-check "ALERT disk / at ${USE}%"; fi
echo "$TS disk / at ${USE}%" > /home/ubuntu/disk-last.txt
