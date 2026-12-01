# -*- coding: utf-8 -*-
"""Rytm Dnia - ekonomiczny widget na pulpit (tkinter + SQLite, zero zależności).

Mierzy czas przy komputerze, w przeglądarce i na aktywnej karcie; pyta o sen, samopoczucie
i posiłki; zlicza płyny (woda / kawa / herbata / sok / suple).
Autor: Michał Rzekiecki · kontakt: kontakt@smialo.org
"""
from __future__ import annotations

import math
import os
import re
import sys
import time
import traceback
import webbrowser
from datetime import datetime, timedelta
import tkinter as tk
from tkinter import filedialog, messagebox, ttk
from tkinter import font as tkfont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rytm_core as core  # noqa: E402
import rytm_tray  # noqa: E402
from rytm_core import APP_AUTHOR, APP_CONTACT, APP_NAME, APP_VERSION  # noqa: E402

# --------------------------------------------------------------------------- motyw "Morze i limonka"
BORDER = "#2a4a52"
BG = "#0f1f26"
BAR = "#0a161b"
PANEL = "#16303a"
PANEL2 = "#1b3a46"
FG = "#e6f2ef"
MUTED = "#8fb0b0"
LIME = "#b8e04a"
SEA = "#2fb8a6"
SEA_D = "#1f7a70"
PAREN = "#7ec8ff"   # treść w (nawiasach) - jasnoniebieski
QUOTE = "#ffd84a"   # treść w „cudzysłowach" - żółty
WARN = "#ff7a6b"
ZEBRA = ("#12262e", "#173039")
MOOD_COLORS = {1: "#c9473b", 2: "#cf7d3d", 3: "#bfa93a", 4: "#79b43f", 5: "#2f9e6b"}

FONT = ("Segoe UI", 9)
FONT_B = ("Segoe UI", 9, "bold")
FONT_S = ("Segoe UI", 8)
FONT_H = ("Segoe UI", 11, "bold")
FONT_BIG = ("Segoe UI", 17, "bold")
WEEKDAYS = ["poniedziałek", "wtorek", "środa", "czwartek", "piątek", "sobota", "niedziela"]

_RICH = re.compile(r"(\([^)]*\)|„[^”]*”|\"[^\"]*\")")


def ell(s: str, n: int) -> str:
    return s if len(s) <= n else s[: n - 1].rstrip() + "…"


def mk_button(parent, text, cmd, accent=False, small=False):
    return tk.Button(
        parent, text=text, command=cmd, relief="flat", bd=0, cursor="hand2",
        bg=LIME if accent else PANEL2, fg=BG if accent else FG,
        activebackground=SEA if accent else SEA_D, activeforeground=BG if accent else FG,
        font=FONT_S if small else FONT_B, padx=10, pady=3 if small else 5,
    )


def mk_entry(parent, var, width=8):
    return tk.Entry(
        parent, textvariable=var, width=width, relief="flat", bg=PANEL2, fg=FG, insertbackground=FG,
        highlightthickness=1, highlightbackground=BORDER, highlightcolor=SEA, font=FONT,
    )


def mk_label(parent, text="", fg=FG, font=FONT, **kw):
    return tk.Label(parent, text=text, bg=kw.pop("bg", BG), fg=fg, font=font, **kw)


class RichLine(tk.Text):
    """Jednolinijkowy tekst: (nawiasy) jasnoniebieskie, „cudzysłowy" żółte (zasada czytelności)."""

    def __init__(self, parent, width=36, font=FONT, bg=BG, fg=FG, lines=1):
        super().__init__(
            parent, width=width, height=lines, bd=0, highlightthickness=0, bg=bg, fg=fg, font=font,
            wrap="word", cursor="arrow", padx=0, pady=0, takefocus=0, relief="flat", state="disabled",
            spacing1=0, spacing3=0,
        )
        self.tag_configure("paren", foreground=PAREN)
        self.tag_configure("quote", foreground=QUOTE)
        self._last = None

    def set(self, s: str, base=()):
        if s == self._last:
            return
        self._last = s
        self.config(state="normal")
        self.delete("1.0", "end")
        for part in _RICH.split(s):
            if not part:
                continue
            tag = "paren" if part.startswith("(") else ("quote" if part[0] in "„\"" else None)
            self.insert("end", part, tuple(base) + ((tag,) if tag else ()))
        self.config(state="disabled")


# --------------------------------------------------------------------------- okna dialogowe

class Dlg(tk.Toplevel):
    def __init__(self, app: "RytmApp", title: str, key: str | None = None):
        super().__init__(app.root)
        self.app = app
        self.key = key
        self.title(title)
        self.configure(bg=BG, padx=16, pady=12)
        self.attributes("-topmost", True)
        self.resizable(False, False)
        self.protocol("WM_DELETE_WINDOW", self.close)
        self.bind("<Escape>", lambda e: self.close())
        if key:
            app.dialogs[key] = self

    def present(self):
        self.update_idletasks()
        w, h = self.winfo_reqwidth(), self.winfo_reqheight()
        sw, sh = self.winfo_screenwidth(), self.winfo_screenheight()
        self.geometry(f"+{max(0, (sw - w) // 2)}+{max(20, (sh - h) // 3)}")
        self.deiconify()
        self.lift()

    def close(self):
        if self.key and self.app.dialogs.get(self.key) is self:
            del self.app.dialogs[self.key]
        try:
            self.destroy()
        except tk.TclError:
            pass


class SleepDialog(Dlg):
    """Pytanie o sen: wczorajsze położenie się spać + dzisiejsza pobudka."""

    def __init__(self, app: "RytmApp", auto: bool):
        super().__init__(app, f"{APP_NAME} – sen", key="sleep")
        self.auto = auto
        st = app.store
        row = st.get_sleep(app.tracker.day)
        bed_v = st.get("last_bed")
        wake_v = st.get("last_wake")
        if row and row[2] == "ok" and row[0] and row[1]:
            bed_v, wake_v = row[0][11:16], row[1][11:16]
        mk_label(self, "Dzień dobry! Jak minęła noc?" if auto else "Sen – wpisz lub popraw", LIME, FONT_H).grid(
            row=0, column=0, columnspan=2, sticky="w", pady=(0, 8))
        mk_label(self, "1. Poszedłem spać (wczoraj / w nocy), godz.:").grid(row=1, column=0, sticky="w", pady=3)
        self.bed = tk.StringVar(value=bed_v)
        mk_entry(self, self.bed, 7).grid(row=1, column=1, padx=(10, 0))
        mk_label(self, "2. Wstałem (dziś), godz.:").grid(row=2, column=0, sticky="w", pady=3)
        self.wake = tk.StringVar(value=wake_v)
        mk_entry(self, self.wake, 7).grid(row=2, column=1, padx=(10, 0))
        self.info = RichLine(self, width=44, fg=MUTED)
        self.info.grid(row=3, column=0, columnspan=2, sticky="w", pady=(8, 8))
        bf = tk.Frame(self, bg=BG)
        bf.grid(row=4, column=0, columnspan=2, sticky="e")
        mk_button(bf, "Pomiń dzisiaj", self.skip).pack(side="right")
        mk_button(bf, "Zapisz sen", self.save, accent=True).pack(side="right", padx=(0, 8))
        self.bed.trace_add("write", lambda *a: self.recalc())
        self.wake.trace_add("write", lambda *a: self.recalc())
        self.recalc()
        self.present()

    def _parsed(self):
        b, w = core.parse_hm(self.bed.get()), core.parse_hm(self.wake.get())
        if not b or not w:
            return None
        return core.resolve_sleep(b, w, datetime.now())

    def recalc(self):
        r = self._parsed()
        if not r:
            self.info.set("(wpisz godzinę, np. 23:30 i 07:05)")
            return
        bed, wake = r
        dur = (wake - bed).total_seconds()
        self.info.set(f"Sen: {core.fmt_dur(dur)} ({bed:%d.%m %H:%M} → {wake:%d.%m %H:%M})")

    def save(self):
        r = self._parsed()
        if not r:
            self.info.set("(popraw godziny – np. 23:30 i 07:05)")
            return
        bed, wake = r
        st = self.app.store
        st.set_sleep(self.app.tracker.day, bed, wake, "ok")
        st.set("last_bed", f"{bed:%H:%M}")
        st.set("last_wake", f"{wake:%H:%M}")
        self.app.sleep_done = self.app.tracker.day
        self.app.after_prompt(self, reschedule=self.auto)

    def skip(self):
        self.app.store.set_sleep(self.app.tracker.day, None, None, "skip")
        self.app.sleep_done = self.app.tracker.day
        self.app.after_prompt(self, reschedule=self.auto)

    def close(self):
        if self.auto and self.app.sleep_done != self.app.tracker.day:
            self.app.sleep_snooze_until = datetime.now() + timedelta(minutes=60)
        self.app.after_prompt(self, reschedule=False)


