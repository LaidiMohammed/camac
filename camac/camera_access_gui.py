"""CAMAC — petite interface Tkinter pour l'accès caméra de laboratoire.

Périmètre labo uniquement : uniquement des caméras que vous possédez.
La connexion ne bloque jamais l'interface (threading + file de messages).
Fermeture de la fenêtre OpenCV avec la touche 'q'.
"""

from __future__ import annotations

import logging
import queue
import threading
import tkinter as tk
from tkinter import scrolledtext, ttk

from camac.camera_access import CameraAccess, diagnose_error

logger = logging.getLogger("camac.camera_access_gui")


class CameraAccessGui(tk.Tk):
    def __init__(self) -> None:
        super().__init__()
        self.title("CAMAC — Accès caméra (labo)")
        self.geometry("720x520")
        self.resizable(True, True)

        self._messages: queue.Queue[tuple[str, str]] = queue.Queue()
        self._streams: list[dict] = []
        self._busy = False

        form = ttk.Frame(self, padding=10)
        form.pack(fill=tk.X)

        self.host_var = tk.StringVar()
        self.port_var = tk.StringVar(value="80")
        self.user_var = tk.StringVar()
        self.password_var = tk.StringVar()
        self.timeout_var = tk.StringVar(value="8")

        fields = [
            ("IP / hôte", self.host_var, False),
            ("Port ONVIF", self.port_var, False),
            ("Utilisateur", self.user_var, False),
            ("Mot de passe", self.password_var, True),
            ("Timeout (s)", self.timeout_var, False),
        ]
        for row, (label, variable, secret) in enumerate(fields):
            ttk.Label(form, text=label).grid(row=row, column=0,
                                             sticky=tk.W, pady=2)
            entry = ttk.Entry(form, textvariable=variable,
                              show="*" if secret else "", width=40)
            entry.grid(row=row, column=1, sticky=tk.EW, pady=2, padx=6)
        form.columnconfigure(1, weight=1)

        buttons = ttk.Frame(self, padding=(10, 0))
        buttons.pack(fill=tk.X)
        self.discover_btn = ttk.Button(
            buttons, text="Découvrir les flux",
            command=self._on_discover)
        self.discover_btn.pack(side=tk.LEFT)
        self.test_btn = ttk.Button(
            buttons, text="Tester", command=self._on_test, state=tk.DISABLED)
        self.test_btn.pack(side=tk.LEFT, padx=6)
        self.live_btn = ttk.Button(
            buttons, text="Afficher en direct",
            command=self._on_live, state=tk.DISABLED)
        self.live_btn.pack(side=tk.LEFT)

        self.profile_var = tk.StringVar(value="— aucun profil chargé —")
        ttk.Label(self, textvariable=self.profile_var,
                  padding=(10, 4)).pack(anchor=tk.W)

        ttk.Label(self, text="Journal",
                  padding=(10, 4)).pack(anchor=tk.W)
        self.log = scrolledtext.ScrolledText(
            self, height=14, state=tk.DISABLED, wrap=tk.WORD)
        self.log.pack(fill=tk.BOTH, expand=True, padx=10, pady=(0, 10))

        self.after(100, self._poll_messages)

    # -- utilitaires ---------------------------------------------------------

    def _append_log(self, text: str) -> None:
        self.log.configure(state=tk.NORMAL)
        self.log.insert(tk.END, text + "\n")
        self.log.see(tk.END)
        self.log.configure(state=tk.DISABLED)

    def _post(self, level: str, text: str) -> None:
        self._messages.put((level, text))

    def _poll_messages(self) -> None:
        try:
            while True:
                level, text = self._messages.get_nowait()
                self._append_log(f"[{level}] {text}")
        except queue.Empty:
            pass
        self.after(100, self._poll_messages)

    def _set_busy(self, busy: bool) -> None:
        self._busy = busy
        state = tk.DISABLED if busy else tk.NORMAL
        self.discover_btn.configure(state=state)
        ready = tk.DISABLED if (busy or not self._streams) else tk.NORMAL
        self.test_btn.configure(state=ready)
        self.live_btn.configure(state=ready)

    def _make_access(self) -> CameraAccess | None:
        try:
            return CameraAccess(
                host=self.host_var.get().strip(),
                port=int(self.port_var.get()),
                user=self.user_var.get(),
                password=self.password_var.get(),
                timeout=float(self.timeout_var.get()),
            )
        except ValueError as exc:
            self._post("ERREUR", f"Paramètres invalides : {exc}")
            return None

    # -- actions ---------------------------------------------------------------

    def _on_discover(self) -> None:
        if self._busy:
            return
        access = self._make_access()
        if access is None:
            return
        self.profile_var.set("Recherche des flux…")
        self._set_busy(True)

        def worker() -> None:
            try:
                streams = access.discover_streams()
            except Exception as exc:
                self._post("ERREUR", diagnose_error(exc))
                self.profile_var.set("Échec de la découverte")
            else:
                self._streams = streams
                self._post("OK", f"{len(streams)} flux trouvé(s).")
                if streams:
                    first = streams[0]
                    self.profile_var.set(
                        f"Profils : {', '.join(str(s['profile_name'])
                                               for s in streams)}")
                    self._post("INFO", f"URI (1er profil) : {first['uri']}")
                else:
                    self.profile_var.set("Aucun flux")
            finally:
                self._set_busy(False)

        threading.Thread(target=worker, daemon=True).start()

    def _selected_uri(self) -> str | None:
        if not self._streams:
            return None
        return self._streams[0]["uri"]

    def _on_test(self) -> None:
        if self._busy:
            return
        access = self._make_access()
        uri = self._selected_uri()
        if access is None or uri is None:
            return
        self._set_busy(True)

        def worker() -> None:
            try:
                ok = access.test_rtsp(uri)
            except Exception as exc:
                self._post("ERREUR", diagnose_error(exc))
            else:
                self._post("OK" if ok else "ÉCHEC",
                           f"Test RTSP : {'OK' if ok else 'échec'}")
            finally:
                self._set_busy(False)

        threading.Thread(target=worker, daemon=True).start()

    def _on_live(self) -> None:
        if self._busy:
            return
        access = self._make_access()
        uri = self._selected_uri()
        if access is None or uri is None:
            return

        def worker() -> None:
            try:
                import cv2
            except ImportError:
                self._post("ERREUR",
                           "opencv-python manquant : pip install opencv-python")
                return
            try:
                for frame in access.open_stream(uri):
                    cv2.imshow("CAMAC — lab stream (q pour quitter)", frame)
                    if cv2.waitKey(1) & 0xFF == ord("q"):
                        break
                cv2.destroyAllWindows()
            except Exception as exc:
                self._post("ERREUR", diagnose_error(exc))

        threading.Thread(target=worker, daemon=True).start()


def main() -> None:
    logging.basicConfig(level=logging.INFO,
                        format="%(asctime)s [%(levelname)s] %(message)s")
    app = CameraAccessGui()
    app.mainloop()


if __name__ == "__main__":
    main()
