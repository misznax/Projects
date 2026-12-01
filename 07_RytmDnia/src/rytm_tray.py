# -*- coding: utf-8 -*-
"""Ikona w zasobniku systemowym Windows (Shell_NotifyIcon) - czyste ctypes, zero zależności.

Okno-odbiornik komunikatów działa w tym samym wątku co Tk, więc pętla mainloop dostarcza do niego komunikaty sama
(bez wątków). WAŻNE: procedura okna NIE wolno wywoływać Tk (to psuje stan wątku w _tkinter i kończy się fatalnym błędem),
dlatego tylko odkłada zdarzenia do kolejki, a aplikacja odbiera je przez drain() z własnej pętli after().
Poza Windows TrayIcon.create() zwraca None.
Autor: Michał Rzekiecki · kontakt: kontakt@smialo.org
"""
from __future__ import annotations

import logging
import os
import sys
from collections import deque
from typing import Callable, Optional

log = logging.getLogger("rytmdnia")

WM_APP = 0x8000
WM_TRAY = WM_APP + 1          # zdarzenia ikony
WM_SHOW_REQUEST = WM_APP + 2  # drugie uruchomienie prosi pierwsze o pokazanie widgetu
WM_LBUTTONUP, WM_RBUTTONUP, WM_CONTEXTMENU = 0x0202, 0x0205, 0x007B
CLASS_NAME = "smialo_RytmDnia_tray"
NIM_ADD, NIM_MODIFY, NIM_DELETE = 0, 1, 2
NIF_MESSAGE, NIF_ICON, NIF_TIP, NIF_INFO = 0x1, 0x2, 0x4, 0x10

_INSTANCES: dict[int, "TrayIcon"] = {}
_API = None   # (user32, shell32, kernel32, WNDPROC callback) - tworzone raz


def _load_api():
    global _API
    if _API is not None:
        return _API
    import ctypes
    from ctypes import wintypes

    lresult = ctypes.c_ssize_t
    wndproc_t = ctypes.WINFUNCTYPE(lresult, wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM)

    class WNDCLASSW(ctypes.Structure):
        _fields_ = [("style", wintypes.UINT), ("lpfnWndProc", wndproc_t), ("cbClsExtra", ctypes.c_int),
                    ("cbWndExtra", ctypes.c_int), ("hInstance", wintypes.HINSTANCE), ("hIcon", wintypes.HICON),
                    ("hCursor", ctypes.c_void_p), ("hbrBackground", ctypes.c_void_p),
                    ("lpszMenuName", wintypes.LPCWSTR), ("lpszClassName", wintypes.LPCWSTR)]

    class GUID(ctypes.Structure):
        _fields_ = [("Data1", wintypes.DWORD), ("Data2", wintypes.WORD), ("Data3", wintypes.WORD), ("Data4", ctypes.c_ubyte * 8)]

    class NOTIFYICONDATAW(ctypes.Structure):
        _fields_ = [("cbSize", wintypes.DWORD), ("hWnd", wintypes.HWND), ("uID", wintypes.UINT), ("uFlags", wintypes.UINT),
                    ("uCallbackMessage", wintypes.UINT), ("hIcon", wintypes.HICON), ("szTip", wintypes.WCHAR * 128),
                    ("dwState", wintypes.DWORD), ("dwStateMask", wintypes.DWORD), ("szInfo", wintypes.WCHAR * 256),
                    ("uVersion", wintypes.UINT), ("szInfoTitle", wintypes.WCHAR * 64), ("dwInfoFlags", wintypes.DWORD),
                    ("guidItem", GUID), ("hBalloonIcon", wintypes.HICON)]

    class POINT(ctypes.Structure):
        _fields_ = [("x", ctypes.c_long), ("y", ctypes.c_long)]

    u32 = ctypes.WinDLL("user32", use_last_error=True)
    sh = ctypes.WinDLL("shell32", use_last_error=True)
    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    u32.RegisterClassW.argtypes = [ctypes.POINTER(WNDCLASSW)]
    u32.RegisterClassW.restype = wintypes.ATOM
    u32.CreateWindowExW.argtypes = [wintypes.DWORD, wintypes.LPCWSTR, wintypes.LPCWSTR, wintypes.DWORD, ctypes.c_int,
                                    ctypes.c_int, ctypes.c_int, ctypes.c_int, wintypes.HWND, wintypes.HMENU,
                                    wintypes.HINSTANCE, ctypes.c_void_p]
    u32.CreateWindowExW.restype = wintypes.HWND
    u32.DefWindowProcW.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
    u32.DefWindowProcW.restype = lresult
    u32.DestroyWindow.argtypes = [wintypes.HWND]
    u32.RegisterWindowMessageW.argtypes = [wintypes.LPCWSTR]
    u32.RegisterWindowMessageW.restype = wintypes.UINT
    u32.CreatePopupMenu.restype = wintypes.HMENU
    u32.AppendMenuW.argtypes = [wintypes.HMENU, wintypes.UINT, ctypes.c_size_t, wintypes.LPCWSTR]
    u32.TrackPopupMenu.argtypes = [wintypes.HMENU, wintypes.UINT, ctypes.c_int, ctypes.c_int, ctypes.c_int, wintypes.HWND, ctypes.c_void_p]
    u32.TrackPopupMenu.restype = wintypes.UINT
    u32.DestroyMenu.argtypes = [wintypes.HMENU]
    u32.GetCursorPos.argtypes = [ctypes.POINTER(POINT)]
    u32.SetForegroundWindow.argtypes = [wintypes.HWND]
    u32.PostMessageW.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
    u32.SendMessageW.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
    u32.SendMessageW.restype = lresult
    u32.FindWindowW.argtypes = [wintypes.LPCWSTR, wintypes.LPCWSTR]
    u32.FindWindowW.restype = wintypes.HWND
    u32.LoadImageW.argtypes = [wintypes.HINSTANCE, wintypes.LPCWSTR, wintypes.UINT, ctypes.c_int, ctypes.c_int, wintypes.UINT]
    u32.LoadImageW.restype = wintypes.HANDLE
    u32.LoadIconW.argtypes = [wintypes.HINSTANCE, ctypes.c_void_p]
    u32.LoadIconW.restype = wintypes.HICON
    u32.GetSystemMetrics.argtypes = [ctypes.c_int]
    sh.Shell_NotifyIconW.argtypes = [wintypes.DWORD, ctypes.POINTER(NOTIFYICONDATAW)]
    sh.Shell_NotifyIconW.restype = wintypes.BOOL
    sh.ExtractIconExW.argtypes = [wintypes.LPCWSTR, ctypes.c_int, ctypes.POINTER(wintypes.HICON), ctypes.POINTER(wintypes.HICON), wintypes.UINT]
    k32.GetModuleHandleW.argtypes = [wintypes.LPCWSTR]
    k32.GetModuleHandleW.restype = wintypes.HINSTANCE

    def dispatch(hwnd, msg, wparam, lparam):
        inst = _INSTANCES.get(hwnd or 0)
        if inst is not None:
            try:
                handled = inst._on_message(msg, wparam, lparam)
                if handled:
                    return 0
            except Exception:
                log.exception("tray wndproc")
        return u32.DefWindowProcW(hwnd, msg, wparam, lparam)

    _API = {"u32": u32, "sh": sh, "k32": k32, "WNDCLASSW": WNDCLASSW, "NID": NOTIFYICONDATAW, "POINT": POINT,
            "proc": wndproc_t(dispatch), "ctypes": ctypes, "wintypes": wintypes}
    return _API