class CheckinDialog(Dlg):
    """Co 1-2 h: samopoczucie + czy był posiłek (co i kiedy)."""

    def __init__(self, app: "RytmApp", auto: bool):
        super().__init__(app, f"{APP_NAME} – co u Ciebie?", key="checkin")
        self.auto = auto
        self.saved: list[str] = []
        now = datetime.now()
        mk_label(self, "Co u Ciebie?", LIME, FONT_H).grid(row=0, column=0, columnspan=3, sticky="w")
        lm = app.store.last_meal()
        info = f"Ostatni posiłek: {lm[0][11:16]} „{ell(lm[1], 28)}” ({core.ago(now, lm[0])})" if lm else "(brak zapisanych posiłków)"
        li = RichLine(self, width=52, fg=MUTED)
        li.grid(row=1, column=0, columnspan=3, sticky="w", pady=(2, 10))
        li.set(info)

        mk_label(self, "1. Samopoczucie:").grid(row=2, column=0, sticky="w")
        self.mood = tk.IntVar(value=0)
        mf = tk.Frame(self, bg=BG)
        mf.grid(row=3, column=0, columnspan=3, sticky="w", pady=(2, 6))
        for v in range(1, 6):
            tk.Radiobutton(
                mf, text=core.MOOD_LABELS[v], variable=self.mood, value=v, indicatoron=0, width=9,
                bg=PANEL2, fg=FG, selectcolor=MOOD_COLORS[v], activebackground=PANEL, activeforeground=FG,
                relief="flat", bd=0, font=FONT, pady=4, cursor="hand2",
            ).pack(side="left", padx=(0, 4))
        mk_label(self, "Notatka (opcjonalnie):", MUTED).grid(row=4, column=0, sticky="w")
        self.note = tk.StringVar()
        mk_entry(self, self.note, 40).grid(row=4, column=1, columnspan=2, sticky="w", padx=(8, 0), pady=(0, 10))

        mk_label(self, "2. Posiłek (zostaw puste, jeśli nic nie jadłeś):").grid(row=5, column=0, columnspan=3, sticky="w")
        mk_label(self, "Co jadłem:").grid(row=6, column=0, sticky="w", pady=3)
        self.what = tk.StringVar()
        ttk.Combobox(self, textvariable=self.what, values=app.store.recent_meals(), width=36).grid(
            row=6, column=1, columnspan=2, sticky="w", padx=(8, 0))
        mk_label(self, "Kiedy (godz.):").grid(row=7, column=0, sticky="w", pady=3)
        self.when = tk.StringVar(value=f"{now:%H:%M}")
        mk_entry(self, self.when, 7).grid(row=7, column=1, sticky="w", padx=(8, 0))
        mk_button(self, "Dodaj kolejny posiłek", self.add_another, small=True).grid(row=7, column=2, sticky="e")
        self.msg = RichLine(self, width=52, fg=MUTED, lines=2)
        self.msg.grid(row=8, column=0, columnspan=3, sticky="w", pady=(6, 8))
        bf = tk.Frame(self, bg=BG)
        bf.grid(row=9, column=0, columnspan=3, sticky="e")
        mk_button(bf, "Pomiń to pytanie", self.skip).pack(side="right")
        mk_button(bf, f"Zapytaj za {core.SNOOZE_MIN} min", self.snooze).pack(side="right", padx=8)
        mk_button(bf, "Zapisz odpowiedzi", self.save, accent=True).pack(side="right")
        self.present()

    def _commit_meal(self) -> bool:
        what = self.what.get().strip()
        if not what:
            return True
        hm = core.parse_hm(self.when.get())
        if not hm:
            self.msg.set("(popraw godzinę posiłku – np. 12:30)")
            return False
        ts = core.resolve_recent(hm, datetime.now())
        self.app.store.add_meal(ts, what)
        self.saved.append(f"{len(self.saved) + 1}. {ts:%H:%M} {ell(what, 30)}")
        return True

    def add_another(self):
        if not self.what.get().strip():
            self.msg.set("(wpisz najpierw, co jadłeś)")
            return
        if self._commit_meal():
            self.what.set("")
            self.when.set(f"{datetime.now():%H:%M}")
            self.msg.set("Zapisano: " + " · ".join(self.saved))

    def save(self):
        if not self._commit_meal():
            return
        mood = self.mood.get() or None
        note = self.note.get().strip()
        if mood or note:
            self.app.store.add_checkin(datetime.now(), mood, note)
        self.app.refresh_last()
        self.app.after_prompt(self, reschedule=self.auto)

    def snooze(self):
        if self.auto:
            self.app.set_next_prompt(datetime.now() + timedelta(minutes=core.SNOOZE_MIN))
        self.app.after_prompt(self, reschedule=False)

    def skip(self):
        self.app.after_prompt(self, reschedule=self.auto)

    def close(self):  # krzyżyk / Esc = odłóż
        self.snooze()


class AskMl(Dlg):
    def __init__(self, app: "RytmApp", kind: str):
        super().__init__(app, "Własna ilość", key="askml")
        self.kind = kind
        mk_label(self, "Ile ml wypiłeś?", LIME, FONT_H).grid(row=0, column=0, columnspan=2, sticky="w", pady=(0, 6))
        self.ml = tk.StringVar(value=str(app.cfg["glass_ml"]))
        e = mk_entry(self, self.ml, 8)
        e.grid(row=1, column=0, sticky="w")
        mk_label(self, f"ml ({kind})", PAREN).grid(row=1, column=1, sticky="w", padx=6)
        self.err = RichLine(self, width=30, fg=WARN)
        self.err.grid(row=2, column=0, columnspan=2, sticky="w", pady=4)
        bf = tk.Frame(self, bg=BG)
        bf.grid(row=3, column=0, columnspan=2, sticky="e", pady=(4, 0))
        mk_button(bf, "Anuluj", self.close).pack(side="right")
        mk_button(bf, "Dodaj do płynów", self.ok, accent=True).pack(side="right", padx=8)
        self.present()
        e.focus_set()

    def ok(self):
        try:
            v = int(self.ml.get().strip())
            if not 10 <= v <= 3000:
                raise ValueError
        except ValueError:
            self.err.set("(wpisz liczbę 10–3000)")
            return
        self.app.add_drink(self.kind, v)
        self.close()


class SettingsDialog(Dlg):
    def __init__(self, app: "RytmApp"):
        super().__init__(app, f"{APP_NAME} – ustawienia", key="settings")
        st = app.store
        mk_label(self, "Ustawienia", LIME, FONT_H).grid(row=0, column=0, columnspan=3, sticky="w", pady=(0, 8))
        mk_label(self, "1. Pytaj o samopoczucie i posiłek co:").grid(row=1, column=0, sticky="w")
        self.interval = tk.StringVar(value=str(st.get_int("interval_min")))
        rf = tk.Frame(self, bg=BG)
        rf.grid(row=1, column=1, columnspan=2, sticky="w")
        for txt, val in (("1 godz.", "60"), ("2 godz.", "120"), ("wyłączone", "0")):
            tk.Radiobutton(rf, text=txt, variable=self.interval, value=val, bg=BG, fg=FG, selectcolor=PANEL2,
                           activebackground=BG, activeforeground=FG, font=FONT, bd=0, highlightthickness=0).pack(side="left", padx=4)
        self.glass = tk.StringVar(value=str(st.get_int("glass_ml")))
        self.goal = tk.StringVar(value=str(st.get_int("goal_ml")))
        self.idle = tk.StringVar(value=str(st.get_int("idle_min")))
        for i, (txt, var, w) in enumerate((
            ("2. Pojemność szklanki (ml):", self.glass, 7),
            ("3. Cel płynów na dzień (ml):", self.goal, 7),
            ("4. Uznaj przerwę po (min bez ruchu myszą/klawiaturą):", self.idle, 5),
        )):
            mk_label(self, txt).grid(row=2 + i, column=0, sticky="w", pady=3)
            mk_entry(self, var, w).grid(row=2 + i, column=1, sticky="w", padx=8)
        self.alpha = tk.IntVar(value=st.get_int("alpha") or 92)
        mk_label(self, "5. Przezroczystość widgetu (szkło, %):").grid(row=5, column=0, sticky="w", pady=3)
        tk.Scale(self, from_=50, to=100, orient="horizontal", variable=self.alpha, length=150, bg=BG, fg=FG,
                 troughcolor=PANEL2, highlightthickness=0, bd=0, activebackground=SEA, font=FONT_S,
                 command=lambda v: self.app.set_alpha(int(float(v)))).grid(row=5, column=1, columnspan=2, sticky="w", padx=8)
        self.top = tk.IntVar(value=st.get_int("topmost"))
        self.auto = tk.IntVar(value=st.get_int("autostart"))
        self.ah = tk.IntVar(value=st.get_int("autohide"))
        for i, (txt, var) in enumerate((("6. Widget zawsze na wierzchu", self.top), ("7. Uruchamiaj razem z Windows", self.auto),
                                        ("8. Auto-zwijanie: zwija się po zjechaniu myszką, rozwija po najechaniu", self.ah))):
            tk.Checkbutton(self, text=txt, variable=var, bg=BG, fg=FG, selectcolor=PANEL2, activebackground=BG,
                           activeforeground=FG, font=FONT, bd=0, highlightthickness=0).grid(row=6 + i, column=0, columnspan=3, sticky="w")
        self.msg = RichLine(self, width=52, fg=WARN, lines=2)
        self.msg.grid(row=9, column=0, columnspan=3, sticky="w", pady=6)
        bf = tk.Frame(self, bg=BG)
        bf.grid(row=10, column=0, columnspan=3, sticky="e")
        mk_button(bf, "Anuluj", self.close).pack(side="right")
        mk_button(bf, "Zapisz ustawienia", self.save, accent=True).pack(side="right", padx=8)
        self.present()

    def save(self):
        try:
            glass = int(self.glass.get())
            goal = int(self.goal.get())
            idle = int(self.idle.get())
            if not (50 <= glass <= 2000 and 500 <= goal <= 8000 and 1 <= idle <= 60):
                raise ValueError
        except ValueError:
            self.msg.set("(szklanka 50–2000 ml, cel 500–8000 ml, przerwa 1–60 min)")
            return
        st = self.app.store
        st.set("interval_min", self.interval.get())
        st.set("glass_ml", glass)
        st.set("goal_ml", goal)
        st.set("idle_min", idle)
        st.set("topmost", self.top.get())
        st.set("autohide", self.ah.get())
        st.set("alpha", self.alpha.get())
        try:
            core.set_autostart(bool(self.auto.get()))
            st.set("autostart", self.auto.get())
        except Exception as e:  # prawdziwa przyczyna w komunikacie
            core.log.exception("autostart")
            self.msg.set(f"(nie udało się zmienić autostartu: {type(e).__name__}: {e})")
            return
        self.app.load_cfg()
        self.app.apply_settings()
        self.close()

    def close(self):  # Anuluj / Esc: wróć do zapisanej przezroczystości
        self.app.set_alpha(self.app.store.get_int("alpha") or 92)
        super().close()


