"""Accès direct à une caméra ONVIF de laboratoire.

Ce module se connecte à UNE caméra dont on connaît déjà l'adresse IP,
avec des identifiants fournis par l'opérateur. Il ne découvre aucun
appareil sur le réseau, n'effectue aucun scan de ports et ne teste
aucun identifiant.

Périmètre strict : caméras de laboratoire que vous possédez, ou caméras
virtuelles (ex. flux RTSP généré par ffmpeg/mediamtx). Toute utilisation
en dehors de ce cadre est hors de propos pour ce module.

Stack : ``rtsp-backchannel`` pour les appels SOAP ONVIF (méthode
principale), ``opencv-python`` pour l'ouverture du flux RTSP.
Les imports lourds (``cv2``, ``rtsp_backchannel``) sont paresseux afin
de permettre les tests unitaires sans dépendances natives.
"""

from __future__ import annotations

import logging
import socket
import time
from dataclasses import dataclass
from typing import Any, Generator
from urllib.parse import quote, urlsplit, urlunsplit
from xml.etree import ElementTree

logger = logging.getLogger("camac.camera_access")

DEFAULT_TIMEOUT = 8.0
DEFAULT_RTSP_PORT = 554

# ---------------------------------------------------------------------------
# Exceptions
# ---------------------------------------------------------------------------


class CameraAccessError(Exception):
    """Erreur de base du module d'accès caméra."""


class ConnectionFailedError(CameraAccessError):
    """La caméra est injoignable (port fermé, mauvais hôte, pare-feu)."""


class AuthenticationFailedError(CameraAccessError):
    """Authentification ONVIF refusée par la caméra."""


class NoMediaProfilesError(CameraAccessError):
    """La caméra ne expose aucun profil média exploitable."""


class StreamTimeoutError(CameraAccessError):
    """La caméra n'a pas répondu dans le délai imparti."""


class StreamOpenError(CameraAccessError):
    """Le flux RTSP n'a pas pu être ouvert."""


# ---------------------------------------------------------------------------
# Diagnostics
# ---------------------------------------------------------------------------


def diagnose_error(exception: BaseException) -> str:
    """Traduit une exception technique en message utilisateur clair (FR).

    Ne révèle jamais d'identifiants ; inclut le type d'erreur d'origine
    pour faciliter le support.
    """
    message = str(exception).lower()

    if isinstance(exception, AuthenticationFailedError):
        return (
            "Authentification ONVIF échouée : vérifiez l'utilisateur et le "
            "mot de passe. Notez que le compte ONVIF est souvent distinct "
            "du compte web de la caméra."
        )
    if isinstance(exception, ConnectionFailedError):
        return (
            "Connexion impossible à la caméra : hôte injoignable, port fermé "
            "ou service ONVIF désactivé. Vérifiez l'IP, le port (HTTP 80 / "
            "8000 pour ONVIF) et le pare-feu."
        )
    if isinstance(exception, NoMediaProfilesError):
        return (
            "Aucun profil média trouvé : la caméra a répondu mais n'expose "
            "pas de flux vidéo ONVIF (firmware ONVIF incomplet ou compte "
            "sans droit média)."
        )
    if isinstance(exception, StreamTimeoutError) or isinstance(
        exception, TimeoutError
    ):
        return (
            "Délai dépassé : la caméra ne répond pas dans le temps imparti. "
            "Vérifiez l'adresse IP, le port, la connectivité réseau et que "
            "le service ONVIF/RTSP est activé."
        )
    if isinstance(exception, (ConnectionRefusedError, ConnectionResetError)):
        return (
            "Connexion refusée : le port est fermé ou aucun service n'écoute. "
            "Vérifiez le port (HTTP 80/8000 pour ONVIF, RTSP 554 pour le "
            "flux) et le pare-feu."
        )
    if isinstance(exception, socket.timeout):
        return (
            "Délai réseau dépassé : la caméra ne répond pas. Vérifiez la "
            "connectivité et augmentez le timeout si nécessaire."
        )
    if isinstance(exception, ElementTree.ParseError):
        return (
            "Réponse ONVIF invalide : la caméra a renvoyé un document non "
            "XML (page web d'attente, firmware ONVIF buggé ou endpoint "
            "incorrect)."
        )
    if "authentication failed" in message:
        return (
            "Authentification ONVIF échouée : vérifiez l'utilisateur et le "
            "mot de passe (compte ONVIF parfois distinct du compte web)."
        )
    if "no stream uri" in message:
        return (
            "La caméra a accepté la connexion mais ne retourne aucune URL "
            "de flux pour ce profil média."
        )
    if "deadline" in message or "timed out" in message or "timeout" in message:
        return (
            "Délai dépassé : la caméra ne répond pas dans le temps imparti. "
            "Vérifiez le réseau, le port et le pare-feu."
        )
    if isinstance(exception, OSError):
        return (
            f"Erreur réseau ({exception}) : hôte injoignable, port fermé ou "
            "pare-feu. Vérifiez l'IP, le port et la connectivité."
        )
    if isinstance(exception, ValueError):
        return (
            f"Paramètres invalides ({exception}) : vérifiez l'hôte, le port "
            "et le timeout fournis."
        )
    return f"Erreur inattendue ({type(exception).__name__} : {exception})."


