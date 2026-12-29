"""Builds assets/dark.svg and assets/light.svg: the animated terminal profile card.

Edit PROFILE below, then run:  python scripts/build_card.py

The left panel shows scripts/portrait.txt (ASCII art, 92 cols x 52 rows).
If that file is missing, a shaded 3D torus is generated in its place.
"""
from html import escape
from math import cos, sin, pi
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PORTRAIT = ROOT / "scripts" / "portrait.txt"

PROMPT = "anass@devos"
GITHUB_USER = "sanchiiiiiiiiiiiiiiiiiiiii"

# Each row: ("section", title) | ("blank",) | ("kv", key, value) ; keys may be "A.B"
PROFILE = [
    ("head", PROMPT),
    ("kv", "Nom", "Anass Afifi"),
    ("kv", "Rôle", "Développeur web full-stack junior"),
    ("kv", "Origine", "Casablanca, Maroc"),
    ("kv", "Formation", "OFPPT · Dév. Digital Web Full Stack"),
    ("kv", "Statut", "Ouvert aux stages et emplois"),
    ("kv", "Outils", "VS Code, Git, GitHub, Playwright"),
    ("blank",),
    ("kv", "Core.Langages", "JavaScript, TypeScript, PHP, Python"),
    ("kv", "Core.Frontend", "React, Next.js, Three.js, HTML/CSS"),
    ("kv", "Core.Backend", "Laravel, PHP, API REST"),
    ("kv", "Core.BDD", "PostgreSQL, MySQL, MongoDB"),
    ("kv", "Core.Langues", "Arabe, Français, Anglais"),
    ("blank",),
    ("section", "Contact"),
    ("kv", "Grid.Mail", "anasafifi7@gmail.com"),
    ("kv", "Grid.GitHub", GITHUB_USER),
    ("kv", "Grid.Projet", "AFIFI DEV STUDIO (en cours)"),
    ("kv", "Grid.Dispo", "Stage · Emploi · Freelance"),
    ("blank",),
    ("section", "Live Stats"),
    ("text", "Statistiques GitHub en direct plus bas ↓"),
]

VALUE_COL = 32  # column (in monospace chars) where values start

THEMES = {
    "dark": dict(
        ascii_vals=("#22D3EE", "#7C3AED", "#38BDF8"),
        border=("#7C3AED", "#22D3EE", "#10B981"),
        bg=("#0B1120", "#050816"),
        scan=("#22D3EE", "#A5F3FC", "#7C3AED", 0.05, 0.65),
        scanline=("#7DD3FC", 0.05),
        key="#22D3EE", value="#E5E7EB", cc="#475569", head="#7C3AED", accent="#10B981",
        term="#64748B", scanlabel="#F87171", panel="#38BDF8", panel_op=0.7, cursor="#22D3EE",
        bar=("#0B1120", 0.85), dots=("#EF4444", "#F59E0B", "#10B981"), rec="#F87171",
        box=("#0B1120", 0.35, 0.35), textfill="#dbeafe",
        scanrect=(0.7, "screen"), frame=(0.8, "0.5;0.95;0.5"),
    ),
    "light": dict(
        ascii_vals=("#4F46E5", "#7C3AED", "#0EA5E9"),
        border=("#7C3AED", "#0EA5E9", "#059669"),
        bg=("#F8FAFC", "#E2E8F0"),
        scan=("#0EA5E9", "#38BDF8", "#7C3AED", 0.06, 0.55),
        scanline=("#334155", 0.035),
        key="#0284C7", value="#1E293B", cc="#94A3B8", head="#7C3AED", accent="#059669",
        term="#64748B", scanlabel="#DC2626", panel="#0284C7", panel_op=0.75, cursor="#0EA5E9",
        bar=("#FFFFFF", 0.9), dots=("#F87171", "#FBBF24", "#34D399"), rec="#EF4444",
        box=("#FFFFFF", 0.55, 0.4), textfill="#1E293B",
        scanrect=(0.8, "multiply"), frame=(0.75, "0.45;0.9;0.45"),
    ),
}


