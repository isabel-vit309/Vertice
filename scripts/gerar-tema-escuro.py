"""Gera src/theme-dark.css: as cores fixas usadas nas classes do front, trocadas pelas equivalentes
do modo escuro quando <html> tem a classe "dark".

O front usa cores direto nas classes (bg-[#F5F8FA], text-[#777777]...). Em vez de reescrever cada
tela, este script varre os .tsx, encontra essas classes e escreve uma regra escura para cada uma.
Rode de novo depois de criar telas com cores novas:  python scripts/gerar-tema-escuro.py
"""
import colorsys
import pathlib
import re

RAIZ = pathlib.Path(__file__).resolve().parent.parent
SRC = RAIZ / "src"
SAIDA = SRC / "theme-dark.css"

# Superfícies do modo escuro.
PAGINA = "#111418"      # fundo da página (claro: #F5F8FA)
CARTAO = "#1B1F24"      # cartões, campos e janelas (claro: branco)
SUAVE = "#232930"       # fundos sutis dentro de cartões (claro: #F5F5F5, #F7F9FA...)
BORDA = "#2E353D"
BORDA_MEDIA = "#4A525A"

PREFIXOS = {
    "bg": "background-color",
    "text": "color",
    "border": "border-color",
    "border-t": "border-top-color",
    "border-b": "border-bottom-color",
    "border-l": "border-left-color",
    "border-r": "border-right-color",
    "ring": "--tw-ring-color",
    "outline": "outline-color",
    "fill": "fill",
    "stroke": "stroke",
    "accent": "accent-color",
    "divide": "border-color",
}
PSEUDO = {
    "hover": ":hover",
    "focus": ":focus",
    "focus-visible": ":focus-visible",
    "focus-within": ":focus-within",
    "active": ":active",
    "disabled": ":disabled",
    "placeholder": "::placeholder",
}

CLASSE = re.compile(
    r"(?<![\w-])((?:(?:hover|focus|focus-visible|focus-within|active|disabled|placeholder):)*)"
    r"(bg|text|border-[trbl]|border|ring|outline|fill|stroke|accent|divide)-\[#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})\]"
)


def rgb(hexa):
    h = hexa if len(hexa) == 6 else "".join(c * 2 for c in hexa)
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def hexa(r, g, b):
    return "#{:02X}{:02X}{:02X}".format(*(max(0, min(255, round(v))) for v in (r, g, b)))


def luminancia(c):
    def canal(v):
        v /= 255
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = (canal(v) for v in c)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def saturacao(c):
    return (max(c) - min(c)) / max(c) if max(c) else 0


def matiz_escura(c, claridade):
    """Mesma matiz e saturação moderada, com a claridade pedida (para tons coloridos)."""
    h, l, s = colorsys.rgb_to_hls(*(v / 255 for v in c))
    r, g, b = colorsys.hls_to_rgb(h, claridade, min(s, 0.55))
    return hexa(r * 255, g * 255, b * 255)


def escuro(prop, cor):
    c = rgb(cor)
    L = luminancia(c)
    s = saturacao(c)
    viva = s > 0.45 and 0.08 < L < 0.65  # laranja da marca, verdes, azuis...

    if prop == "text":
        if viva or (s > 0.3 and L < 0.65):
            # Cores de destaque: as muito escuras ficam claras o bastante para o fundo escuro.
            return cor if L > 0.18 else matiz_escura(c, 0.72)
        if L < 0.02:
            return "#ECEEF0"
        if L < 0.06:
            return "#D7DADD"
        if L < 0.15:
            return "#B4BAC0"
        if L < 0.35:
            return "#9AA1A8"
        return "#7C838A"

    if prop in ("bg",):
        if viva:
            return cor
        if L > 0.8:
            if s < 0.03:
                if cor.upper() == "FFFFFF":
                    return CARTAO
                if cor.upper() == "F5F8FA":
                    return PAGINA
                return SUAVE
            # tons claros coloridos (laranja claro, verde claro...) viram o mesmo tom, escuro
            return matiz_escura(c, 0.17)
        if L > 0.3:
            return "#3A4149" if s < 0.1 else matiz_escura(c, 0.3)
        return cor

    # bordas, anéis, contornos, preenchimentos
    if viva:
        return cor
    if L > 0.6:
        return BORDA if s < 0.1 else matiz_escura(c, 0.28)
    if L > 0.2:
        return BORDA_MEDIA
    return cor


def escapar(classe):
    return re.sub(r"([:\[\]#/.%])", r"\\\1", classe)