# ---------------------------------------------------------------------------
# URL helpers
# ---------------------------------------------------------------------------


def encode_rtsp_credential(value: str) -> str:
    """Encode un identifiant/mot de passe pour insertion dans une URL RTSP."""
    return quote(value, safe="")


def inject_credentials(uri: str, user: str, password: str) -> str:
    """Retourne ``uri`` avec les identifiants injectés dans l'autorité.

    Les identifiants sont percent-encodés (``@`` → ``%40``, ``:`` → ``%3A``,
    ``/`` → ``%2F``). Si l'URL contient déjà une autorité utilisateur, elle
    est conservée telle quelle.
    """
    parts = urlsplit(uri)
    if "@" in parts.netloc:
        return uri
    credentials = (
        f"{encode_rtsp_credential(user)}:{encode_rtsp_credential(password)}"
    )
    return urlunsplit((parts.scheme, f"{credentials}@{parts.netloc}",
                       parts.path, parts.query, parts.fragment))


def redact_uri(uri: str) -> str:
    """Masque les identifiants d'une URL pour les logs (jamais de secret)."""
    parts = urlsplit(uri)
    if "@" in parts.netloc:
        host_part = parts.netloc.split("@", 1)[1]
        return urlunsplit((parts.scheme, f"***:***@{host_part}",
                           parts.path, parts.query, parts.fragment))
    return uri


# ---------------------------------------------------------------------------
# Fallback RTSP manuels (labo uniquement)
# ---------------------------------------------------------------------------

#: Gabarits d'URLs RTSP connus par marque/bon-usage générique.
#: ``{user}``, ``{password}``, ``{host}``, ``{port}`` sont substitués.
FALLBACK_RTSP_TEMPLATES: list[tuple[str, str]] = [
    ("Hikvision",
     "rtsp://{user}:{password}@{host}:{port}/Streaming/Channels/101"),
    ("Hikvision (sous-flux)",
     "rtsp://{user}:{password}@{host}:{port}/Streaming/Channels/102"),
    ("Dahua",
     "rtsp://{user}:{password}@{host}:{port}/cam/realmonitor?channel=1&subtype=0"),
    ("Dahua (sous-flux)",
     "rtsp://{user}:{password}@{host}:{port}/cam/realmonitor?channel=1&subtype=1"),
    ("Axis",
     "rtsp://{user}:{password}@{host}:{port}/axis-media/media.amp"),
    ("Axis (format moderne)",
     "rtsp://{user}:{password}@{host}:{port}/axis-media/media.amp?videocodec=h264"),
    ("ONVIF générique (profil 1)",
     "rtsp://{user}:{password}@{host}:{port}/onvif1"),
    ("ONVIF générique (stream)",
     "rtsp://{user}:{password}@{host}:{port}/onvif/profile1/media.smp"),
    ("générique (live.sdp)",
     "rtsp://{user}:{password}@{host}:{port}/live.sdp"),
]


# ---------------------------------------------------------------------------
# Accès caméra
# ---------------------------------------------------------------------------


