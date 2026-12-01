# -*- coding: utf-8 -*-
"""Zrzuty wyglądu widgetu na kolorowym tle (CI/Windows): python tools/shot_windows.py <folder_wyjściowy>
Warianty: rozwinięty (szkło alpha) i zwinięty do paska."""
import os
import sys
import time
from datetime import datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))
import tkinter as tk  # noqa: E402

import rytm_core as core  # noqa: E402
import rytm_dnia as ui  # noqa: E402
from PIL import ImageGrab  # noqa: E402

out = Path(sys.argv[1] if len(sys.argv) > 1 else "shots")
out.mkdir(parents=True, exist_ok=True)
core.enable_dpi_awareness()
app = ui.RytmApp(smoke=False)
app.smoke = True
app.autohide = False          # kursor stoi gdzie indziej - bez tego widget zwinąłby się sam
now = datetime.now()
samples = [("chrome.exe", "Trening hybrydowy HYROX – plan na 8 tygodni - Google Chrome"),
           ("chrome.exe", "(3) YouTube - Google Chrome"), ("EXCEL.EXE", "Klienci.xlsx - Excel")]
mono = app.tracker.last_mono
for i in range(4500):
    mono += 2
    app.tracker.tick(now - timedelta(seconds=(4500 - i) * 2), mono, samples[(i // 900) % 3], 0.0, 300)
app.tracker.flush()
app.probe = core.FakeProbe([samples[0]])
for k, n in (("Woda", 3), ("Kawa", 2), ("Herbata", 1), ("Sok", 1), ("Suple", 2)):
    for _ in range(n):
        app.store.add_drink(now - timedelta(hours=1), k, 300)
app.store.add_meal(now - timedelta(hours=3, minutes=10), "Owsianka z bananem i orzechami laskowymi")
app.store.add_checkin(now - timedelta(hours=2), 4, "")
app.refresh_hydration()
app.refresh_last()
app.tick_once()

bg = tk.Toplevel(app.root)
bg.overrideredirect(True)
bg.geometry("900x500+0+0")
cv = tk.Canvas(bg, width=900, height=500, highlightthickness=0)
cv.pack()
cols = ["#e63946", "#f4a261", "#e9c46a", "#2a9d8f", "#457b9d", "#9b5de5"]
for i in range(45):
    cv.create_rectangle(i * 20, 0, i * 20 + 20, 500, fill=cols[i % 6], width=0)
for j in range(8):
    cv.create_text(380, 30 + j * 55, text="TŁO TESTOWE - szkło powinno je przepuszczać", font=("Arial", 20, "bold"), fill="white")
app.root.geometry("+400+60")
app.root.update()
app.root.lift()
print("rozmiar", app.root.winfo_width(), app.root.winfo_height())


def grab(name):
    app.root.update()
    time.sleep(0.4)
    app.root.update()
    img = ImageGrab.grab(bbox=(380, 40, 860, 460))
    img.save(out / f"{name}.png")
    print("zapisano", name, img.size)
    if os.environ.get("SHOT_B64"):  # podgląd przez log CI: JPEG w base64, linie po 3000 znaków
        import base64
        import io

        buf = io.BytesIO()
        img.convert("RGB").save(buf, "JPEG", quality=72)
        b64 = base64.b64encode(buf.getvalue()).decode()
        for i in range(0, len(b64), 3000):
            print(f"SHOT:{name}:{i // 3000:03d}:{b64[i:i + 3000]}")


print("zasobnik:", None if app.tray is None else f"ikona dodana={app.tray.added}")
grab("a_rozwiniety_podpowiedz")
app.hint_skip()
grab("b_rozwiniety")
app.toggle_compact()
app.tick_once()
grab("c_zwiniety")
app.quit()
