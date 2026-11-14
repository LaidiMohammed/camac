"""Fausse caméra ONVIF locale pour valider le module camac en labo.

Répond aux appels SOAP ONVIF minimum (GetSystemDateAndTime, GetDeviceInformation,
GetCapabilities, GetProfiles, GetStreamUri) et annonce un flux RTSP réel
(publié sur 127.0.0.1:8554/live.sdp par ffmpeg + mediamtx).

Usage : python local/fake_onvif.py
"""

from __future__ import annotations

import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST, PORT = "127.0.0.1", 8899
MEDIA_XADDR = f"http://{HOST}:{PORT}/onvif/media_service"
STREAM_URI = "rtsp://127.0.0.1:8554/live.sdp"

SOAP11 = "http://schemas.xmlsoap.org/soap/envelope/"
DEVICE = "http://www.onvif.org/ver10/device/wsdl"
MEDIA = "http://www.onvif.org/ver10/media/wsdl"


def envelope(body: str) -> bytes:
    return (
        f'<s:Envelope xmlns:s="{SOAP11}"><s:Body>{body}</s:Body></s:Envelope>'
    ).encode("utf-8")


def handle_soap(body: str) -> bytes:
    now = datetime.datetime.now(datetime.timezone.utc)
    if "GetSystemDateAndTime" in body:
        return envelope(
            f'<GetSystemDateAndTimeResponse xmlns="{DEVICE}">'
            "<SystemDateAndTime><UTCDateTime><Time>"
            f"<Hour>{now.hour}</Hour><Minute>{now.minute}</Minute>"
            f"<Second>{now.second}</Second></Time><Date>"
            f"<Year>{now.year}</Year><Month>{now.month}</Month>"
            f"<Day>{now.day}</Day></Date>"
            "</UTCDateTime></SystemDateAndTime>"
            "</GetSystemDateAndTimeResponse>"
        )
    if "GetDeviceInformation" in body:
        return envelope(
            f'<GetDeviceInformationResponse xmlns="{DEVICE}">'
            "<Manufacturer>CAMAC Lab</Manufacturer>"
            "<Model>VirtualCam 1.0</Model>"
            "<FirmwareVersion>1.0.0</FirmwareVersion>"
            "<SerialNumber>LAB-0001</SerialNumber>"
            "</GetDeviceInformationResponse>"
        )
    if "GetCapabilities" in body:
        return envelope(
            f'<GetCapabilitiesResponse xmlns="{DEVICE}">'
            f"<Capabilities><Media><XAddr>{MEDIA_XADDR}</XAddr></Media>"
            "</Capabilities></GetCapabilitiesResponse>"
        )
    if "GetProfiles" in body:
        return envelope(
            f'<GetProfilesResponse xmlns="{MEDIA}">'
            '<Profiles token="profile1">'
            "<Name>mainStream</Name>"
            '<VideoEncoderConfiguration token="vec1">'
            "<Encoding>H264</Encoding>"
            "<Resolution><Width>640</Width><Height>480</Height></Resolution>"
            "</VideoEncoderConfiguration>"
            "</Profiles></GetProfilesResponse>"
        )
    if "GetStreamUri" in body:
        return envelope(
            f'<GetStreamUriResponse xmlns="{MEDIA}">'
            f"<MediaUri><Uri>{STREAM_URI}</Uri></MediaUri>"
            "</GetStreamUriResponse>"
        )
    return envelope(
        f'<s:Fault xmlns="{SOAP11}"><s:Reason>Unsupported</s:Reason></s:Fault>'
    )


class Handler(BaseHTTPRequestHandler):
    def do_POST(self) -> None:
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length).decode("utf-8", errors="replace")
        payload = handle_soap(body)
        self.send_response(200)
        self.send_header("Content-Type", "application/soap+xml")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, fmt: str, *args) -> None:  # silence noisy logs
        pass


if __name__ == "__main__":
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"Fake ONVIF device on http://{HOST}:{PORT}/onvif/device_service")
    server.serve_forever()