@dataclass
class StreamInfo:
    """Informations sur un flux média ONVIF."""

    profile_name: str | None
    uri: str
    profile_token: str | None = None
    encoding: str | None = None
    resolution: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "profile_name": self.profile_name,
            "uri": self.uri,
            "encoding": self.encoding,
            "resolution": self.resolution,
        }


class CameraAccess:
    """Client ONVIF/RTSP direct pour une caméra de laboratoire.

    Args:
        host: Adresse IP ou nom d'hôte de la caméra (sans ``http://``).
        port: Port du service ONVIF de la caméra (80 par défaut).
        user: Utilisateur ONVIF.
        password: Mot de passe ONVIF.
        timeout: Délai maximal en secondes pour les appels réseau.
    """

    def __init__(
        self,
        host: str,
        port: int = 80,
        user: str = "",
        password: str = "",
        timeout: float = DEFAULT_TIMEOUT,
    ) -> None:
        if not host or not host.strip():
            raise ValueError("host ne doit pas être vide")
        if not 1 <= int(port) <= 65535:
            raise ValueError(f"port invalide : {port}")
        if timeout <= 0:
            raise ValueError("timeout doit être strictement positif")
        self.host = host.strip()
        self.port = int(port)
        self.user = user
        self.password = password
        self.timeout = float(timeout)

    # -- interne -----------------------------------------------------------

    def __repr__(self) -> str:  # ne jamais exposer le mot de passe
        return (
            f"{type(self).__name__}(host={self.host!r}, port={self.port}, "
            f"user={self.user!r}, password=***, timeout={self.timeout})"
        )

    def _device_urls(self) -> list[str] | None:
        """Construit les URLs candidates du service ONVIF Device."""
        if self.port in (80, 443, 8000):
            return None  # candidats par défaut de la librairie
        return [
            f"http://{self.host}:{self.port}/onvif/device_service",
            f"https://{self.host}:{self.port}/onvif/device_service",
        ]

    def _stream_url(self, uri: str) -> str:
        """Injecte les identifiants si l'URL n'en contient pas déjà."""
        if self.user and "@" not in urlsplit(uri).netloc:
            return inject_credentials(uri, self.user, self.password)
        return uri

    @staticmethod
    def _map_library_exception(exc: BaseException) -> CameraAccessError:
        """Traduit les exceptions de rtsp-backchannel en exceptions CAMAC."""
        message = str(exc).lower()
        if "authentication failed" in message:
            return AuthenticationFailedError(str(exc))
        if "connect failed" in message:
            return ConnectionFailedError(str(exc))
        if isinstance(exc, (TimeoutError, socket.timeout)) or "deadline" in message:
            return StreamTimeoutError(str(exc))
        if isinstance(exc, (ConnectionError, ConnectionRefusedError)):
            return ConnectionFailedError(str(exc))
        if isinstance(exc, OSError):
            return ConnectionFailedError(str(exc))
        return CameraAccessError(str(exc))

    # -- API publique --------------------------------------------------------

    def discover_streams(self) -> list[dict[str, Any]]:
        """Liste les flux ONVIF de la caméra.

        Returns:
            Liste de dicts ``{profile_name, uri, encoding, resolution}``.
            ``uri`` ne contient PAS les identifiants (ils sont injectés
            automatiquement par :meth:`test_rtsp`, :meth:`open_stream` et
            :meth:`try_fallback_rtsp`). ``encoding`` et ``resolution`` ne
            sont pas exposés par ``rtsp-backchannel`` et valent ``None``.

        Raises:
            AuthenticationFailedError: identifiants refusés.
            NoMediaProfilesError: aucun profil média retourné.
            StreamTimeoutError: délai dépassé.
            ConnectionFailedError: caméra injoignable.
        """
        try:
            from rtsp_backchannel import get_stream_uris
        except ImportError as exc:
            raise CameraAccessError(
                "La bibliothèque 'rtsp-backchannel' est manquante : "
                "pip install rtsp-backchannel"
            ) from exc

        logger.info("Connexion ONVIF à %s:%s …", self.host, self.port)
        try:
            entries = get_stream_uris(
                host=self.host if self.port in (80, 443, 8000)
                else f"{self.host}:{self.port}",
                user=self.user,
                password=self.password,
                device_urls=self._device_urls(),
                timeout=self.timeout,
            )
        except CameraAccessError:
            raise
        except Exception as exc:  # traduit vers les exceptions CAMAC
            mapped = self._map_library_exception(exc)
            logger.error("Échec ONVIF : %s", diagnose_error(mapped))
            raise mapped from exc

        if not entries:
            raise NoMediaProfilesError(
                f"La caméra {self.host}:{self.port} n'a retourné aucun "
                "profil média ONVIF."
            )

        streams = [
            StreamInfo(
                profile_name=entry.profile_name,
                uri=entry.uri,
                profile_token=entry.profile_token,
            ).to_dict()
            for entry in entries
        ]
        logger.info("%d flux ONVIF trouvé(s).", len(streams))
        return streams

    def test_rtsp(self, uri: str) -> bool:
        """Teste l'ouverture d'un flux RTSP (connexion courte).

        Returns:
            True si le flux s'ouvre et qu'une frame a été lue.
        """
        try:
            import cv2  # import paresseux
        except ImportError:
            logger.error("opencv-python manquant : pip install opencv-python")
            return False

        url = self._stream_url(uri)
        logger.info("Test RTSP de %s …", redact_uri(url))
        capture = None
        try:
            capture = cv2.VideoCapture(url)
            if not capture.isOpened():
                logger.warning("Flux RTSP non ouvrable : %s", redact_uri(url))
                return False
            ok, _frame = capture.read()
            if not ok:
                logger.warning("Flux ouvert mais aucune frame lue : %s",
                               redact_uri(url))
            return bool(ok)
        except Exception as exc:
            logger.warning("Échec du test RTSP (%s) : %s",
                           type(exc).__name__, diagnose_error(exc))
            return False
        finally:
            if capture is not None:
                capture.release()

    def open_stream(self, uri: str) -> Generator[Any, None, None]:
        """Génère les frames du flux RTSP (numpy ndarray via OpenCV).

        S'arrête quand le flux se coupe ou en cas d'erreur de lecture.
        Utiliser ``next()`` dans une boucle ; l'appelant est responsable
        de l'affichage et de la fermeture (capture libérée à la fin).

        Raises:
            StreamOpenError: si le flux ne peut pas être ouvert.
        """
        try:
            import cv2
        except ImportError as exc:
            raise StreamOpenError(
                "opencv-python est manquant : pip install opencv-python"
            ) from exc

        url = self._stream_url(uri)
        logger.info("Ouverture du flux %s …", redact_uri(url))
        capture = cv2.VideoCapture(url)
        if not capture.isOpened():
            capture.release()
            raise StreamOpenError(
                f"Flux RTSP non ouvrable : {redact_uri(url)}"
            )
        try:
            while True:
                ok, frame = capture.read()
                if not ok:
                    logger.info("Fin du flux RTSP (%s).", redact_uri(url))
                    break
                yield frame
        finally:
            capture.release()

    def try_fallback_rtsp(
        self,
        rtsp_port: int = DEFAULT_RTSP_PORT,
    ) -> dict[str, str] | None:
        """Teste les URLs RTSP manuelles connues (marques courantes).

        Returns:
            ``{"brand": …, "uri": …}`` pour la première URL qui fonctionne,
            ``None`` si aucune ne répond. ``uri`` inclut les identifiants
            percent-encodés (ne pas logger tel quel).
        """
        user = encode_rtsp_credential(self.user)
        password = encode_rtsp_credential(self.password)
        for brand, template in FALLBACK_RTSP_TEMPLATES:
            candidate = template.format(
                user=user,
                password=password,
                host=self.host,
                port=rtsp_port,
            )
            logger.info("Test du gabarit %s : %s", brand,
                       redact_uri(candidate))
            if self.test_rtsp(candidate):
                logger.info("Gabarit %s fonctionne.", brand)
                return {"brand": brand, "uri": candidate}
        logger.warning("Aucun gabarit RTSP manuel ne fonctionne.")
        return None

    def get_device_info(self) -> dict[str, Any]:
        """Retourne un résumé sans secret (utile pour les logs/rapports)."""
        return {
            "host": self.host,
            "port": self.port,
            "user": self.user,
            "timeout": self.timeout,
        }
