"""Gera a fatura da Alien (A4, PDF) com Pix copia e cola e QR Code.
Uso: python3 gerar_fatura.py fatura.json saida.pdf
"""
import base64, html, json, sys, pathlib
import segno
from pix import brcode, crc16

HERE = pathlib.Path(__file__).parent
FONTS = HERE / "fonts"

def b64(p): return base64.b64encode(pathlib.Path(p).read_bytes()).decode()
def brl(v): return f"{v:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
e = html.escape

def font_faces():
    out = []
    for fam, weights in (("Outfit", (500, 600, 700)), ("Inter", (400, 500, 600))):
        for w in weights:
            p = FONTS / f"{fam.lower()}-latin-{w}-normal.woff2"
            out.append(f"@font-face{{font-family:'{fam}';font-weight:{w};src:url(data:font/woff2;base64,{b64(p)}) format('woff2')}}")
    return "\n".join(out)

def build(c):
    # Código gerado no app da InfinitePay (preferido) ou, sem ele, montado aqui com a chave Pix.
    code = c.get("pix_codigo") or brcode(c["pix_chave"], c["valor"], c["pix_nome"], c["pix_cidade"], c["txid"], c.get("pix_descricao"))
    if crc16(code[:-4]) != code[-4:]:
        raise SystemExit("Código Pix inválido: o CRC no fim do código não confere. Copie o código de novo.")
    if f"54{len(f'{c['valor']:.2f}'):02d}{c['valor']:.2f}" not in code:
        raise SystemExit("O valor dentro do código Pix não bate com o valor da fatura.")
    qr = segno.make(code, error="m")
    qr_svg = qr.svg_inline(scale=1, border=0, dark="#141A17", omitsize=True)
    code_wrapped = "".join(f"{code[i:i+78]}<br>" for i in range(0, len(code), 78))
    itens = "".join(
        f"<tr><td class='desc'>{e(i['descricao'])}</td><td>{e(i['periodo'])}</td><td class='c'>{i['qtd']}</td><td class='r'>{brl(i['valor'])}</td></tr>"
        for i in c["itens"])
    obs = "".join(f"<li>{e(o)}</li>" for o in c.get("observacoes", []))
    return code, f"""<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
{font_faces()}
@page {{ size: A4; margin: 0 }}
* {{ box-sizing: border-box; margin: 0; padding: 0 }}
body {{ width: 210mm; height: 297mm; background: #FCFBF7; font-family: Inter, sans-serif; color: #141A17; padding: 13mm 15mm 0; position: relative }}
.head {{ display: flex; justify-content: space-between; align-items: flex-end; padding-bottom: 5mm; border-bottom: 2.4px solid #17855C }}
.head img {{ height: 17mm }}
.head h1 {{ font-family: Outfit; font-weight: 600; font-size: 30pt; color: #17855C; letter-spacing: -.3px; text-align: right; line-height: 1 }}
.head .n {{ text-align: right; font-size: 9.5pt; color: #3A4540; margin-top: 2.2mm }}
.lbl {{ font-family: Outfit; font-weight: 500; font-size: 8.4pt; letter-spacing: .9px; text-transform: uppercase; color: #3A4540 }}
.meta {{ display: grid; grid-template-columns: repeat(4,1fr); background: #DDF7EA; border-radius: 3.5mm; padding: 4.4mm 5mm; margin-top: 6mm }}
.meta b {{ display: block; font-family: Outfit; font-weight: 600; font-size: 12pt; margin-top: 1.6mm }}
.parts {{ display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; margin-top: 5.5mm }}
.card {{ background: #fff; border: 1px solid #DCE5E0; border-radius: 3.5mm; padding: 5mm 5mm }}
.card .lbl {{ color: #17855C }}
.card h3 {{ font-family: Outfit; font-weight: 600; font-size: 12.6pt; margin: 2mm 0 1.6mm }}
.card p {{ font-size: 9.8pt; color: #3A4540; line-height: 1.5 }}
table {{ width: 100%; border-collapse: separate; border-spacing: 0; margin-top: 5.5mm; border: 1px solid #DCE5E0; border-radius: 3.5mm; overflow: hidden; background: #fff }}
th {{ background: #17855C; color: #fff; font-family: Outfit; font-weight: 600; font-size: 9pt; letter-spacing: .6px; text-transform: uppercase; text-align: left; padding: 4mm 4.5mm }}
td {{ padding: 5mm 4.5mm; font-size: 10.6pt; color: #141A17; vertical-align: middle; border-bottom: 1px solid #EEF2EF }}
td.desc {{ width: 37%; line-height: 1.5 }}
.c {{ text-align: center }} .r {{ text-align: right }}
tr.total td {{ background: #E5F8EE; border-bottom: 0; padding: 5mm 4.5mm }}
tr.total .t1 {{ font-family: Outfit; font-weight: 600; font-size: 12pt }}
tr.total .t2 {{ font-family: Outfit; font-weight: 700; font-size: 17pt; text-align: right }}
.pix {{ margin-top: 5.5mm; border: 2px solid #17855C; border-radius: 4.5mm; background: #fff; padding: 7mm 7mm 6mm }}
.pixtop {{ display: grid; grid-template-columns: 41mm 1fr; gap: 8mm; align-items: start }}
.pixtop svg {{ width: 41mm; height: 41mm; display: block }}
.pix h2 {{ font-family: Outfit; font-weight: 600; font-size: 15pt; margin: 3mm 0 4mm }}
.pixgrid {{ display: grid; grid-template-columns: 1fr 1fr; row-gap: 4.5mm; column-gap: 6mm }}
.pixgrid div b {{ display: block; font-weight: 500; font-size: 10.4pt; margin-top: 1.3mm }}
.copia {{ margin-top: 5mm }}
.copia .code {{ margin-top: 2.2mm; background: #E5F8EE; border-radius: 2.5mm; padding: 3.4mm 4mm; font-family: 'DejaVu Sans Mono', monospace; font-size: 7.6pt; line-height: 1.75; color: #141A17; word-break: break-all }}
.obs {{ margin-top: 6mm }}
.obs h4 {{ font-family: Outfit; font-weight: 600; font-size: 11pt; margin-bottom: 2mm }}
.obs li {{ font-size: 9.6pt; color: #3A4540; margin-left: 4.5mm; line-height: 1.6 }}
.foot {{ position: absolute; left: 15mm; right: 15mm; bottom: 11mm; display: flex; justify-content: space-between; border-top: 1px solid #DCE5E0; padding-top: 4mm; font-size: 9.2pt; color: #3A4540 }}
.foot b {{ font-family: Outfit; font-weight: 600; color: #17855C }}
</style></head><body>
<div class="head"><img src="data:image/png;base64,{b64(HERE / 'logo-alien.png')}" alt="Alien Marketing Inteligente">
<div><h1>Fatura Inteligente</h1><div class="n">nº {e(c['numero'])}</div></div></div>
<div class="meta">
<div><span class="lbl">Fatura nº</span><b>{e(c['numero'])}</b></div>
<div><span class="lbl">Emissão</span><b>{e(c['emissao'])}</b></div>
<div><span class="lbl">Vencimento</span><b>{e(c['vencimento'])}</b></div>
<div><span class="lbl">Referência</span><b>{e(c['referencia'])}</b></div></div>
<div class="parts">
<div class="card"><span class="lbl">Emissor</span><h3>{e(c['emissor']['nome'])}</h3><p>{'<br>'.join(e(x) for x in c['emissor']['linhas'])}</p></div>
<div class="card"><span class="lbl">Cliente</span><h3>{e(c['cliente']['nome'])}</h3><p>{'<br>'.join(e(x) for x in c['cliente']['linhas'])}</p></div></div>
<table><thead><tr><th>Descrição do serviço</th><th>Período</th><th class="c">Qtd.</th><th class="r">Valor (R$)</th></tr></thead>
<tbody>{itens}<tr class="total"><td class="t1" colspan="3">Total a pagar</td><td class="t2">R$ {brl(c['valor'])}</td></tr></tbody></table>
<div class="pix"><div class="pixtop">{qr_svg}<div><h2>Pagamento via Pix</h2><div class="pixgrid">
<div><span class="lbl">Favorecido</span><b>{e(c['favorecido'])}</b></div>
<div><span class="lbl">Chave Pix</span><b>{e(c['pix_chave'])}</b></div>
<div><span class="lbl">Valor</span><b>R$ {brl(c['valor'])}</b></div>
<div><span class="lbl">Vencimento</span><b>{e(c['vencimento'])}</b></div></div></div></div>
<div class="copia"><span class="lbl">Pix copia e cola</span><div class="code">{code_wrapped}</div></div></div>
<div class="obs"><h4>Observações</h4><ul>{obs}</ul></div>
<div class="foot"><b>Agência Alien Marketing Inteligente</b><span>(31) 98470-6088 · @alienmkt_ · alienmkt.com.br</span></div>
</body></html>"""

if __name__ == "__main__":
    cfg = json.loads(pathlib.Path(sys.argv[1]).read_text())
    out = pathlib.Path(sys.argv[2])
    code, page = build(cfg)
    out.with_suffix(".html").write_text(page)
    out.with_suffix(".pix.txt").write_text(code)
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page()
        pg.set_content(page, wait_until="load"); pg.wait_for_timeout(300)
        pg.pdf(path=str(out), format="A4", print_background=True, margin={"top": "0", "bottom": "0", "left": "0", "right": "0"})
        pg.set_viewport_size({"width": 794, "height": 1123}); pg.screenshot(path=str(out.with_suffix(".png")), full_page=True)
        b.close()
    print(code)
