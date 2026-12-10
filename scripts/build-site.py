#!/usr/bin/env python3
"""Build the GitHub Pages site into _site/.

Copies screens/ as-is and generates an index.html that links to every screen
folder, so nobody has to edit a shared index file (avoids merge collisions).
A screen is "live" if screens/<name>/index.html exists.
"""
import html, re, shutil
from pathlib import Path

root = Path(__file__).resolve().parent.parent
out = root / "_site"
if out.exists():
    shutil.rmtree(out)
shutil.copytree(root / "screens", out / "screens")

def readme_info(folder):
    text = (folder / "README.md").read_text(encoding="utf-8") if (folder / "README.md").exists() else ""
    title = next((l[2:].strip() for l in text.splitlines() if l.startswith("# ")), folder.name)
    m = re.search(r"\|\s*Status\s*\|\s*([^|]+?)\s*\|", text)
    return title, (m.group(1) if m else "—")

items = []
for d in sorted(p for p in (root / "screens").iterdir() if p.is_dir()):
    title, status = readme_info(d)
    live = (d / "index.html").exists()
    link = f'<a href="screens/{d.name}/">{html.escape(title)}</a>' if live else f'<span>{html.escape(title)}</span>'
    badge = "מוכן לצפייה" if live else "עדיין בלי HTML"
    items.append(f'<li class="{"live" if live else "soon"}">{link}'
                 f'<small dir="ltr">{html.escape(d.name)} · {html.escape(status)}</small>'
                 f'<em>{badge}</em></li>')

(out / "index.html").write_text(f"""<!DOCTYPE html>
<html lang="he" dir="rtl"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Jr. — כל המסכים</title>
<style>
body{{margin:0;font-family:"Ploni ML v2 AAA",Arial,sans-serif;background:#f4f5f9;color:#14161f}}
main{{max-width:720px;margin:0 auto;padding:40px 16px}}
h1{{margin:0 0 8px}} p{{color:#4a4f60;margin:0 0 24px}}
ul{{list-style:none;padding:0;margin:0;display:grid;gap:12px}}
li{{background:#fff;border:1px solid #d9dce5;border-radius:16px;padding:16px 20px;display:grid;gap:4px}}
li a{{font-size:1.2rem;font-weight:700;color:#2f5bff;text-decoration:none}}
li span{{font-size:1.2rem;color:#4a4f60}}
li small{{color:#4a4f60;text-align:right}} li em{{font-style:normal;font-size:.9rem}}
li.soon{{opacity:.6}}
</style></head><body><main>
<h1>Jr. — כל המסכים</h1>
<p>הדף מתעדכן אוטומטית: כל תיקייה ב־screens/ שיש בה index.html מקבלת קישור.</p>
<ul>
{chr(10).join(items)}
</ul></main></body></html>
""", encoding="utf-8")
print(f"Built {out} with {len(items)} screens")