def find_icon(base: str) -> Optional[str]:
    p = os.path.join(base, "icon.ico")
    return p if os.path.exists(p) else None


class TrayIcon:
    """Ikona zasobnika. Lewy klik -> zdarzenie ("left"), prawy -> menu natywne (items() -> [(id, etykieta) | None])
    i zdarzenie ("cmd", id), prośba drugiej instancji -> ("show"). Zdarzenia odbiera się przez drain()."""

    def __init__(self, tip: str, icon_path: Optional[str], items: Callable[[], list]):
        self.tip, self.icon_path = tip[:127], icon_path
        self.items = items
        self.events: deque = deque()
        self.hwnd = 0
        self.added = False
        self._hicon = None
        self._tb_msg = 0
        self.api = _load_api()
        self._create_window()

    @staticmethod
    def create(*args, **kw) -> Optional["TrayIcon"]:
        if os.name != "nt":
            return None
        try:
            t = TrayIcon(*args, **kw)
            t.add()
            return t
        except Exception:
            log.exception("tray create")
            return None

    @staticmethod
    def signal_existing() -> bool:
        """Drugie uruchomienie: prosi działającą instancję o pokazanie widgetu. True = ktoś odpowiedział."""
        if os.name != "nt":
            return False
        try:
            a = _load_api()
            hwnd = a["u32"].FindWindowW(CLASS_NAME, None)
            return bool(hwnd) and bool(a["u32"].PostMessageW(hwnd, WM_SHOW_REQUEST, 0, 0))
        except Exception:
            log.exception("tray signal")
            return False

    # -- okno komunikatów
    def _create_window(self):
        a = self.api
        u32, k32 = a["u32"], a["k32"]
        hinst = k32.GetModuleHandleW(None)
        wc = a["WNDCLASSW"]()
        wc.lpfnWndProc = a["proc"]
        wc.hInstance = hinst
        wc.lpszClassName = CLASS_NAME
        u32.RegisterClassW(a["ctypes"].byref(wc))   # drugi raz: błąd „klasa istnieje" - w porządku
        self.hwnd = u32.CreateWindowExW(0, CLASS_NAME, "Rytm Dnia (zasobnik)", 0, 0, 0, 0, 0, None, None, hinst, None)
        if not self.hwnd:
            raise OSError("CreateWindowExW nie zwrócił uchwytu")
        _INSTANCES[self.hwnd] = self
        self._tb_msg = u32.RegisterWindowMessageW("TaskbarCreated")   # Eksplorator wstał ponownie -> dodaj ikonę jeszcze raz

    def _icon(self):
        if self._hicon:
            return self._hicon
        a = self.api
        u32, sh, ct, wt = a["u32"], a["sh"], a["ctypes"], a["wintypes"]
        size = u32.GetSystemMetrics(49) or 16     # SM_CXSMICON
        h = None
        if self.icon_path:
            h = u32.LoadImageW(None, self.icon_path, 1, size, size, 0x10)   # IMAGE_ICON, LR_LOADFROMFILE
        if not h and getattr(sys, "frozen", False):
            small = wt.HICON()
            if sh.ExtractIconExW(sys.executable, 0, None, ct.byref(small), 1):
                h = small.value
        if not h:
            h = u32.LoadIconW(None, ct.c_void_p(32512))   # IDI_APPLICATION
        self._hicon = h
        return h

    def _nid(self, flags: int):
        a = self.api
        n = a["NID"]()
        n.cbSize = a["ctypes"].sizeof(a["NID"])
        n.hWnd = self.hwnd
        n.uID = 1
        n.uFlags = flags
        n.uCallbackMessage = WM_TRAY
        n.hIcon = self._icon()
        n.szTip = self.tip
        return n

    def add(self) -> bool:
        ok = bool(self.api["sh"].Shell_NotifyIconW(NIM_ADD, self.api["ctypes"].byref(self._nid(NIF_MESSAGE | NIF_ICON | NIF_TIP))))
        self.added = ok
        return ok

    def set_tip(self, tip: str):
        tip = tip[:127]
        if tip == self.tip:
            return
        self.tip = tip
        if self.added:
            self.api["sh"].Shell_NotifyIconW(NIM_MODIFY, self.api["ctypes"].byref(self._nid(NIF_MESSAGE | NIF_ICON | NIF_TIP)))

    def balloon(self, title: str, text: str):
        if not self.added:
            return
        n = self._nid(NIF_INFO)
        n.szInfoTitle = title[:63]
        n.szInfo = text[:255]
        n.dwInfoFlags = 1   # NIIF_INFO
        self.api["sh"].Shell_NotifyIconW(NIM_MODIFY, self.api["ctypes"].byref(n))

    def remove(self):
        try:
            if self.added:
                self.api["sh"].Shell_NotifyIconW(NIM_DELETE, self.api["ctypes"].byref(self._nid(NIF_MESSAGE)))
                self.added = False
            if self.hwnd:
                _INSTANCES.pop(self.hwnd, None)
                self.api["u32"].DestroyWindow(self.hwnd)
                self.hwnd = 0
        except Exception:
            log.exception("tray remove")

    # -- komunikaty
    def _on_message(self, msg: int, wparam: int, lparam: int) -> bool:
        if msg == WM_TRAY:
            ev = lparam & 0xFFFF
            if ev == WM_LBUTTONUP:
                self.events.append(("left", None))
            elif ev in (WM_RBUTTONUP, WM_CONTEXTMENU):
                self._popup()
            return True
        if msg == WM_SHOW_REQUEST:
            self.events.append(("show", None))
            return True
        if self._tb_msg and msg == self._tb_msg:
            self.add()
            return True
        return False

    def _popup(self):
        a = self.api
        u32, ct = a["u32"], a["ctypes"]
        menu = u32.CreatePopupMenu()
        try:
            for it in self.items():
                if it is None:
                    u32.AppendMenuW(menu, 0x800, 0, None)       # MF_SEPARATOR
                else:
                    u32.AppendMenuW(menu, 0x0, it[0], it[1])    # MF_STRING
            pt = a["POINT"]()
            u32.GetCursorPos(ct.byref(pt))
            u32.SetForegroundWindow(self.hwnd)                  # inaczej menu nie zamyka się po kliknięciu obok
            cmd = u32.TrackPopupMenu(menu, 0x100 | 0x2 | 0x20, pt.x, pt.y, 0, self.hwnd, None)   # RETURNCMD|RIGHTBUTTON|BOTTOMALIGN
            u32.PostMessageW(self.hwnd, 0, 0, 0)                # WM_NULL (wymóg dla menu zasobnika)
        finally:
            u32.DestroyMenu(menu)
        if cmd:
            self.events.append(("cmd", int(cmd)))

    def drain(self) -> list:
        out = []
        while self.events:
            out.append(self.events.popleft())
        return out
