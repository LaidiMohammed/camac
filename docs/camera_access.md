# Accès caméra de laboratoire — CAMAC

> **Périmètre légal et technique — non négociable**
>
> Ce module se connecte à **une** caméra ONVIF dont vous connaissez déjà
> l'adresse IP, avec **vos** identifiants. Il est conçu pour un **laboratoire
> isolé** (caméras que vous possédez, caméras virtuelles).
>
> - Aucun scan réseau, aucune découverte d'appareils tiers.
> - Aucun test d'identifiants par défaut sur des caméras qui ne vous
>   appartiennent pas.
> - Aucun contournement de journalisation ou de détection.
>
> En France, accéder sans autorisation à un système de traitement automatisé
> de données est un délit (art. 323-1 du Code pénal). Les flux vidéo de
> personnes relèvent du RGPD. Ce module n'a pas vocation à traiter des
> appareils tiers.

## Installation

```bash
pip install -r requirements-lab.txt
```

Dépendances : `rtsp-backchannel` (SOAP ONVIF), `opencv-python` (flux RTSP),
`requests`, `pytest`. Note : la version publiée de `rtsp-backchannel` est
0.5.x ; la borne `<0.3` du cahier des charges initial n'existe pas sur PyPI.

## Utilisation CLI

```bash
python -m camac.camera_access_cli \
    --host 192.168.1.100 --port 80 \
    --user admin --password 'monmdp' \
    --action discover
```

Actions :

| Action      | Description                                        |
|-------------|----------------------------------------------------|
| `discover`  | Liste les profils ONVIF et URLs RTSP               |
| `test-rtsp` | Teste l'ouverture du 1er flux trouvé               |
| `fallback`  | Teste les gabarits RTSP manuels (voir tableau)     |
| `live`      | Affiche le flux dans une fenêtre OpenCV (`q` pour quitter) |

Exemple de sortie `discover` :

```
[1] profil=mainStream
    uri=rtsp://192.168.1.100:554/Streaming/Channels/101
    encoding=None resolution=None
```

Note : les URLs retournées ne contiennent **pas** les identifiants. Elles
sont injectées (percent-encodées) uniquement au moment de l'ouverture du
flux ou des tests ; les logs masquent systématiquement les identifiants.
`encoding` / `resolution` ne sont pas exposés par `rtsp-backchannel`
(vaudraient `null`) — utiliser ONVIF `GetVideoEncoderConfiguration` si
c'est strictement nécessaire.

## URLs RTSP par marque (fallback)

| Marque                 | URL                                                        |
|------------------------|------------------------------------------------------------|
| Hikvision              | `rtsp://u:p@host:554/Streaming/Channels/101`               |
| Hikvision (sous-flux)  | `rtsp://u:p@host:554/Streaming/Channels/102`               |
| Dahua                  | `rtsp://u:p@host:554/cam/realmonitor?channel=1&subtype=0`  |
| Dahua (sous-flux)      | `rtsp://u:p@host:554/cam/realmonitor?channel=1&subtype=1`  |
| Axis                   | `rtsp://u:p@host:554/axis-media/media.amp`                 |
| ONVIF générique        | `rtsp://u:p@host:554/onvif1`                               |
| ONVIF générique        | `rtsp://u:p@host:554/onvif/profile1/media.smp`             |
| Générique              | `rtsp://u:p@host:554/live.sdp`                             |

Les identifiants sont percent-encodés automatiquement (`@` → `%40`,
`:` → `%3A`, `/` → `%2F`).

## Caméra virtuelle pour les tests (mediamtx + ffmpeg)

Procédure **vérifiée le 2026-11-14** sur cette machine (Windows, Python 3.12) :

```bash
# Binaires locaux (gitignorés dans /local/)
#  - mediamtx v1.21.3 (release GitHub bluenviron/mediamtx)
#  - ffmpeg via `pip install imageio-ffmpeg` (fournit imageio_ffmpeg.get_ffmpeg_exe())

# Terminal 1 : serveur RTSP + ONVIF virtuel
local/tools/mediamtx/mediamtx.exe
python camac/lab_fake_onvif.py          # fausse caméra ONVIF sur 127.0.0.1:8899

# Terminal 2 : publie un flux de test
python -c "import imageio_ffmpeg,subprocess;subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-re','-f','lavfi','-i','testsrc=size=640x480:rate=25','-f','rtsp','-rtsp_transport','tcp','rtsp://127.0.0.1:8554/live.sdp'])"
```

Puis :

```bash
# Découverte ONVIF de bout en bout (fausse caméra)
python -m camac.camera_access_cli --host 127.0.0.1 --port 8899 \
    --user lab --password labpass --action discover
# [1] profil=mainStream
#     uri=rtsp://127.0.0.1:8554/live.sdp

# Ouverture/test du flux RTSP réel
python -m camac.camera_access_cli --host 127.0.0.1 --port 8899 \
    --user lab --password labpass --action test-rtsp
# OK — rtsp://127.0.0.1:8554/live.sdp   (exit=0)

# Fallback sans ONVIF (gabarits manuels)
python -m camac.camera_access_cli --host 127.0.0.1 --port 80 \
    --user lab --password labpass --action fallback --rtsp-port 8554
# Gabarit fonctionnel : générique (live.sdp)
```

Validation mesurée : `open_stream()` a lu **229 frames en 10 s** (≈ 23 fps,
640x480) sans erreur via `cv2.VideoCapture`.

`camac/lab_fake_onvif.py` est un harnais de labo : il répond aux appels SOAP
ONVIF minimum et annonce `rtsp://127.0.0.1:8554/live.sdp`. Avec un vrai flux
`testsrc`, les 5 critères d'acceptation sont couvrants, sauf l'affichage
`live` interactif (à lancer à la main : `q` pour quitter).

## Dépannage — les 5 erreurs les plus fréquentes

| # | Symptôme | Signification / remède |
|---|----------|------------------------|
| 1 | `Connexion refusée` | Port fermé ou mauvais service. Vérifiez HTTP 80/8000 (ONVIF) vs RTSP 554, le pare-feu et l'IP. |
| 2 | `Authentification ONVIF échouée` | Compte ONVIF souvent distinct du compte web ; vérifier utilisateur/mot de passe et le droit « média ». |
| 3 | `Délai dépassé` | Caméra injoignable ou lente : réseau, routage, VLAN, timeout à augmenter (`--timeout`). |
| 4 | `Aucun profil média` | Le service ONVIF répond mais n'expose pas de flux (firmware incomplet ou compte limité). |
| 5 | `Réponse ONVIF invalide` | La caméra renvoie une page non-SOAP (port web au lieu de ONVIF, firmware buggé, HTTPS obligatoire). |

## Interface graphique

```bash
python -m camac.camera_access_gui
```

Découverte des flux, test RTSP et affichage direct, avec journal intégré ;
les appels réseau ne bloquent pas l'interface (threading). Fermeture du flux
avec `q`.

## Tests

```bash
pytest camac/tests -v
```

22 tests, tous mockés : aucune caméra réelle n'est contactée.

## Ce que ce module ne fait pas (par conception)

- Aucune découverte WS-Discovery / mDNS / SSDP sur réseau tiers.
- Aucun scan de ports, aucun test d'identifiants par défaut.
- Aucun contournement de journalisation ou de détection.
- Aucune modification du front Next.js.