class SummaryDialog(Dlg):
    def __init__(self, app: "RytmApp"):
        super().__init__(app, f"{APP_NAME} – podsumowanie dnia", key="summary")
        self.resizable(True, True)
        self.day = app.tracker.day
        top = tk.Frame(self, bg=BG)
        top.pack(fill="x", pady=(0, 6))
        mk_button(top, "Poprzedni dzień", lambda: self.go(-1), small=True).pack(side="left")
        self.title_lbl = mk_label(top, "", LIME, FONT_H)
        self.title_lbl.pack(side="left", padx=12)
        mk_button(top, "Następny dzień", lambda: self.go(1), small=True).pack(side="left")
        mk_button(top, "Dziś", lambda: self.go(0), small=True).pack(side="left", padx=6)
        wrap = tk.Frame(self, bg=BG)
        wrap.pack(fill="both", expand=True)
        self.text = tk.Text(wrap, width=70, height=30, bg=BG, fg=FG, font=FONT, bd=0, highlightthickness=1,
                            highlightbackground=BORDER, wrap="word", padx=8, pady=6, state="disabled")
        sb = tk.Scrollbar(wrap, command=self.text.yview)
        self.text.config(yscrollcommand=sb.set)
        sb.pack(side="right", fill="y")
        self.text.pack(side="left", fill="both", expand=True)
        t = self.text
        t.tag_configure("h", foreground=LIME, font=FONT_B, spacing1=8, spacing3=2)
        t.tag_configure("paren", foreground=PAREN)
        t.tag_configure("quote", foreground=QUOTE)
        t.tag_configure("z0", background=ZEBRA[0])
        t.tag_configure("z1", background=ZEBRA[1])
        self.render()
        self.present()

    def go(self, d):
        if d == 0:
            self.day = self.app.tracker.day
        else:
            self.day = core.shift_day(self.day, d)
        self.render()

    def _put(self, txt, base):
        for part in _RICH.split(txt):
            if not part:
                continue
            tag = "paren" if part.startswith("(") else ("quote" if part[0] in "„\"" else None)
            self.text.insert("end", part, tuple(base) + ((tag,) if tag else ()))
        self.text.insert("end", "\n", tuple(base))

    def render(self):
        app = self.app
        s = core.day_summary(app.store, self.day, app.tracker)
        d = datetime.strptime(self.day, "%Y-%m-%d")
        self.title_lbl.config(text=f"{WEEKDAYS[d.weekday()]} {self.day}")
        t = self.text
        t.config(state="normal")
        t.delete("1.0", "end")

        def head(x):
            t.insert("end", x + "\n", ("h",))

        def rows(items):
            if not items:
                self._put("(brak danych)", ("z0",))
            for i, line in enumerate(items, 1):
                self._put(f"{i}. {line}", ("z0" if i % 2 else "z1",))

        head("Sen")
        if s["sleep"]:
            bed, wake, dur = s["sleep"]
            rows([f"Poszedłem spać {bed:%d.%m %H:%M} → wstałem {wake:%d.%m %H:%M} ({core.fmt_dur(dur)})"])
        else:
            rows([f"({'pominięty' if s['sleep_status'] == 'skip' else 'brak wpisu'})"])
        head("Czas przy komputerze")
        span = f" (od {s['first'][11:16]} do {s['last'][11:16]})" if s["first"] and s["last"] else ""
        share = f" ({round(100 * s['web'] / s['pc'])}% czasu)" if s["pc"] > 0 else ""
        rows([f"Przy PC (aktywnie): {core.fmt_dur(s['pc'])}{span}", f"W przeglądarce: {core.fmt_dur(s['web'])}{share}"])
        head("Aplikacje (top 10)")
        rows([f"{a} – {core.fmt_dur(sec)}" for a, sec in s["apps"][:10]])
        head("Karty przeglądarki (top 15)")
        rows([f"{a}: „{ell(ti, 60)}” – {core.fmt_dur(sec)}" for a, ti, sec in s["tabs"][:15]])
        head("Posiłki")
        rows([f"{ts[11:16]} – {what}" for ts, what in s["meals"]])
        head("Samopoczucie")
        rows([f"{ts[11:16]} – {mood if mood else '–'}/5" + (f" („{note}”)" if note else "") for ts, mood, note in s["checkins"]])
        head("Płyny i suple")
        goal = app.cfg["goal_ml"]
        dc = s["drink_counts"]
        lines = []
        names = s.get("suple_names") or {}
        for k in list(core.DRINK_KINDS) + [k for k in dc if k not in core.DRINK_KINDS]:
            if k in dc:
                n, ml = dc[k]
                extra = " – " + ", ".join(f"{nm}" + (f" ×{c}" if c > 1 else "") for nm, c in names.items()) if k == "Suple" and names else ""
                lines.append(f"{k}: {n}× ({ml} ml){extra}")
        lines.append(f"Razem płyny: {s['total_ml']} ml (cel {goal} ml)")
        rows(lines if len(lines) > 1 else ["(nic nie zapisano)", lines[0]])
        t.config(state="disabled")


class AboutDialog(Dlg):
    def __init__(self, app: "RytmApp"):
        super().__init__(app, "O autorze", key="about")
        mk_label(self, APP_NAME, LIME, ("Segoe UI", 16, "bold")).pack(anchor="w")
        mk_label(self, f"Wersja {APP_VERSION}", MUTED).pack(anchor="w", pady=(0, 8))
        mk_label(self, f"Autor: {APP_AUTHOR}").pack(anchor="w")
        link = mk_label(self, f"Kontakt: {APP_CONTACT}", SEA, ("Segoe UI", 9, "underline"), cursor="hand2")
        link.pack(anchor="w", pady=(2, 8))
        link.bind("<Button-1>", lambda e: webbrowser.open(f"mailto:{APP_CONTACT}"))
        mk_label(self, "Widget mierzy czas przy komputerze, w przeglądarce i na karcie,\n"
                       "pyta o sen, samopoczucie, posiłki i liczy płyny.", MUTED, justify="left").pack(anchor="w")
        mk_label(self, f"Dane: {core.data_dir()}", MUTED, FONT_S, justify="left", wraplength=380).pack(anchor="w", pady=(8, 8))
        bf = tk.Frame(self, bg=BG)
        bf.pack(anchor="e", fill="x")
        mk_button(bf, "Zamknij", self.close).pack(side="right")
        mk_button(bf, "Otwórz folder z danymi", self.open_dir).pack(side="right", padx=8)
        self.present()

    def open_dir(self):
        try:
            os.startfile(str(core.data_dir()))  # type: ignore[attr-defined]
        except Exception as e:
            messagebox.showinfo(APP_NAME, f"Nie udało się otworzyć folderu: {type(e).__name__}: {e}")


class SuggestDialog(Dlg):
    def __init__(self, app: "RytmApp"):
        super().__init__(app, "Sugestie", key="suggest")
        mk_label(self, "Co sprawiłoby, że Rytm Dnia byłby jeszcze lepszy?", LIME, FONT_H).pack(anchor="w", pady=(0, 6))
        self.box = tk.Text(self, width=56, height=8, bg=PANEL2, fg=FG, insertbackground=FG, font=FONT, bd=0,
                           highlightthickness=1, highlightbackground=BORDER, wrap="word", padx=6, pady=4)
        self.box.pack()
        self.msg = RichLine(self, width=56, fg=WARN)
        self.msg.pack(anchor="w", pady=4)
        bf = tk.Frame(self, bg=BG)
        bf.pack(fill="x")
        mk_button(bf, "Anuluj", self.close).pack(side="right")
        mk_button(bf, "Utwórz e-mail z sugestią", self.send, accent=True).pack(side="right", padx=8)
        self.present()

    def send(self):
        txt = self.box.get("1.0", "end").strip()
        if not txt:
            self.msg.set("(wpisz najpierw sugestię)")
            return
        from urllib.parse import quote

        subj = quote(f"{APP_NAME} {APP_VERSION} - sugestia")
        webbrowser.open(f"mailto:{APP_CONTACT}?subject={subj}&body={quote(txt[:1500])}")
        self.close()


# --------------------------------------------------------------------------- szklany widget (Canvas)

KEY = "#010203"                       # kolor przezroczysty: tylko rogi okna (zaokrąglenie)
W_U, BAR_U, BODY_U, R_U = 340, 28, 284, 12   # wymiary logiczne (mnożone przez skalę DPI)
GLASS_TOP, GLASS_MID, GLASS_BOT = "#2b5866", "#173843", "#0d1f27"
BAR_TOP, BAR_BOT = "#10252d", "#091419"
EDGE = "#6a9aa8"
DRINK_COLORS = {"Woda": "#4cc3ff", "Kawa": "#d89a5a", "Herbata": "#7fd68a", "Sok": "#ff8a5c", "Suple": "#c39bff"}


def _rgb(c: str):
    return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))