def torus_ascii(w=92, h=52):
    """Shaded 3D torus, z-buffered, on a ':' background with a '.' halo."""
    char_aspect = 7.55 / 4.24  # row height / column width in the card
    cx, cy = w * 0.47, h * 0.57
    a, b = 1.05, 0.55  # tilt angles
    r1, r2, k2 = 1.0, 2.0, 6.0
    k1 = h * k2 * 0.42 / (r1 + r2)
    zbuf = [[0.0] * w for _ in range(h)]
    lum = [[None] * w for _ in range(h)]
    sa, ca, sb, cb = sin(a), cos(a), sin(b), cos(b)
    light = (-0.45, 0.72, -0.53)
    t = 0.0
    while t < 2 * pi:
        ct, st = cos(t), sin(t)
        p = 0.0
        while p < 2 * pi:
            cp, sp = cos(p), sin(p)
            ox, oy = r2 + r1 * ct, r1 * st
            x = ox * (cb * cp + sa * sb * sp) - oy * ca * sb
            y = ox * (sb * cp - sa * cb * sp) + oy * ca * cb
            z = k2 + ca * ox * sp + oy * sa
            ooz = 1 / z
            xp = int(cx + k1 * ooz * x * char_aspect * 0.80)
            yp = int(cy - k1 * ooz * y * 0.80)
            nx = ct * (cb * cp + sa * sb * sp) - st * ca * sb
            ny = ct * (sb * cp - sa * cb * sp) + st * ca * cb
            nz = ca * ct * sp + st * sa
            l = nx * light[0] + ny * light[1] + nz * light[2]
            if 0 <= xp < w and 0 <= yp < h and ooz > zbuf[yp][xp]:
                zbuf[yp][xp] = ooz
                lum[yp][xp] = l
            p += 0.006
        t += 0.012
    ramp = "-==+++***%%%"
    rows = []
    for j in range(h):
        line = []
        for i in range(w):
            l = lum[j][i]
            if l is not None:
                line.append(ramp[min(len(ramp) - 1, max(0, int((l + 0.35) / 1.35 * len(ramp))))])
                continue
            near = any(
                lum[jj][ii] is not None
                for jj in range(max(0, j - 2), min(h, j + 3))
                for ii in range(max(0, i - 4), min(w, i + 5))
            )
            line.append("." if near else ":")
        rows.append("".join(line))
    return rows


def portrait_lines():
    if PORTRAIT.exists():
        return [l.rstrip("\n") for l in PORTRAIT.read_text(encoding="utf-8").splitlines()]
    rows = torus_ascii()
    PORTRAIT.write_text("\n".join(rows) + "\n", encoding="utf-8")
    return rows


def key_spans(key):
    parts = key.split(".")
    out = []
    for i, part in enumerate(parts):
        if i:
            out.append('<tspan class="cc">.</tspan>')
        out.append(f'<tspan class="key">{escape(part)}</tspan>')
    return "".join(out)


def info_line(row, x, y):
    kind = row[0]
    if kind == "head":
        rule = " -" + "—" * 42 + "-—-"
        return f'<tspan x="{x}" y="{y}" class="head">{escape(row[1])}</tspan><tspan class="cc">{rule}</tspan>'
    if kind == "section":
        rule = " -" + "—" * 44 + "-—-"
        return f'<tspan x="{x}" y="{y}" class="accent">- {escape(row[1])}</tspan><tspan class="cc">{rule}</tspan>'
    if kind == "blank":
        return f'<tspan x="{x}" y="{y}" class="cc">. </tspan>'
    if kind == "text":
        return f'<tspan x="{x}" y="{y}" class="cc">. </tspan><tspan class="value">{escape(row[1])}</tspan>'
    _, key, value = row
    dots = max(3, VALUE_COL - (2 + len(key) + 2) - 1)
    return (
        f'<tspan x="{x}" y="{y}" class="cc">. </tspan>{key_spans(key)}'
        f'<tspan class="cc">: {"." * dots} </tspan><tspan class="value">{escape(value)}</tspan>'
    )


