#!/bin/sh
# Run every replay test against this project (needs Python Playwright and Google Chrome). Usage: sh run_all.sh
cd "$(dirname "$0")"
for t in det feat ui robust live race race2 backup sound new follow settings2; do echo "== $t"; python3 t_$t.py 2>&1 | grep -v agent-proxy | grep -E "PASS|FAIL| / |^[a-z]+ [0-9]|pageerror|Traceback" | awk '/divergedAt/ && $1!="PASS" && $1!="FAIL" {print (($0 ~ /.ok.: True/ && $0 ~ /.badSeeks.: 0/ && $0 ~ /.endOk.: True/)?"PASS":"FAIL")" mode "$1" (score "$2")"; next} {print substr($0,1,200)}'; done
