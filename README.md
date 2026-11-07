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

## Déploiement

Vercel (Hobby, 0 €) — front statique, aucune base. Voir `../docs/SUITE.md` §5 dans le repo hub.

## Règles & limites (non négociables)

- Données **publiquement indexées ou fictives** uniquement — jamais d'accès, de scan, d'authentification ou d'interaction avec un appareil.
- Aucune capture/flux caméra réel, jamais.
- Données lab = étiquetées fictives partout où elles peuvent apparaître.
- Lighthouse : page dossier ≥ 90 ; carte ≥ 80 (coût des tuiles).