def build(theme_name):
    t = THEMES[theme_name]
    ys = [42] + [66 + 22 * i for i in range(len(PROFILE) - 1)]
    clips, lines = [], []
    for i, (row, y) in enumerate(zip(PROFILE, ys)):
        begin = 0.75 + i * 0.1155
        clips.append(
            f'<clipPath id="lc{i}"><rect x="500" y="{y - 16:.2f}" width="0" height="24">'
            f'<animate attributeName="width" from="0" to="690" dur="0.38s" begin="{begin:.2f}s" fill="freeze"/></rect></clipPath>'
        )
        lines.append(
            f'<g clip-path="url(#lc{i})"><text x="520" y="0" fill="{t["textfill"]}">{info_line(row, 520, y)}</text></g>'
        )
    cursor_y = ys[-1] - 15
    cursor_begin = 0.75 + len(PROFILE) * 0.1155 + 0.4

    ascii_rows = portrait_lines()
    ascii_tspans = "\n".join(
        f'<tspan x="30" y="{79.98 + i * 7.548:.2f}" xml:space="preserve">{escape(r)}</tspan>'
        for i, r in enumerate(ascii_rows)
    )

    a1, a2, a3 = t["ascii_vals"]
    b1, b2, b3 = t["border"]
    s_c, s_hi, s_end, s_lo, s_peak = t["scan"]
    bar_fill, bar_op = t["bar"]
    box_fill, box_fop, box_op = t["box"]
    scan_op, scan_blend = t["scanrect"]
    frame_op, frame_vals = t["frame"]
    d1, d2, d3 = t["dots"]
    mono = "font-family: 'Courier New', Consolas, monospace;"

    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="1180" height="610" viewBox="0 0 1180 610" role="img" aria-label="Anass Afifi, développeur web full-stack junior">
