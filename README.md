> Raccourci : **https://camac-app.vercel.app** (alias de production)

> Repo : `LaidiMohammed/camac` (repo privé ; ex-`atlas-suite`) — module C de la Security Suite.
> La marque produit reste **CAMAC** (wordmark, copy) : `camac` est le nom du repo/projet/dossier.

# CAMAC — cartographie OSINT de caméras IP exposées

*Module C de la Security Suite — dossier &amp; carte, pas un tableau de bord de surveillance.*

Camac carte ce qui est **déjà publiquement indexé** (ou un dataset fictif de lab).
Aucun appareil n'est interrogé, testé, accédé ou interagi. Aucune image ni flux réel de caméra n'est affiché.

## Ce que c'est

- Carte légère (Leaflet + tuiles **Carto Positron** / OpenStreetMap, 0 compte, 0 clé) avec **graticule** toujours visible.
- Pins **typographiques** : un chiffre serif dans un cercle, coloré par statut (`open` / `weak` / `secured`) — jamais un « glow ».
- Panneau latéral éditorial (380px) : filtres (lieu, appareil, statut), compteurs, **dossier caméra** (ID, coordonnées mono, ligne de statut ●/◐/○, note méthodo), export **Markdown** par dossier.
- Note légale **permanente** dans le panneau + bandeau « What this map is » en haut de page (OSINT / légalité / méthode).
- Liste accessible sous la carte (équivalent clavier de la carte) : Tab → Enter ouvre le dossier, Esc efface.

## Dataset

`data/lab-cameras.json` — **140 entrées fictives** : 30 France (Paris, Lyon, Marseille, Lille, Nantes, Toulouse) + **110 Algérie** (Oran 48 en détail par quartier, Alger 20, Constantine 12, Annaba, Béjaïa, Blida, Sétif, Tlemcen). Filtrable par pays (All / Algeria / France), par ville, appareil et statut ; recherche libre sur l'index (`/` pour focuser, `GO` pour géocoder un lieu réel).
IPs en plages de documentation RFC 5737 (`192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24`) — **non routables**, aucun appareil réel n'existe à ces coordonnées.

Champs : `id, city, district, lat, lng, ip, port, device, status, indexedAt, source, country`.

**Source Shodan (optionnelle)** : une clé free tier pourra alimenter `source: "shodan"` avec indexation datée — jamais activée par défaut, jamais de scraping. Insecam : exclu (ToS + légalité).

## Stack

Next.js 15 (App Router) · TypeScript strict · Tailwind v4 · Leaflet (import dynamique, `ssr: false`) · Fraunces · General Sans (Fontshare) · JetBrains Mono.

## Démarrage

```bash
npm install
npm run dev     # http://localhost:3000
npm run build   # production statique
```

## Affichage live depuis Vercel (flux labo uniquement)

Architecture : `[Caméra/ffmpeg labo] --RTSP--> [MediaMTX] --HLS--> [Cloudflare Quick Tunnel] --> [Vercel /live]`
Vercel n'a accès ni aux réseaux locaux ni au RTSP (TCP) — le flux est exposé en **HLS (HTTP)**, compatible navigateurs et tunnels. Portée : caméra de laboratoire que vous contrôlez.

```bash
# 1. MediaMTX — binaire local (local/tools/mediamtx/mediamtx.exe) ou Docker
docker compose up -d          # ou :
local/tools/mediamtx/mediamtx.exe config/mediamtx.yml

# 2. Publier un flux de test (mire colorée, H.264 — requis par HLS)
ffmpeg -re -f lavfi -i testsrc=size=640x480:rate=25 \
  -c:v libx264 -preset ultrafast -tune zerolatency -g 50 \
  -f rtsp -rtsp_transport tcp rtsp://127.0.0.1:8554/mystream

# Pour une vraie caméra de labo, publier son flux RTSP à la place, par exemple :
#   rtsp://<ip-camera>:554/Streaming/Channels/101  (identifiants percent-encodés)
# …ou laisser MediaMTX la tirer (voir config/mediamtx.yml, clé `source`).

# 3. Exposer HLS via un tunnel Cloudflare (HTTP uniquement)
./tunnel.sh                   # ou : local/tools/cloudflared.exe tunnel --url http://localhost:8888
# → imprime https://<nom>.trycloudflare.com

# 4. Vercel — injecter l'URL publique (bake au build) puis redéployer
echo "https://<nom>.trycloudflare.com/mystream/index.m3u8" | vercel env add NEXT_PUBLIC_HLS_URL production
vercel deploy --prod --yes
# (réassigner les alias aux nouveaux déploiements : camac-app.vercel.app & co.)
```

- Page : **`/live`** — lecteur HLS (hls.js, fallback natif Safari/iOS), champ de saisie pour une URL `.m3u8` si l'env n'est pas définie, message d'erreur clair si le flux est indisponible.
- Rappel : l'URL d'un quick tunnel meurt avec le processus — redéployer avec la nouvelle variable ou utiliser le champ de saisie. Flux sécurisé par HLS n'existe pas : fermer le tunnel (Ctrl+C) après la démo.
- Limitations : latence HLS ~2–10 s (pas du temps réel strict) ; le codec HLS doit être H.264/H.265/VP9/AV1 (un `testsrc` par défaut en MPEG-4 Part 2 serait **refusé** — coder `-c:v libx264`).
- Le module Python `camac/camera_access.py` n'est **jamais** impliqué (labo local, inchangé).
- Le flux est muet dans la balise `<video>` (autoplay) ; l'utilisateur peut démuter.

## Déploiement

Vercel (Hobby, 0 €) — front statique, aucune base. Voir `../docs/SUITE.md` §5 dans le repo hub.

## Règles & limites (non négociables)

- Données **publiquement indexées ou fictives** uniquement — jamais d'accès, de scan, d'authentification ou d'interaction avec un appareil.
- Aucune capture/flux caméra réel, jamais.
- Données lab = étiquetées fictives partout où elles peuvent apparaître.
- Lighthouse : page dossier ≥ 90 ; carte ≥ 80 (coût des tuiles).