def mix(a: str, b: str, t: float) -> str:
    ra, rb = _rgb(a), _rgb(b)
    return "#%02x%02x%02x" % tuple(round(x + (y - x) * t) for x, y in zip(ra, rb))


def glass_at(y: int, body: int) -> str:
    """Kolor szklanej karty w wierszu y (gradient + połysk u góry)."""
    if body <= 0:
        return BAR_TOP
    t = min(1.0, y / max(1, body - 1))
    c = mix(GLASS_TOP, GLASS_MID, t / 0.45) if t < 0.45 else mix(GLASS_MID, GLASS_BOT, (t - 0.45) / 0.55)
    return mix(c, "#ffffff", max(0.0, 1 - y / max(1, 0.25 * body)) * 0.09)


def make_glass(w: int, h: int, bar: int, r: int) -> tk.PhotoImage:
    """Gradient szkła (1 px szerokości, rozciągnięty) + pasek na dole + przezroczyste rogi."""
    body = h - bar
    cols = []
    for y in range(h):
        if y < body:
            c = glass_at(y, body)
        else:
            c = mix(BAR_TOP, BAR_BOT, (y - body) / max(1, bar - 1))
            if y == body:
                c = mix(c, "#ffffff", 0.16)  # cienka linia połysku nad paskiem
        if y == 0:
            c = mix(c, "#ffffff", 0.30)      # krawędź górna: odblask
        cols.append(c)
    col = tk.PhotoImage(width=1, height=h)
    col.put(" ".join("{%s}" % c for c in cols))
    img = col.zoom(w, 1)
    for y in range(r):                       # rogi: kolor KEY = przezroczysty
        inset = int(math.ceil(r - math.sqrt(max(0.0, r * r - (r - y - 0.5) ** 2))))
        if inset > 0:
            for yy in (y, h - 1 - y):
                img.put(KEY, to=(0, yy, inset, yy + 1))
                img.put(KEY, to=(w - inset, yy, w, yy + 1))
    return img


def rrect(cv: tk.Canvas, x1, y1, x2, y2, r, **kw):
    pts = [x1 + r, y1, x2 - r, y1, x2, y1, x2, y1 + r, x2, y2 - r, x2, y2, x2 - r, y2,
           x1 + r, y2, x1, y2, x1, y2 - r, x1, y1 + r, x1, y1]
    return cv.create_polygon(pts, smooth=True, **kw)


class Txt:
    """Tekst na Canvas z kolorami: (nawiasy) jasnoniebieskie, „cudzysłowy" żółte; przycina do szerokości."""

    def __init__(self, cv, font, x, y, fg, maxw, right=False, vcenter=False, tags=("ui",)):
        self.cv, self.font, self.x, self.y, self.fg, self.maxw = cv, font, x, y, fg, maxw
        self.right, self.vcenter, self.tags = right, vcenter, tags
        self.items: list[int] = []
        self.cur = None

    def set(self, s: str, fg: str | None = None):
        key = (s, fg)
        if key == self.cur:
            return
        self.cur = key
        for it in self.items:
            self.cv.delete(it)
        self.items = []
        m = self.font.measure
        segs = []
        for part in _RICH.split(s):
            if part:
                col = PAREN if part.startswith("(") else (QUOTE if part[0] in "„\"" else (fg or self.fg))
                segs.append([part, col])
        if sum(m(t) for t, _ in segs) > self.maxw:
            room = self.maxw - m("…")
            out = []
            for t, col in segs:
                wt = m(t)
                if wt <= room:
                    out.append([t, col])
                    room -= wt
                    continue
                n = len(t)
                while n > 0 and m(t[:n]) > room:
                    n -= 1
                out.append([t[:n].rstrip() + "…", col])
                break
            segs = out
        total = sum(m(t) for t, _ in segs)
        x = self.x - total if self.right else self.x
        anchor = "w" if self.vcenter else "nw"
        for t, col in segs:
            self.items.append(self.cv.create_text(x, self.y, text=t, anchor=anchor, fill=col, font=self.font, tags=self.tags))
            x += m(t)


