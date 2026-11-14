"""Tests unitaires du module camac.camera_access.

Aucun test ne contacte une vraie caméra : tout ce qui fait du réseau
ou de l'UI est mocké.
"""

from __future__ import annotations

import socket
from unittest import mock

import pytest

from camac import camera_access
from camac.camera_access import (
    AuthenticationFailedError,
    CameraAccess,
    CameraAccessError,
    ConnectionFailedError,
    FALLBACK_RTSP_TEMPLATES,
    NoMediaProfilesError,
    StreamTimeoutError,
    diagnose_error,
    encode_rtsp_credential,
    inject_credentials,
    redact_uri,
)


# ---------------------------------------------------------------------------
# Encodage des identifiants dans l'URL RTSP
# ---------------------------------------------------------------------------


def test_encode_rtsp_credential_percent_encodes_specials():
    assert encode_rtsp_credential("p@ss:w/rd?&=") == "p%40ss%3Aw%2Frd%3F%26%3D"


def test_inject_credentials_encodes_password():
    uri = "rtsp://cam.local:554/Streaming/Channels/101"
    result = inject_credentials(uri, "admin@corp", "p@ss:w/rd")
    assert result == (
        "rtsp://admin%40corp:p%40ss%3Aw%2Frd"
        "@cam.local:554/Streaming/Channels/101"
    )


def test_inject_credentials_keeps_existing_authority():
    uri = "rtsp://already:creds@cam.local/path"
    assert inject_credentials(uri, "x", "y") == uri


def test_redact_uri_hides_credentials():
    uri = inject_credentials(
        "rtsp://cam.local/path", "admin", "supersecret")
    redacted = redact_uri(uri)
    assert "supersecret" not in redacted
    assert "***:***@cam.local" in redacted


# ---------------------------------------------------------------------------
# diagnose_error : mapping exception -> message FR
# ---------------------------------------------------------------------------


def test_diagnose_error_authentication():
    exc = AuthenticationFailedError("ONVIF authentication failed")
    assert "Authentification ONVIF échouée" in diagnose_error(exc)


def test_diagnose_error_authentication_from_library_message():
    exc = RuntimeError("ONVIF authentication failed")
    assert "Authentification ONVIF échouée" in diagnose_error(exc)


def test_diagnose_error_timeout():
    assert "Délai" in diagnose_error(StreamTimeoutError("deadline exceeded"))
    assert "Délai" in diagnose_error(TimeoutError("timed out"))
    assert "Délai" in diagnose_error(socket.timeout("timed out"))


def test_diagnose_error_connection_refused():
    message = diagnose_error(ConnectionRefusedError(111, "refused"))
    assert "Connexion refusée" in message


def test_diagnose_error_no_profiles():
    assert "profil" in diagnose_error(NoMediaProfilesError("aucun")).lower()


def test_diagnose_error_generic_oserror():
    assert "Erreur réseau" in diagnose_error(OSError("network unreachable"))


def test_diagnose_error_unknown_exception_still_mentions_type():
    message = diagnose_error(RuntimeError("weird"))
    assert "RuntimeError" in message


# ---------------------------------------------------------------------------
# discover_streams : comportement mocké
# ---------------------------------------------------------------------------


def _fake_entry(profile_name: str, uri: str):
    return mock.Mock(profile_name=profile_name, uri=uri,
                     profile_token="token-" + profile_name)


def test_discover_streams_maps_results(monkeypatch):
    fake = mock.patch("rtsp_backchannel.get_stream_uris")
    with fake as get_stream_uris:
        get_stream_uris.return_value = [
            _fake_entry("main", "rtsp://cam/101"),
            _fake_entry("sub", "rtsp://cam/102"),
        ]
        access = CameraAccess("192.0.2.10", 80, "admin", "secret")
        streams = access.discover_streams()
    assert [s["profile_name"] for s in streams] == ["main", "sub"]
    assert streams[0]["encoding"] is None
    assert streams[0]["resolution"] is None


def test_discover_streams_raises_no_profiles_when_empty(monkeypatch):
    fake = mock.patch("rtsp_backchannel.get_stream_uris")
    with fake as get_stream_uris:
        get_stream_uris.return_value = []
        access = CameraAccess("192.0.2.10", 80, "admin", "secret")
        with pytest.raises(NoMediaProfilesError):
            access.discover_streams()


def test_discover_streams_maps_library_auth_error(monkeypatch):
    fake = mock.patch("rtsp_backchannel.get_stream_uris")
    with fake as get_stream_uris:
        get_stream_uris.side_effect = RuntimeError(
            "ONVIF authentication failed")
        access = CameraAccess("192.0.2.10", 80, "admin", "secret")
        with pytest.raises(AuthenticationFailedError):
            access.discover_streams()


def test_discover_streams_maps_library_timeout(monkeypatch):
    fake = mock.patch("rtsp_backchannel.get_stream_uris")
    with fake as get_stream_uris:
        get_stream_uris.side_effect = TimeoutError(
            "ONVIF SOAP deadline exceeded")
        access = CameraAccess("192.0.2.10", 80, "admin", "secret")
        with pytest.raises(StreamTimeoutError):
            access.discover_streams()


def test_discover_streams_maps_library_oserror(monkeypatch):
    fake = mock.patch("rtsp_backchannel.get_stream_uris")
    with fake as get_stream_uris:
        get_stream_uris.side_effect = OSError("network unreachable")
        access = CameraAccess("192.0.2.10", 80, "admin", "secret")
        with pytest.raises(ConnectionFailedError):
            access.discover_streams()


# ---------------------------------------------------------------------------
# try_fallback_rtsp : comportement mocké
# ---------------------------------------------------------------------------


def test_fallback_returns_none_when_all_templates_fail():
    access = CameraAccess("192.0.2.10", 80, "admin", "secret")
    with mock.patch.object(CameraAccess, "test_rtsp",
                           return_value=False) as test_rtsp:
        assert access.try_fallback_rtsp() is None
    assert test_rtsp.call_count == len(FALLBACK_RTSP_TEMPLATES)


def test_fallback_returns_first_working_template():
    access = CameraAccess("192.0.2.10", 80, "admin", "secret")

    def fake_test(uri: str) -> bool:
        return "axis-media" in uri

    with mock.patch.object(CameraAccess, "test_rtsp",
                           side_effect=fake_test):
        result = access.try_fallback_rtsp()
    assert result is not None
    assert result["brand"] == "Axis"
    assert "axis-media" in result["uri"]


# ---------------------------------------------------------------------------
# Validation de la configuration
# ---------------------------------------------------------------------------


def test_camera_access_rejects_empty_host():
    with pytest.raises(ValueError):
        CameraAccess("", 80, "admin", "secret")


def test_camera_access_rejects_invalid_port():
    with pytest.raises(ValueError):
        CameraAccess("192.0.2.10", 70000, "admin", "secret")


def test_camera_access_rejects_non_positive_timeout():
    with pytest.raises(ValueError):
        CameraAccess("192.0.2.10", 80, "admin", "secret", timeout=0)


def test_repr_never_contains_password():
    access = CameraAccess("192.0.2.10", 80, "admin", "supersecret")
    assert "supersecret" not in repr(access)
