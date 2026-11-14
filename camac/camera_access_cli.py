"""CLI CAMAC pour tester l'accès caméra sans interface graphique.

Exemples::

    python -m camac.camera_access_cli \\
        --host 192.168.1.100 --port 80 \\
        --user admin --password 'monmdp' \\
        --action discover

Actions : ``discover``, ``test-rtsp``, ``fallback``, ``live``.

Périmètre labo uniquement : uniquement des caméras que vous possédez.
"""

from __future__ import annotations

import argparse
import logging
import sys

from camac.camera_access import CameraAccess, diagnose_error


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Accès direct à une caméra ONVIF de laboratoire "
            "(aucune découverte réseau)."
        )
    )
    parser.add_argument("--host", required=True,
                        help="IP ou nom d'hôte de la caméra")
    parser.add_argument("--port", type=int, default=80,
                        help="Port du service ONVIF (défaut : 80)")
    parser.add_argument("--user", required=True, help="Utilisateur ONVIF")
    parser.add_argument("--password", required=True,
                        help="Mot de passe ONVIF")
    parser.add_argument("--timeout", type=float, default=8.0,
                        help="Timeout réseau en secondes (défaut : 8)")
    parser.add_argument(
        "--action",
        required=True,
        choices=["discover", "test-rtsp", "fallback", "live"],
        help=(
            "discover : liste les profils ; "
            "test-rtsp : teste la 1re URL trouvée ; "
            "fallback : teste les URLs RTSP manuelles ; "
            "live : affiche le flux (q pour quitter)"
        ),
    )
    parser.add_argument("--rtsp-port", type=int, default=554,
                        help="Port RTSP pour l'action fallback (défaut : 554)")
    return parser


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )
    parser = _build_parser()
    args = parser.parse_args(argv)

    access = CameraAccess(
        host=args.host,
        port=args.port,
        user=args.user,
        password=args.password,
        timeout=args.timeout,
    )

    try:
        if args.action == "discover":
            streams = access.discover_streams()
            if not streams:
                print("Aucun flux trouvé.")
                return 1
            for index, stream in enumerate(streams, start=1):
                print(f"[{index}] profil={stream['profile_name']}")
                print(f"    uri={stream['uri']}")
                print(f"    encoding={stream['encoding']} "
                      f"resolution={stream['resolution']}")
            return 0

        if args.action == "test-rtsp":
            streams = access.discover_streams()
            if not streams:
                print("Aucun flux à tester.")
                return 1
            uri = streams[0]["uri"]
            ok = access.test_rtsp(uri)
            print(f"{'OK' if ok else 'ÉCHEC'} — {uri}")
            return 0 if ok else 1

        if args.action == "fallback":
            result = access.try_fallback_rtsp(rtsp_port=args.rtsp_port)
            if result is None:
                print("Aucun gabarit RTSP manuel n'a fonctionné.")
                return 1
            print(f"Gabarit fonctionnel : {result['brand']}")
            print(f"uri={result['uri']}")
            return 0

        if args.action == "live":
            try:
                import cv2  # noqa: F401 — affichage fenêtre
            except ImportError:
                print("opencv-python est manquant : pip install opencv-python",
                      file=sys.stderr)
                return 2
            streams = access.discover_streams()
            if not streams:
                print("Aucun flux à afficher.")
                return 1
            uri = streams[0]["uri"]
            print(f"Affichage de : {uri}  (appuyez sur 'q' pour quitter)")
            try:
                for frame in access.open_stream(uri):
                    cv2.imshow("CAMAC - lab stream", frame)
                    if cv2.waitKey(1) & 0xFF == ord("q"):
                        break
            except Exception as exc:
                print(f"Erreur : {diagnose_error(exc)}", file=sys.stderr)
                return 1
            finally:
                cv2.destroyAllWindows()
            return 0

    except Exception as exc:  # diagnostic FR, jamais de stacktrace crue
        print(f"Erreur : {diagnose_error(exc)}", file=sys.stderr)
        return 1

    parser.error("Action inconnue")  # pragma: no cover - argparse gère
    return 2


if __name__ == "__main__":
    sys.exit(main())