def regras():
    encontradas = set()
    for arquivo in SRC.rglob("*.tsx"):
        for variante, prefixo, cor in CLASSE.findall(arquivo.read_text(encoding="utf-8")):
            encontradas.add((variante, prefixo, cor))
    linhas = []
    for variante, prefixo, cor in sorted(encontradas, key=lambda t: (t[1], t[2].upper(), t[0])):
        classe = f"{variante}{prefixo}-[#{cor}]"
        tipo = "text" if prefixo == "text" else "bg" if prefixo == "bg" else "outro"
        novo = escuro(tipo, cor)
        if novo.lstrip("#").upper() == cor.upper() and len(cor) == 6:
            continue
        pseudo = "".join(PSEUDO[v] for v in variante.split(":") if v)
        seletor = f".dark .{escapar(classe)}{pseudo}"
        if prefixo == "divide":
            seletor = f".dark .{escapar(classe)} > *"
        linhas.append(f"{seletor} {{ {PREFIXOS[prefixo]}: {novo}; }}")
    return linhas


FIXAS = f"""
/* Gerado por scripts/gerar-tema-escuro.py. Não edite à mão: rode o script de novo. */
.dark {{ color-scheme: dark; }}
.dark body {{ background-color: {PAGINA}; color: #E6E8EB; }}

/* Classes comuns do Tailwind */
.dark .bg-white {{ background-color: {CARTAO}; }}
.dark .bg-red-50 {{ background-color: #3B1E1E; }}
.dark .text-red-700, .dark .text-red-600 {{ color: #F5A3A3; }}
.dark .hover\\:bg-red-50:hover {{ background-color: #3B1E1E; }}
.dark .border-red-200, .dark .border-red-100, .dark .border-red-300 {{ border-color: #6B2E2E; }}
.dark .bg-green-50, .dark .bg-emerald-50 {{ background-color: #15301F; }}
.dark .text-green-700, .dark .text-green-800, .dark .text-emerald-700 {{ color: #86E0A8; }}
.dark .border-green-100 {{ border-color: #24503A; }}
.dark .bg-amber-50 {{ background-color: #33280F; }}
.dark .text-amber-700 {{ color: #F2C46B; }}
.dark .bg-slate-100 {{ background-color: {SUAVE}; }}
.dark .text-slate-600, .dark .text-slate-700, .dark .text-neutral-600, .dark .text-neutral-500 {{ color: #B4BAC0; }}
.dark .text-indigo-700 {{ color: #A5B4FC; }}
.dark .bg-black\\/40, .dark .bg-black\\/50 {{ background-color: rgb(0 0 0 / 0.65); }}

/* Logo (PNG com fundo branco): inverte para o texto ficar claro, gira a matiz para o símbolo
   continuar laranja e "screen" some com o fundo, que virou preto. */
.dark img[src*="VerticeLogo"] {{ filter: invert(1) hue-rotate(180deg); mix-blend-mode: screen; }}

/* Mapa do passaporte (Leaflet): escurece os blocos do mapa e os controles */
.dark .leaflet-tile-pane {{ filter: invert(1) hue-rotate(180deg) brightness(0.9) contrast(0.9); }}
.dark .leaflet-container {{ background: {PAGINA}; }}
.dark .leaflet-bar a, .dark .leaflet-control-attribution {{ background-color: {CARTAO}; color: #B4BAC0; border-color: {BORDA}; }}
.dark .leaflet-control-attribution a {{ color: #F08C76; }}

/* Gráficos (cores em atributos SVG e estilos inline) */
.dark svg [stroke="#EEF0F2"] {{ stroke: {BORDA}; }}
.dark svg [stroke="#C9CED3"] {{ stroke: {BORDA_MEDIA}; }}
.dark svg circle[stroke="#FFFFFF"] {{ stroke: {CARTAO}; }}
.dark svg text[fill="#444444"] {{ fill: #E6E8EB; stroke: {CARTAO}; }}
.dark svg [stroke="#2D5DB8"] {{ stroke: #5B8DEF; }}
.dark [style*="background: rgb(45, 93, 184)"] {{ background: #5B8DEF !important; }}

/* Cor do nome de cada autor nas comunidades (estilo inline) */
.dark [style*="color: rgb(175, 80, 57)"] {{ color: #F08C76 !important; }}
.dark [style*="color: rgb(45, 93, 184)"] {{ color: #8AB4F8 !important; }}
.dark [style*="color: rgb(29, 122, 85)"] {{ color: #5FD3A0 !important; }}
.dark [style*="color: rgb(114, 80, 244)"] {{ color: #B4A0FF !important; }}
.dark [style*="color: rgb(181, 101, 29)"] {{ color: #F0B070 !important; }}
.dark [style*="color: rgb(163, 54, 111)"] {{ color: #F08CC0 !important; }}
"""

if __name__ == "__main__":
    corpo = regras()
    SAIDA.write_text(FIXAS.lstrip() + "\n/* Cores das classes encontradas nos componentes */\n" + "\n".join(corpo) + "\n",
                     encoding="utf-8")
    print(f"{SAIDA.relative_to(RAIZ)}: {len(corpo)} regras")
