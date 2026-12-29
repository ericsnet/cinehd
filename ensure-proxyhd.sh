#!/usr/bin/env bash
for p in /proc/[0-9]*; do
  pid="${p#/proc/}"
  cwd="$(readlink "$p/cwd" 2>/dev/null || true)"
  case "$cwd" in /home/ericsf/proxyhd/.next/standalone*) ;; *) continue ;; esac
  cmd="$(tr '\0' ' ' < "$p/cmdline" 2>/dev/null || true)"
  case "$cmd" in
    *next-server*|*standalone/server.js*) exit 0 ;;
  esac
done
cd /home/ericsf/proxyhd
nohup setsid /home/ericsf/proxyhd/run-proxyhd.sh >> /home/ericsf/proxyhd/proxyhd.log 2>&1 < /dev/null &
