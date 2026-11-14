#!/usr/bin/env bash
# CAMAC — Cloudflare Quick Tunnel vers MediaMTX (HLS, HTTP uniquement).
# Usage : ./tunnel.sh [port]   (defaut : 8888)
# Prerequis : cloudflared https://github.com/cloudflare/cloudflared/releases
set -euo pipefail

PORT="${1:-8888}"

if ! command -v cloudflared >/dev/null 2>&1; then
  echo "cloudflared introuvable."
  echo "Installe-le depuis : https://github.com/cloudflare/cloudflared/releases"
  echo "(Windows : local/tools/cloudflared.exe fonctionne aussi :"
  echo "  cloudflared.exe tunnel --url http://localhost:${PORT})"
  exit 1
fi

echo "Ouverture d'un quick tunnel Cloudflare vers http://localhost:${PORT} ..."
echo "L'URL publique apparaitra ci-dessous (https://<nom>.trycloudflare.com)."
echo "Utilise ensuite : https://<nom>.trycloudflare.com/mystream/index.m3u8"
echo "comme NEXT_PUBLIC_HLS_URL (Vercel) ou dans le champ de la page /live."
echo "Ctrl+C pour fermer. Le tunnel quick est ephemere et non nominatif :"
echo "l'URL change a chaque lancement — toute personne qui l'a voit le flux."
exec cloudflared tunnel --url "http://localhost:${PORT}"