<defs>
  <linearGradient id="asciiGrad" x1="0%" y1="0%" x2="100%" y2="100%">
    <stop offset="0%" stop-color="{a1}"><animate attributeName="stop-color" values="{a1};{a2};{a3};{a1}" dur="9s" repeatCount="indefinite"/></stop>
    <stop offset="100%" stop-color="{a2}"><animate attributeName="stop-color" values="{a2};{a3};{a1};{a2}" dur="9s" repeatCount="indefinite"/></stop>
  </linearGradient>
  <linearGradient id="borderGrad" x1="0%" y1="0%" x2="100%" y2="100%">
    <stop offset="0%" stop-color="{b1}"/><stop offset="50%" stop-color="{b2}"/><stop offset="100%" stop-color="{b3}"/>
  </linearGradient>
  <radialGradient id="bgGlow" cx="30%" cy="20%" r="80%">
    <stop offset="0%" stop-color="{t["bg"][0]}"/><stop offset="100%" stop-color="{t["bg"][1]}"/>
  </radialGradient>
  <linearGradient id="scanGrad" x1="0%" y1="0%" x2="0%" y2="100%">
    <stop offset="0%" stop-color="{s_c}" stop-opacity="0"/>
    <stop offset="45%" stop-color="{s_c}" stop-opacity="{s_lo}"/>
    <stop offset="50%" stop-color="{s_hi}" stop-opacity="{s_peak}"/>
    <stop offset="55%" stop-color="{s_c}" stop-opacity="{s_lo}"/>
    <stop offset="100%" stop-color="{s_end}" stop-opacity="0"/>
  </linearGradient>
  <pattern id="scanlines" width="4" height="4" patternUnits="userSpaceOnUse">
    <rect width="4" height="1" fill="{t["scanline"][0]}" opacity="{t["scanline"][1]}"/>
  </pattern>
  <mask id="revealMask" maskUnits="userSpaceOnUse" x="0" y="0" width="1180" height="620">
    <rect x="0" y="0" width="1180" height="0" fill="#fff">
      <animate attributeName="height" from="0" to="560" dur="2.6s" begin="0.2s" fill="freeze" calcMode="spline" keySplines="0.25 0.1 0.25 1"/>
    </rect>
  </mask>
  {"".join(clips)}
  <style>
    .ascii  {{ {mono} font-size: 7.4px; fill: url(#asciiGrad); letter-spacing: -0.2px; }}
    .key    {{ {mono} font-size: 15px; fill: {t["key"]}; font-weight: bold; }}
    .value  {{ {mono} font-size: 15px; fill: {t["value"]}; }}
    .cc     {{ {mono} font-size: 15px; fill: {t["cc"]}; }}
    .head   {{ {mono} font-size: 17px; fill: {t["head"]}; font-weight: bold; }}
    .accent {{ {mono} font-size: 15px; fill: {t["accent"]}; font-weight: bold; }}
    text, tspan {{ white-space: pre; }}
    .term-label  {{ {mono} font-size: 12px; fill: {t["term"]}; letter-spacing: 0.5px; }}
    .scan-label  {{ {mono} font-size: 10px; fill: {t["scanlabel"]}; letter-spacing: 1px; }}
    .panel-title {{ {mono} font-size: 11px; fill: {t["panel"]}; letter-spacing: 2px; opacity: {t["panel_op"]}; }}
    .cursor-blink {{ fill: {t["cursor"]}; }}
  </style>
</defs>

<rect width="1180" height="610" rx="18" fill="url(#bgGlow)"/>
<rect width="1180" height="610" rx="18" fill="url(#scanlines)"/>

<g id="titlebar">
  <rect x="3" y="3" width="1174" height="34" rx="16" fill="{bar_fill}" fill-opacity="{bar_op}"/>
  <circle cx="24" cy="20" r="5" fill="{d1}"><animate attributeName="opacity" values="1;0.55;1" dur="4s" repeatCount="indefinite"/></circle>
  <circle cx="42" cy="20" r="5" fill="{d2}"><animate attributeName="opacity" values="1;0.55;1" dur="4s" begin="0.3s" repeatCount="indefinite"/></circle>
  <circle cx="60" cy="20" r="5" fill="{d3}"><animate attributeName="opacity" values="1;0.55;1" dur="4s" begin="0.6s" repeatCount="indefinite"/></circle>
  <text x="590" y="25" text-anchor="middle" class="term-label">{escape(PROMPT)} ~ % ./profile.sh --live</text>
  <circle cx="1084" cy="20" r="4" fill="{t["rec"]}"><animate attributeName="opacity" values="1;0.15;1" dur="1.1s" repeatCount="indefinite"/></circle>
  <text x="1094" y="24" class="scan-label">SCANNING</text>
</g>

<g transform="translate(0,38)">
  <rect x="14" y="26" width="488" height="468" rx="14" fill="{box_fill}" fill-opacity="{box_fop}" stroke="url(#borderGrad)" stroke-width="1" opacity="{box_op}"/>
  <rect x="508" y="10" width="655" height="500" rx="14" fill="{box_fill}" fill-opacity="{box_fop}" stroke="url(#borderGrad)" stroke-width="1" opacity="{box_op}"/>
  <text x="30" y="24" class="panel-title">VISUAL.MAP</text>
  <text x="524" y="24" class="panel-title">SYSTEM.INFO</text>

  <g mask="url(#revealMask)">
  <text x="30" y="0" class="ascii">
{ascii_tspans}
  </text>
  </g>

  {"".join(lines)}

  <rect x="522" y="{cursor_y}" width="9" height="16" class="cursor-blink" opacity="0">
    <animate attributeName="opacity" values="0;0;1;0;1;0;1;0" keyTimes="0;0.01;0.02;0.3;0.5;0.7;0.85;1" dur="1.4s" begin="{cursor_begin:.2f}s" repeatCount="indefinite"/>
  </rect>
</g>

<rect x="0" y="-70" width="1180" height="70" fill="url(#scanGrad)" opacity="{scan_op}" style="mix-blend-mode:{scan_blend}">
  <animateTransform attributeName="transform" type="translate" from="0 -70" to="0 680" dur="4.2s" repeatCount="indefinite"/>
</rect>

<rect x="3" y="3" width="1174" height="604" rx="16" fill="none" stroke="url(#borderGrad)" stroke-width="2" opacity="{frame_op}">
  <animate attributeName="opacity" values="{frame_vals}" dur="3.2s" repeatCount="indefinite"/>
</rect>
</svg>
'''


if __name__ == "__main__":
    out = ROOT / "assets"
    out.mkdir(exist_ok=True)
    for name in THEMES:
        (out / f"{name}.svg").write_text(build(name), encoding="utf-8")
        print(f"wrote assets/{name}.svg")