class GlassWidget:
    """Widget rysowany na Canvas: szklana karta, kafelki, 5 przycisków płynów, pasek NA DOLE."""

    def __init__(self, app: "RytmApp"):
        self.app = app
        self.root = app.root
        self.k = app.k
        self.cv = tk.Canvas(self.root, bg=KEY, bd=0, highlightthickness=0)
        self.cv.pack(fill="both", expand=True)
        fam = "Segoe UI"
        self.f = {
            "n": tkfont.Font(family=fam, size=9),
            "b": tkfont.Font(family=fam, size=9, weight="bold"),
            "s": tkfont.Font(family=fam, size=8),
            "sb": tkfont.Font(family=fam, size=8, weight="bold"),
            "big": tkfont.Font(family=fam, size=18, weight="bold"),
        }
        self.imgs: dict[bool, tk.PhotoImage] = {}
        self.vals: dict[str, object] = {}
        self.ids: dict[str, int] = {}
        self.txt: dict[str, Txt] = {}
        self.compact = False
        self.btn_fill: dict[str, str] = {}
        cv = self.cv
        cv.tag_bind("ui", "<ButtonPress-1>", app._drag_start)
        cv.tag_bind("ui", "<B1-Motion>", app._drag_move)
        cv.tag_bind("ui", "<ButtonRelease-1>", app._drag_end)
        cv.tag_bind("ui", "<Button-3>", app.show_menu_event)

    def u(self, v: float) -> int:
        return int(round(v * self.k))

    def size_px(self, compact: bool) -> tuple[int, int]:
        return self.u(W_U), self.u(BAR_U if compact else BAR_U + BODY_U)

    # -- budowa
    def build(self, compact: bool):
        cv, u = self.cv, self.u
        cv.delete("all")
        self.ids, self.txt, self.compact = {}, {}, compact
        w, h = self.size_px(compact)
        bar, r = u(BAR_U), u(R_U)
        cv.config(width=w, height=h)
        if compact not in self.imgs:
            self.imgs[compact] = make_glass(w, h, bar, r)
        cv.create_image(0, 0, image=self.imgs[compact], anchor="nw", tags=("ui",))
        rrect(cv, 0, 0, w - 1, h - 1, r, outline=EDGE, fill="", width=1, tags=("ui",))
        if not compact:
            self._draw_body(w, h - bar)
        self._draw_bar(w, h, bar)
        for name in list(self.vals):
            self._apply(name)
        self._draw_hint()                     # na końcu: panel podpowiedzi ma leżeć nad wierszami „Posiłek/Samopoczucie"

    def _draw_body(self, w: int, body: int):
        cv, u, f = self.cv, self.u, self.f
        base = glass_at(u(40), body)
        tile_fill, tile_edge = mix(base, "#ffffff", 0.07), mix(base, "#ffffff", 0.18)
        inner = W_U - 28                                   # szerokość treści (marginesy po 14)
        half = W_U / 2
        for x1, x2, key, col, cap in ((12, half - 4, "pc", LIME, "czas przy PC"), (half + 4, W_U - 12, "web", SEA, "w przeglądarce")):
            rrect(cv, u(x1), u(12), u(x2), u(72), u(10), fill=tile_fill, outline=tile_edge, tags=("ui",))
            self.ids[key] = cv.create_text(u(x1 + 12), u(15), text="0:00", anchor="nw", fill=col, font=f["big"], tags=("ui",))
            cv.create_text(u(x1 + 12), u(48), text=cap, anchor="nw", fill=MUTED, font=f["s"], tags=("ui",))
        self.txt["app"] = Txt(cv, f["b"], u(16), u(82), FG, u(inner - 4))
        self.txt["tab"] = Txt(cv, f["n"], u(16), u(100), FG, u(inner - 4))
        self.txt["meta"] = Txt(cv, f["s"], u(16), u(118), MUTED, u(inner - 4))
        line = mix(glass_at(u(140), body), "#ffffff", 0.13)
        cv.create_line(u(14), u(138), u(W_U - 14), u(138), fill=line, tags=("ui",))
        cv.create_text(u(16), u(146), text="Płyny dziś", anchor="nw", fill=MUTED, font=f["s"], tags=("ui",))
        self.txt["hydr"] = Txt(cv, f["b"], u(W_U - 16), u(144), FG, u(170), right=True)
        rrect(cv, u(14), u(164), u(W_U - 14), u(170), u(3), fill=mix(glass_at(u(167), body), "#000000", 0.4), outline="", tags=("ui",))
        gap, n = 6, len(core.DRINK_KINDS)
        bw = (inner - gap * (n - 1)) / n
        for i, kind in enumerate(core.DRINK_KINDS):
            tag = f"btn_{kind}"
            x1, x2 = 14 + i * (bw + gap), 14 + i * (bw + gap) + bw
            y1, y2 = 178, 224
            fill = mix(glass_at(u(200), body), "#ffffff", 0.09)
            self.btn_fill[kind] = fill
            rrect(cv, u(x1), u(y1), u(x2), u(y2), u(9), fill=fill, outline=mix(fill, "#ffffff", 0.2), tags=(tag, tag + "_bg"))
            cx = u((x1 + x2) / 2)
            cv.create_line(cx - u(bw / 2 - 12), u(y2 - 6), cx + u(bw / 2 - 12), u(y2 - 6), fill=DRINK_COLORS[kind],
                           width=max(2, u(3)), capstyle="round", tags=(tag,))
            cv.create_text(cx, u(y1 + 14), text=kind, anchor="center", fill=FG, font=f["b"], tags=(tag,))
            self.ids["cnt_" + kind] = cv.create_text(cx, u(y1 + 30), text="0", anchor="center", fill=MUTED, font=f["s"], tags=(tag,))
            cv.tag_bind(tag, "<Button-1>", lambda e, k=kind: self.app.add_drink(k))
            cv.tag_bind(tag, "<Button-3>", lambda e, k=kind: self.app.drink_menu(e, k))
            cv.tag_bind(tag, "<Enter>", lambda e, k=kind: cv.itemconfig(f"btn_{k}_bg", fill=mix(self.btn_fill[k], "#ffffff", 0.10)))
            cv.tag_bind(tag, "<Leave>", lambda e, k=kind: cv.itemconfig(f"btn_{k}_bg", fill=self.btn_fill[k]))
        cv.create_line(u(14), u(234), u(W_U - 14), u(234), fill=line, tags=("ui",))
        self.txt["meal"] = Txt(cv, f["s"], u(16), u(242), MUTED, u(inner - 4))
        self.txt["mood"] = Txt(cv, f["s"], u(16), u(260), MUTED, u(inner - 4))

    # -- podpowiedź suple (panel nad wierszami „Posiłek/Samopoczucie", znika po wyborze albo „Pomiń")
    def _draw_hint(self):
        cv, u, f = self.cv, self.u, self.f
        cv.delete("hint")
        if not self.vals.get("hint") or self.compact:
            return
        w = u(W_U)
        body = u(BODY_U)
        fill = mix(glass_at(u(260), body), "#ffffff", 0.07)
        rrect(cv, u(14), u(237), u(W_U - 14), u(281), u(9), fill=fill, outline=mix(fill, "#ffffff", 0.2), tags=("hint", "ui"))
        t = Txt(cv, f["s"], u(22), u(243), FG, w - u(44), tags=("hint", "ui"))
        t.set(f"Minęło ({core.HINT_ML} ml) – dorzucić suple?")
        x = u(22)
        for name in core.HINT_ITEMS:
            tag = "hint_" + name
            cw = f["sb"].measure(name + "?") + u(18)
            rrect(cv, x, u(259), x + cw, u(277), u(8), fill=mix(fill, DRINK_COLORS["Suple"], 0.30),
                  outline=mix(fill, DRINK_COLORS["Suple"], 0.7), tags=("hint", tag, tag + "_bg"))
            cv.create_text(x + cw // 2, u(268), text=name + "?", anchor="center", fill=FG, font=f["sb"], tags=("hint", tag))
            cv.tag_bind(tag, "<Button-1>", lambda e, n=name: self.app.hint_pick(n))
            cv.tag_bind(tag, "<Enter>", lambda e, tg=tag: cv.itemconfig(tg + "_bg", fill=mix(fill, DRINK_COLORS["Suple"], 0.5)))
            cv.tag_bind(tag, "<Leave>", lambda e, tg=tag: cv.itemconfig(tg + "_bg", fill=mix(fill, DRINK_COLORS["Suple"], 0.30)))
            x += cw + u(8)
        skip = cv.create_text(u(W_U - 22), u(268), text="Pomiń", anchor="e", fill=MUTED, font=f["s"], tags=("hint",))
        cv.tag_bind(skip, "<Button-1>", lambda e: self.app.hint_skip())
        cv.tag_bind(skip, "<Enter>", lambda e: cv.itemconfig(skip, fill=LIME))
        cv.tag_bind(skip, "<Leave>", lambda e: cv.itemconfig(skip, fill=MUTED))

    def _draw_bar(self, w: int, h: int, bar: int):
        cv, u, f = self.cv, self.u, self.f
        mid = h - bar // 2
        x = w - u(12)
        ctl = [("✕", self.app.quit, "Zakończ Rytm Dnia"), ("Menu", self.app.show_menu_btn, "Menu: podsumowanie, ustawienia…")]
        if self.app.tray is not None:
            ctl.append(("–", self.app.hide_to_tray, "Minimalizuj do zasobnika"))
        ctl.append(("Rozwiń" if self.compact else "Zwiń", self.app.toggle_compact, "Rozwiń widget" if self.compact else "Zwiń widget do paska"))
        for text, cmd, tip in ctl:
            it = cv.create_text(x, mid, text=text, anchor="e", fill=MUTED, font=f["s"], tags=("ctl",))
            cv.tag_bind(it, "<Button-1>", lambda e, c=cmd: c())
            cv.tag_bind(it, "<Enter>", lambda e, i=it, t=tip: (cv.itemconfig(i, fill=LIME), self._tip(t)))
            cv.tag_bind(it, "<Leave>", lambda e, i=it: (cv.itemconfig(i, fill=MUTED), self._tip(None)))
            x -= f["s"].measure(text) + u(16)
        font = f["s"] if self.compact else f["b"]
        self.txt["title"] = Txt(cv, font, u(14), mid, LIME, max(u(40), x - u(14)), vcenter=True)

    def _tip(self, text):
        """Opis funkcji klikanego elementu pojawia się w tytule paska (zamiast osobnego okienka)."""
        t = self.txt.get("title")
        if t is None:
            return
        if text:
            t.set(text, fg=FG)
        elif self.vals.get("title") is not None:
            t.cur = None
            self._apply("title")

    # -- wartości
    def set(self, name: str, value):
        if self.vals.get(name) == value:
            return
        self.vals[name] = value
        self._apply(name)

    def _apply(self, name: str):
        v = self.vals.get(name)
        if v is None:
            return
        if name in ("pc", "web"):
            it = self.ids.get(name)
            if it:
                self.cv.itemconfig(it, text=v)
        elif name in ("app", "tab", "meta", "meal", "mood", "title"):
            t = self.txt.get(name)
            if t:
                t.set(v)
                if name in ("meal", "mood"):
                    self.cv.tag_raise("hint")     # odświeżony tekst powstaje nad panelem podpowiedzi - panel ma zostać na wierzchu
        elif name == "hydr" and "hydr" in self.txt:
            counts, total, goal = v
            u, cv = self.u, self.cv
            for kind in core.DRINK_KINDS:
                n, ml = counts.get(kind, (0, 0))
                cv.itemconfig(self.ids["cnt_" + kind], text=f"{ml} ml" if n else "0", fill=FG if n else MUTED)
            old = self.ids.pop("fillbar", None)
            if old:
                cv.delete(old)
            wpx = int(u(272) * min(1.0, total / max(1, goal)))
            if wpx > 0:
                wpx = max(wpx, u(6))
                bar = rrect(cv, u(14), u(164), u(14) + wpx, u(170), u(3), fill=LIME if total >= goal else SEA, outline="", tags=("ui",))
                self.ids["fillbar"] = bar
            self.txt["hydr"].set(f"{total} / {goal} ml")
        elif name == "hint":
            self._draw_hint()

    def flash(self, kind: str):
        if self.compact or kind not in self.btn_fill:
            return
        self.cv.itemconfig(f"btn_{kind}_bg", fill=mix(self.btn_fill[kind], DRINK_COLORS[kind], 0.6))
        self.root.after(170, lambda: self.cv.itemconfig(f"btn_{kind}_bg", fill=self.btn_fill[kind]))


# --------------------------------------------------------------------------- aplikacja

class RytmApp:
    def __init__(self, smoke: bool = False):
        self.smoke = smoke
        self.exit_code = 0
        self.dialogs: dict[str, Dlg] = {}
        self.prompt: Dlg | None = None
        self.sleep_snooze_until: datetime | None = None
        self.sleep_done: str | None = None
        self.last_idle = 0.0
        self.total_ml = 0
        self.hidden = False            # widget schowany do zasobnika
        self.hint_on = False           # podpowiedź suple (po 1600 ml)
        self._dragging = False
        self._menu_open = False
        self._tick_n = 0
        self._now = time.monotonic
        self._grace_until = self._now() + 4.0   # chwila na obejrzenie widgetu po starcie / pokazaniu
        self.ah = core.AutoHide()
        self.store = core.Store(core.data_dir() / "rytmdnia.db")
        self.probe = core.make_probe()
        now = datetime.now()
        self.tracker = core.Tracker(self.store, now, time.monotonic())
        try:
            self.store.daily_backup(core.data_dir() / "kopie", core.logical_day(now))
        except Exception:
            core.log.exception("backup")
        self.load_cfg()
        self.autohide = bool(self.store.get_int("autohide"))
        try:
            n = self.store.migrate_suple(self.cfg["glass_ml"])
            if n:
                core.log.info("migracja v0.03: %s wpisów Suple dostało %s ml", n, self.cfg["glass_ml"])
        except Exception:
            core.log.exception("migrate_suple")
        self.next_prompt = core.normalize_next_prompt(now, self.store.get("next_prompt"), self.cfg["interval_min"])
        self.store.set("next_prompt", self.next_prompt)

        self.root = tk.Tk()
        self.root.report_callback_exception = self._cb_exc
        self.root.title(APP_NAME)
        try:  # ikona okien dialogowych (Windows; w exe plik leży obok bibliotek)
            base = getattr(sys, "_MEIPASS", os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
            ico = os.path.join(base, "icon.ico")
            if os.name == "nt" and os.path.exists(ico):
                self.root.iconbitmap(default=ico)
        except tk.TclError:
            core.log.exception("ikona")
        self.k = max(1.0, self.root.winfo_fpixels("1i") / 96.0)
        self._style()
        self.root.overrideredirect(True)
        self.root.configure(bg=KEY)
        try:  # Windows: rogi w kolorze KEY są przezroczyste (zaokrąglona karta)
            self.root.attributes("-transparentcolor", KEY)
        except tk.TclError:
            pass
        self.tray = self._make_tray()
        self.gw = GlassWidget(self)
        self.apply_compact(initial=True)
        self.apply_settings()
        self.refresh_hydration()
        self.refresh_last()
        self.root.after(400, self.tick)
        if smoke:
            self.root.after(200, self.run_smoke)
        else:
            self.root.after(500, self._poll)

    # -- konfiguracja
    def load_cfg(self):
        st = self.store
        self.cfg = {
            "interval_min": st.get_int("interval_min"),
            "glass_ml": st.get_int("glass_ml") or 300,
            "goal_ml": st.get_int("goal_ml") or 2000,
            "idle_limit": max(60, st.get_int("idle_min") * 60),
        }

    def set_alpha(self, pct: int):
        try:
            self.root.attributes("-alpha", max(0.4, min(1.0, pct / 100)))
        except tk.TclError:
            pass

    def apply_settings(self):
        self.autohide = bool(self.store.get_int("autohide"))
        self.root.attributes("-topmost", bool(self.store.get_int("topmost")))
        self.set_alpha(self.store.get_int("alpha") or 92)
        self.refresh_hydration()
        if self.cfg["interval_min"] <= 0:
            self.set_next_prompt(None)
        elif not self.next_prompt:
            self.set_next_prompt(datetime.now() + timedelta(minutes=self.cfg["interval_min"]))

    def set_next_prompt(self, when: datetime | None):
        self.next_prompt = when.strftime(core.TS_FMT) if when else ""
        self.store.set("next_prompt", self.next_prompt)

    def _style(self):
        r = self.root
        s = ttk.Style(r)
        try:
            s.theme_use("clam")
        except tk.TclError:
            pass
        s.configure("TCombobox", fieldbackground=PANEL2, background=PANEL, foreground=FG, arrowcolor=FG,
                    bordercolor=BORDER, lightcolor=PANEL2, darkcolor=PANEL2, insertcolor=FG)
        s.map("TCombobox", fieldbackground=[("readonly", PANEL2)], foreground=[("readonly", FG)])
        r.option_add("*TCombobox*Listbox.background", PANEL2)
        r.option_add("*TCombobox*Listbox.foreground", FG)
        r.option_add("*TCombobox*Listbox.selectBackground", SEA_D)

    # -- okno: przeciąganie (z pilnowaniem paska zadań), zwijanie DO DOŁU (dolna krawędź stoi w miejscu)
    def _screen_area(self):
        return (0, 0, self.root.winfo_screenwidth(), self.root.winfo_screenheight())

    def _save_pos(self):
        r = self.root
        r.update_idletasks()
        self.store.set("x", r.winfo_x())
        self.store.set("bottom", r.winfo_y() + r.winfo_height())

    def _drag_start(self, e):
        self._dx, self._dy = e.x_root - self.root.winfo_x(), e.y_root - self.root.winfo_y()
        self._dragging = True

    def _drag_move(self, e):
        r = self.root
        w, h = r.winfo_width(), r.winfo_height()
        x, y = e.x_root - self._dx, e.y_root - self._dy
        area = core.work_area_for_rect(e.x_root, e.y_root, 1, 1) or self._screen_area()   # monitor pod kursorem
        x, y = core.clamp_rect(x, y, w, h, area)                                          # nie wjedzie pod pasek zadań
        r.geometry(f"+{x}+{y}")

    def _drag_end(self, e):
        self._dragging = False
        r = self.root
        r.update_idletasks()
        w, h = r.winfo_width(), r.winfo_height()
        area = core.work_area_for_rect(e.x_root, e.y_root, 1, 1) or self._screen_area()
        x, y = core.snap_rect(r.winfo_x(), r.winfo_y(), w, h, area)   # magnes przy krawędziach i pasku zadań
        x, y = core.clamp_rect(x, y, w, h, area)
        r.geometry(f"+{x}+{y}")
        self._save_pos()

    def keep_visible(self):
        """Gdy widget wylądował pod paskiem zadań albo poza ekranem (zmiana rozdzielczości, odłączony monitor) - wciąga go z powrotem."""
        if self.hidden or self._dragging:
            return
        r = self.root
        x, y, w, h = r.winfo_x(), r.winfo_y(), r.winfo_width(), r.winfo_height()
        area = core.work_area_for_rect(x, y, w, h) or self._screen_area()
        nx, ny = core.clamp_rect(x, y, w, h, area)
        if (nx, ny) != (x, y):
            r.geometry(f"+{nx}+{ny}")
            self._save_pos()

    def reset_position(self):
        """Prawy dolny róg obszaru roboczego głównego monitora (nad paskiem zadań)."""
        w, h = self.gw.size_px(self.gw.compact)
        a = core.primary_work_area() or self._screen_area()
        self.root.geometry(f"+{a[2] - w - 24}+{a[3] - h - 24}")
        self._save_pos()
        if self.hidden:
            self.show_widget()

    def toggle_compact(self):
        """Ręczne Zwiń/Rozwiń (zapamiętywane); auto-zwijanie nie zmienia zapamiętanego stanu."""
        new = not self.gw.compact
        self.store.set("compact", 1 if new else 0)
        self.ah.manual(new)
        self.apply_compact(compact=new)

    def _load_pos(self, h: int):
        st = self.store
        try:
            x = int(st.get("x"))
            bottom = int(st.get("bottom")) if st.get("bottom") else int(st.get("y")) + h   # v0.02 zapisywała górną krawędź
        except ValueError:
            return None
        return x, bottom - h

    def apply_compact(self, initial: bool = False, compact: bool | None = None):
        r = self.root
        if compact is None:
            compact = bool(self.store.get_int("compact"))
        w, h = self.gw.size_px(compact)
        if initial:
            pos = self._load_pos(h)
            if pos is None:
                a = core.primary_work_area() or self._screen_area()
                pos = (a[2] - w - 24, a[3] - h - 24)
            x, y = pos
        else:
            r.update_idletasks()
            x, y = r.winfo_x(), r.winfo_y() + r.winfo_height() - h   # dolna krawędź zostaje
        area = core.work_area_for_rect(x, y, w, h) or self._screen_area()
        x, y = core.clamp_rect(x, y, w, h, area)
        self.gw.build(compact)
        r.geometry(f"{w}x{h}+{x}+{y}")
        self.store.set("x", x)
        self.store.set("bottom", y + h)

    # -- lekka pętla 5x/s: zdarzenia zasobnika + kursor (auto-zwijanie)
    def _poll(self):
        try:
            self._tray_pump()
            if self.autohide and not self.hidden:
                self._hover_step()
        except Exception:
            core.log.exception("poll")
        finally:
            self.root.after(200, self._poll)

    def _hover_busy(self, now: float) -> bool:
        if self._dragging:
            if core.left_button_down() is False:   # puszczono przycisk poza oknem - zdarzenie mogło nie dotrzeć
                self._dragging = False
            else:
                return True
        return self._menu_open or self.prompt is not None or bool(self.dialogs) or now < self._grace_until

    def _hover_step(self, now: float | None = None, ptr: tuple[int, int] | None = None):
        r = self.root
        now = self._now() if now is None else now
        px, py = ptr if ptr is not None else r.winfo_pointerxy()
        x, y, w, h = r.winfo_x(), r.winfo_y(), r.winfo_width(), r.winfo_height()
        inside = x <= px < x + w and y <= py < y + h
        want = self.ah.step(now, inside, self.gw.compact, self._hover_busy(now))
        if want is not None and want != self.gw.compact:
            self.apply_compact(compact=want)
        return want

    # -- zasobnik systemowy (ikona przy zegarze): schowaj / pokaż
    TRAY_TOGGLE, TRAY_RESET, TRAY_SUMMARY, TRAY_SETTINGS, TRAY_QUIT = 1, 2, 3, 4, 5

    def _make_tray(self):
        base = getattr(sys, "_MEIPASS", os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
        return rytm_tray.TrayIcon.create(APP_NAME, rytm_tray.find_icon(base), self._tray_items)

    def _tray_pump(self):
        """Zdarzenia ikony (klik, menu, prośba drugiej instancji) odbieramy z kolejki - procedura okna nie dotyka Tk."""
        if self.tray is None:
            return
        for kind, val in self.tray.drain():
            if kind == "left":
                self.toggle_tray()
            elif kind == "show":
                self.show_widget()
            elif kind == "cmd":
                self._tray_command(val)

    def _tray_items(self):
        return [(self.TRAY_TOGGLE, "Pokaż widget" if self.hidden else "Schowaj widget do zasobnika"),
                (self.TRAY_RESET, "Przywróć na miejsce (nad paskiem zadań)"), None,
                (self.TRAY_SUMMARY, "Podsumowanie dnia…"), (self.TRAY_SETTINGS, "Ustawienia…"), None,
                (self.TRAY_QUIT, "Zakończ Rytm Dnia")]

    def _tray_command(self, cid: int):
        if cid == self.TRAY_TOGGLE:
            self.toggle_tray()
        elif cid == self.TRAY_RESET:
            self.reset_position()
        elif cid == self.TRAY_SUMMARY:
            self.open_dialog("summary", SummaryDialog)
        elif cid == self.TRAY_SETTINGS:
            self.open_dialog("settings", SettingsDialog)
        elif cid == self.TRAY_QUIT:
            self.quit()

    def toggle_tray(self):
        if self.hidden:
            self.show_widget()
        else:
            self.hide_to_tray()

    def hide_to_tray(self):
        if self.tray is None or self.hidden:
            return
        self.root.withdraw()
        self.hidden = True
        if self.store.get("tray_hint") != "1" and self.tray.added:   # raz: gdzie podział się widget
            self.tray.balloon(APP_NAME, "Działam w zasobniku (ikona przy zegarze). Kliknij ją, aby pokazać widget.")
            self.store.set("tray_hint", "1")

    def show_widget(self):
        r = self.root
        r.deiconify()
        self.hidden = False
        r.attributes("-topmost", bool(self.store.get_int("topmost")))
        r.lift()
        self._grace_until = self._now() + 4.0
        self.keep_visible()

    # -- menu
    def _menu(self) -> tk.Menu:
        m = tk.Menu(self.root, tearoff=0, bg=PANEL, fg=FG, activebackground=SEA, activeforeground=BG, bd=0, font=FONT)
        items = [
            ("Podsumowanie dnia…", lambda: self.open_dialog("summary", SummaryDialog)),
            ("Zapytaj teraz o samopoczucie i posiłek…", lambda: self.open_checkin(False)),
            ("Wpisz lub popraw sen…", lambda: self.open_sleep(False)),
            None,
            ("Ustawienia…", lambda: self.open_dialog("settings", SettingsDialog)),
            ("Eksport danych do CSV…", self.export),
            ("Sugestie…", lambda: self.open_dialog("suggest", SuggestDialog)),
            ("O autorze", lambda: self.open_dialog("about", AboutDialog)),
            None,
            ("Zakończ Rytm Dnia", self.quit),
        ]
        for it in items:
            if it is None:
                m.add_separator()
            else:
                m.add_command(label=it[0], command=it[1])
        return m

    def _popup(self, menu: tk.Menu, x: int, y: int):
        self._menu_open = True          # w tym czasie auto-zwijanie czeka
        try:
            menu.tk_popup(x, y)
        finally:
            menu.grab_release()
            self._menu_open = False

    def show_menu_btn(self):
        r = self.root
        self._popup(self._menu(), r.winfo_rootx() + r.winfo_width() - 190, r.winfo_rooty() + r.winfo_height() - 250)

    def show_menu_event(self, e):
        self._popup(self._menu(), e.x_root, e.y_root)

    def drink_menu(self, e, kind: str):
        m = tk.Menu(self.root, tearoff=0, bg=PANEL, fg=FG, activebackground=SEA, activeforeground=BG, bd=0, font=FONT)
        for ml in (150, 500):
            m.add_command(label=f"Dodaj {ml} ml ({kind})", command=lambda v=ml: self.add_drink(kind, v))
        m.add_command(label="Dodaj własną ilość…", command=lambda: self.open_dialog("askml", lambda app: AskMl(app, kind)))
        m.add_separator()
        m.add_command(label=f"Cofnij ostatni wpis ({kind})", command=lambda: self.undo_drink(kind))
        self._popup(m, e.x_root, e.y_root)

    def open_dialog(self, key, cls):
        d = self.dialogs.get(key)
        if d is not None:
            try:
                d.lift()
                return d
            except tk.TclError:
                self.dialogs.pop(key, None)
        return cls(self)

    # -- płyny i suple: jedno kliknięcie = jeden wpis
    def add_drink(self, kind: str, ml: int | None = None, note: str = ""):
        if ml is None:
            ml = self.cfg["glass_ml"]          # wszystko (z suplami) to szklanka płynu
        self.store.add_drink(datetime.now(), kind, int(ml), note)
        self.gw.flash(kind)
        self.refresh_hydration()

    def hint_pick(self, name: str):
        """Klik w podpowiedź (Kreatynka? / DAA?): wpis Suple z nazwą, podpowiedź na dziś załatwiona."""
        self.store.set("hint_day", self.tracker.day)
        self.add_drink("Suple", note=name)

    def hint_skip(self):
        self.store.set("hint_day", self.tracker.day)
        self.refresh_hydration()

    def undo_drink(self, kind: str | None = None):
        self.store.undo_last_drink(self.tracker.day, kind)
        self.refresh_hydration()

    def refresh_hydration(self):
        counts = self.store.drink_counts(self.tracker.day)
        self.total_ml = sum(ml for _, ml in counts.values())
        self.gw.set("hydr", (counts, self.total_ml, self.cfg["goal_ml"]))
        self.hint_on = core.hint_due(self.total_ml, self.store.get("hint_day"), self.tracker.day)
        self.gw.set("hint", self.hint_on)

    def refresh_last(self):
        now = datetime.now()
        lm = self.store.last_meal()
        if lm:
            self.gw.set("meal", f"Posiłek: {lm[0][11:16]} ({core.ago(now, lm[0])}) „{lm[1]}”")
        else:
            self.gw.set("meal", "Posiłek: (brak wpisów)")
        lc = self.store.last_checkin()
        self.gw.set("mood", f"Samopoczucie: {lc[1]}/5 ({lc[0][11:16]})" if lc else "Samopoczucie: (brak wpisów)")

    # -- pętla
    def tick(self):
        try:
            self.tick_once()
        except Exception:
            core.log.exception("tick")
        finally:
            delay = core.IDLE_TICK_SEC if self.tracker.idle else core.TICK_SEC
            self.root.after(int(delay * 1000), self.tick)

    def tick_once(self):
        now = datetime.now()
        idle = self.probe.idle_seconds()
        self.last_idle = idle
        day = self.tracker.day
        self.tracker.tick(now, time.monotonic(), self.probe.foreground(), idle, self.cfg["idle_limit"])
        if self.tracker.day != day:
            self.refresh_hydration()
            self.refresh_last()
        self.update_stats()
        self._tick_n += 1
        if self._tick_n % 10 == 0:
            self.keep_visible()
        if self.tray is not None and self._tick_n % 15 == 0:
            self.tray.set_tip(f"{APP_NAME}: PC {core.fmt_hm(self.tracker.pc)}, przeglądarka {core.fmt_hm(self.tracker.web)}, płyny {self.total_ml} ml")
        if not self.smoke:
            self.check_prompts(now, idle)

    def update_stats(self):
        tr = self.tracker
        gw = self.gw
        pc, web = core.fmt_hm(tr.pc), core.fmt_hm(tr.web)
        if gw.compact:
            gw.set("title", f"PC {pc} · {self.total_ml} ml · „suple?”" if self.hint_on else f"PC {pc} · Web {web} · {self.total_ml} ml")
            return
        gw.set("title", APP_NAME)
        gw.set("pc", pc)
        gw.set("web", web)
        act = tr.current
        if act is None:
            app, title, meta = "—", "(brak aktywnego okna)", ""
        elif tr.idle:
            app, title = "Przerwa", f"Bez aktywności od {int(self.last_idle // 60)} min"
            meta = f"(przerwa nie liczy się; ostatnio: {act.app})"
        else:
            app = f"{act.app} · aktywna karta" if act.is_browser else act.app
            title = act.title
            meta = f"(dziś tutaj: {core.fmt_dur(tr.current_seconds())})"
        gw.set("app", app)
        gw.set("tab", title)
        gw.set("meta", meta)

    def check_prompts(self, now: datetime, idle: float):
        if self.prompt is not None or idle >= 60:
            return
        if self.sleep_done != self.tracker.day:
            if not core.need_sleep_question(self.store, now):
                self.sleep_done = self.tracker.day
            elif not self.sleep_snooze_until or now >= self.sleep_snooze_until:
                self.open_sleep(True)
                return
        if core.prompt_due(now, self.next_prompt, self.cfg["interval_min"], idle):
            self.open_checkin(True)

    def open_sleep(self, auto: bool):
        if self.prompt is not None:
            self.prompt.lift()
            return
        self.prompt = SleepDialog(self, auto)

    def open_checkin(self, auto: bool):
        if self.prompt is not None:
            self.prompt.lift()
            return
        self.prompt = CheckinDialog(self, auto)

    def after_prompt(self, dlg: Dlg, reschedule: bool):
        if reschedule and self.cfg["interval_min"] > 0:
            self.set_next_prompt(datetime.now() + timedelta(minutes=self.cfg["interval_min"]))
        if self.prompt is dlg:
            self.prompt = None
        Dlg.close(dlg)
        self.refresh_last()

    # -- eksport / koniec
    def export(self):
        folder = filedialog.askdirectory(title="Wybierz folder, do którego zapisać pliki CSV")
        if not folder:
            return
        try:
            self.tracker.flush()
            files = core.export_csv(self.store, core.Path(folder), core.logical_day(datetime.now()))
            messagebox.showinfo(APP_NAME, "Zapisano:\n" + "\n".join(str(f) for f in files))
        except Exception as e:
            core.log.exception("export")
            messagebox.showerror(APP_NAME, f"Eksport nie powiódł się: {type(e).__name__}: {e}")

    def quit(self):
        try:
            if self.tray is not None:
                self.tray.remove()
            self.tracker.flush()
            self.store.close()
        finally:
            self.root.destroy()

    def _cb_exc(self, exc, val, tb):
        core.log.error("callback: %s", "".join(traceback.format_exception(exc, val, tb)))
        if self.smoke:
            self.exit_code = 1
            print("BŁĄD w callbacku:", "".join(traceback.format_exception(exc, val, tb)))

    def run(self):
        self.root.mainloop()

    # -- test dymny (CI: python rytm_dnia.py --smoke)
    def run_smoke(self):
        try:
            fake = core.FakeProbe([("chrome.exe", "YouTube - Google Chrome"), ("EXCEL.EXE", "Budżet.xlsx - Excel")])
            base, mono = datetime.now(), self.tracker.last_mono
            for i in range(10):
                mono += 2
                self.tracker.tick(base + timedelta(seconds=2 * (i + 1)), mono, fake.foreground(), 0.0, 300)
            assert self.tracker.pc >= 18, f"pc={self.tracker.pc}"
            assert self.tracker.web >= 8, f"web={self.tracker.web}"
            self.update_stats()
            real = core.make_probe()
            print("sonda:", type(real).__name__, "okno:", real.foreground(), "bezczynność:", round(real.idle_seconds(), 1))
            self.probe = real
            self.tick_once()
            # płyny: jedno kliknięcie = jeden wpis; Suple i Sok to też płyn (ml)
            assert core.DRINK_KINDS == ("Woda", "Kawa", "Herbata", "Sok", "Suple"), core.DRINK_KINDS
            self.add_drink("Woda")
            self.add_drink("Kawa", 150)
            self.add_drink("Herbata")
            self.add_drink("Sok")
            self.add_drink("Suple")
            self.add_drink("Suple")
            g = self.cfg["glass_ml"]
            assert self.total_ml == 5 * g + 150, self.total_ml
            counts = self.store.drink_counts(self.tracker.day)
            assert counts["Suple"] == (2, 2 * g) and counts["Sok"] == (1, g) and counts["Woda"][0] == 1, counts
            self.undo_drink("Suple")
            assert self.store.drink_counts(self.tracker.day)["Suple"] == (1, g)
            # podpowiedź po przekroczeniu 1600 ml: raz dziennie, klik = wpis Suple z nazwą
            self.store.set("hint_day", "")
            self.refresh_hydration()
            assert not self.hint_on and not self.gw.cv.find_withtag("hint"), "podpowiedź za wcześnie"
            self.add_drink("Woda", 1000)
            self.root.update()
            assert self.total_ml >= core.HINT_ML and self.hint_on and self.gw.cv.find_withtag("hint"), "brak podpowiedzi"
            self.hint_pick("Kreatynka")
            self.root.update()
            assert not self.hint_on and not self.gw.cv.find_withtag("hint"), "podpowiedź nie znikła"
            assert self.store.drink_notes(self.tracker.day) == {"Kreatynka": 1}, self.store.drink_notes(self.tracker.day)
            self.add_drink("Woda")
            assert not self.hint_on, "podpowiedź wróciła tego samego dnia"
            self.store.set("hint_day", "")
            self.refresh_hydration()
            assert self.hint_on
            self.hint_skip()
            assert not self.hint_on
            self.store.add_meal(datetime.now(), "Jajka")
            self.store.add_checkin(datetime.now(), 4, "ok")
            self.refresh_last()
            # zwijanie DO DOŁU: dolna krawędź stoi w miejscu
            self.root.update()
            bottom = self.root.winfo_y() + self.root.winfo_height()
            h_full = self.root.winfo_height()
            self.toggle_compact()
            self.root.update()
            assert self.gw.compact and self.root.winfo_height() < h_full, "zwijanie"
            assert abs(self.root.winfo_y() + self.root.winfo_height() - bottom) <= 2, "dolna krawędź ruszyła"
            self.update_stats()
            self.toggle_compact()
            self.root.update()
            assert not self.gw.compact and abs(self.root.winfo_y() + self.root.winfo_height() - bottom) <= 2
            # auto-zwijanie: zjechanie myszką zwija (dolna krawędź stoi), najechanie rozwija, ręczne „Zwiń" nie rozwija się samo
            self.autohide, self._grace_until = True, 0
            self.root.update()
            bottom = self.root.winfo_y() + self.root.winfo_height()

            def inside_pt():
                return (self.root.winfo_x() + 5, self.root.winfo_y() + self.root.winfo_height() - 5)

            far, t0 = (10 ** 6, 10 ** 6), 1000.0
            assert self._hover_step(t0, far) is None
            assert self._hover_step(t0 + core.AUTOHIDE_LEAVE_S + 0.1, far) is True
            self.root.update()
            assert self.gw.compact and abs(self.root.winfo_y() + self.root.winfo_height() - bottom) <= 2, "auto-zwijanie"
            assert self._hover_step(t0 + 5, inside_pt()) is None
            assert self._hover_step(t0 + 5 + core.AUTOHIDE_ENTER_S + 0.1, inside_pt()) is False
            self.root.update()
            assert not self.gw.compact and abs(self.root.winfo_y() + self.root.winfo_height() - bottom) <= 2, "auto-rozwijanie"
            self.toggle_compact()                      # ręcznie zwiń, mysz nadal nad paskiem
            self.root.update()
            assert self.gw.compact
            assert self._hover_step(t0 + 10, inside_pt()) is None and self._hover_step(t0 + 11, inside_pt()) is None
            assert self.gw.compact, "ręczne zwinięcie rozwinęło się samo"
            self._dragging = True                      # przeciąganie blokuje auto-zwijanie
            assert self._hover_busy(t0 + 20) is True or core.left_button_down() is False
            self._dragging = False
            self.toggle_compact()                      # z powrotem rozwiń
            self.root.update()
            self.autohide = False
            assert not self.gw.compact

            # pasek zadań: widget wepchnięty pod pasek wraca do obszaru roboczego
            area = core.work_area_for_rect(self.root.winfo_x(), self.root.winfo_y(), self.root.winfo_width(), self.root.winfo_height())
            print("obszar roboczy:", area)
            if os.name == "nt":
                assert area and area[2] > area[0] and area[3] > area[1], area
            area = area or self._screen_area()
            self.root.geometry(f"+{area[0] + 10}+{area[3] - 20}")       # prawie cały widget pod dolną krawędzią
            self.root.update()
            self.keep_visible()
            self.root.update()
            assert self.root.winfo_y() + self.root.winfo_height() <= area[3], "widget został pod paskiem zadań"
            self.root.geometry(f"+{area[2] + 500}+{area[1] - 500}")     # poza ekranem (odłączony monitor)
            self.root.update()
            self.keep_visible()
            self.root.update()
            assert area[0] <= self.root.winfo_x() <= area[2] - self.root.winfo_width(), "widget poza ekranem"
            self.reset_position()
            self.root.update()
            assert self.root.winfo_y() + self.root.winfo_height() <= area[3]

            # zasobnik systemowy (Windows): ikona, schowaj / pokaż, dialog przy schowanym widgecie, drugie uruchomienie
            if os.name == "nt":
                assert self.tray is not None, "brak ikony zasobnika"
                print("zasobnik: ikona dodana =", self.tray.added)
                u32, hwnd = self.tray.api["u32"], self.tray.hwnd
                self.hide_to_tray()
                self.root.update()
                assert self.hidden and self.root.state() == "withdrawn", self.root.state()
                d = self.open_dialog("about", AboutDialog)
                self.root.update()
                assert d.winfo_viewable(), "dialog nie pokazał się przy schowanym widgecie"
                d.close()
                u32.SendMessageW(hwnd, rytm_tray.WM_TRAY, 0, rytm_tray.WM_LBUTTONUP)   # klik w ikonę (WndProc wywołany synchronicznie)
                self._tray_pump()
                self.root.update()
                assert not self.hidden and self.root.state() == "normal" and self.root.winfo_viewable(), "klik w ikonę nie pokazał widgetu"
                u32.SendMessageW(hwnd, rytm_tray.WM_TRAY, 0, rytm_tray.WM_LBUTTONUP)
                self._tray_pump()
                self.root.update()
                assert self.hidden, "drugi klik w ikonę nie schował widgetu"
                # drugie uruchomienie: komunikat POSTOWANY (tak samo przychodzą kliknięcia z zasobnika) musi dojść przez pętlę Tk
                assert rytm_tray.TrayIcon.signal_existing(), "FindWindow nie znalazł okna zasobnika"
                for _ in range(40):
                    self.root.update()
                    self._tray_pump()
                    if not self.hidden:
                        break
                    time.sleep(0.05)
                assert not self.hidden and self.root.winfo_viewable(), "komunikat postowany nie dotarł przez pętlę Tk"
                items = self._tray_items()
                assert len(items) == 7 and items[0][1].startswith("Schowaj"), items
                print("zasobnik OK")
            for key, cls in (("summary", SummaryDialog), ("settings", SettingsDialog), ("about", AboutDialog),
                             ("suggest", SuggestDialog), ("askml", lambda a: AskMl(a, "Woda"))):
                d = self.open_dialog(key, cls)
                self.root.update()
                d.close()
            for cls in (SleepDialog, CheckinDialog):
                d = cls(self, False)
                self.root.update()
                Dlg.close(d)
            if os.name == "nt":  # rejestr: włącz i od razu wyłącz autostart
                core.set_autostart(True)
                core.set_autostart(False)
                print("autostart OK")
            self.tracker.flush()
            files = core.export_csv(self.store, core.data_dir() / "eksport_smoke", "smoke")
            assert all(f.exists() for f in files)
            print("SMOKE OK")
        except Exception:
            traceback.print_exc()
            core.log.exception("smoke")
            self.exit_code = 1
        finally:
            self.root.after(100, self.quit)


def main(argv=None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    smoke = "--smoke" in argv
    log_path = core.setup_logging()
    core.enable_dpi_awareness()
    if not smoke and not core.acquire_single_instance():
        if rytm_tray.TrayIcon.signal_existing():   # działająca instancja sama pokaże widget (także gdy jest w zasobniku)
            return 0
        r = tk.Tk()
        r.withdraw()
        messagebox.showinfo(APP_NAME, "Rytm Dnia już działa – widget jest na pulpicie albo w zasobniku (ikona przy zegarze).")
        r.destroy()
        return 0
    try:
        app = RytmApp(smoke=smoke)
    except Exception as e:
        core.log.exception("start")
        r = tk.Tk()
        r.withdraw()
        messagebox.showerror(APP_NAME, f"Nie udało się uruchomić: {type(e).__name__}: {e}\nLog: {log_path}")
        r.destroy()
        return 1
    app.run()
    return app.exit_code


if __name__ == "__main__":
    sys.exit(main())
