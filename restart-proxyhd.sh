#!/usr/bin/env bash
# Parar cualquier proceso de ProxyHD (y ffmpeg hijos) cuyo cwd sea el standalone.
for p in /proc/[0-9]*; do
  pid="${p#/proc/}"
  cwd="$(readlink "$p/cwd" 2>/dev/null || true)"
  case "$cwd" in /home/ericsf/proxyhd/.next/standalone*) ;; *) continue ;; esac
  cmd="$(tr '\0' ' ' < "$p/cmdline" 2>/dev/null || true)"
  case "$cmd" in
    *next-server*|*standalone/server.js*|*ffmpeg*) kill "$pid" 2>/dev/null || true ;;
  esac
done
sleep 1
# Al reiniciar no hay trabajos activos: limpiar restos temporales.
rm -rf /srv/webproxy-data/data/proxyhd/stored/.tmp
/home/ericsf/proxyhd/ensure-proxyhd.sh
