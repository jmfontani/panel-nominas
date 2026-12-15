"""Genera un conjunto de nóminas ficticias para demostrar el panel.

Diez años (2016-2025), catorce pagos por año (doce mensualidades y dos pagas
extra), tres empresas y una carrera con ascenso, un mes de incapacidad temporal,
atrasos de convenio, dietas, retribución variable y salario en especie.

Todos los datos son inventados: la persona, las empresas, los CIF, el CCC, el
NAF y la cuenta son marcadores evidentes (NIF 00000000T, IBAN con ceros). Los
importes son plausibles pero no corresponden a nadie.

Uso:  python3 generar_demo.py [carpeta_salida]
Escribe los PDF en <carpeta_salida>/nominas/ y el detalle en datos_demo.json.
"""
import json
import os
import sys

import fitz

# --------------------------------------------------------------------------- caso
# Cada año define el salario base mensual (12 pagas), la paga extra (junio y
# diciembre), el plus de convenio, la retención de IRPF y, si toca, conceptos
# puntuales.
ANIOS = {
    2016: dict(empresa="A", puesto="Analista", sb=1500.00, extra=1500.00, plus=45.00, irpf=15.00, var=0),
    2017: dict(empresa="A", puesto="Analista", sb=1522.50, extra=1522.50, plus=45.00, irpf=15.40, var=0),
    2018: dict(empresa="A", puesto="Analista", sb=1546.86, extra=1546.86, plus=50.00, irpf=16.10, var=350.00),
    2019: dict(empresa="B", puesto="Analista senior", sb=2285.71, extra=2285.71, plus=0.00, irpf=18.60, var=600.00),
    2020: dict(empresa="B", puesto="Analista senior", sb=2331.43, extra=2331.43, plus=0.00, irpf=19.10, var=600.00),
    2021: dict(empresa="B", puesto="Analista senior", sb=2378.06, extra=2378.06, plus=0.00, irpf=19.70, var=600.00),
    2022: dict(empresa="B", puesto="Responsable de equipo", sb=2735.00, extra=2735.00, plus=0.00, irpf=22.30, var=1200.00),
    2023: dict(empresa="C", puesto="Responsable de datos", sb=3714.29, extra=3714.29, plus=0.00, irpf=25.20, var=1800.00),
    2024: dict(empresa="C", puesto="Responsable de datos", sb=3825.71, extra=3825.71, plus=0.00, irpf=26.10, var=1800.00),
    2025: dict(empresa="C", puesto="Responsable de datos", sb=3940.00, extra=3940.00, plus=0.00, irpf=26.80, var=1800.00),
}

EMPRESAS = {
    "A": dict(nombre="Consultora Ejemplo, S.L.", cif="B-00000001", ccc="28000000011",
              domicilio="Calle de Ejemplo 12, 28001 Madrid"),
    "B": dict(nombre="Servicios Digitales Ejemplo, S.A.", cif="B-00000002", ccc="28000000022",
              domicilio="Avenida de la Muestra 45, 28020 Madrid"),
    "C": dict(nombre="Tecnología Aplicada Ejemplo, S.L.", cif="B-00000003", ccc="28000000033",
              domicilio="Plaza del Modelo 3, 28010 Madrid"),
}

TRABAJADOR = dict(nombre="ANA PERSONA DE EJEMPLO", nif="00000000T", naf="000000000000",
                  iban="ES00 0000 0000 0000 0000 0000", categoria="Grupo 1")

# hitos de la carrera
ASCENSO = (2022, 7)             # en julio de 2022 pasa a responsable
CAMBIO_B = (2019, 3)            # marzo de 2019: segunda empresa
CAMBIO_C = (2023, 1)            # enero de 2023: tercera empresa
BAJA_IT = (2021, 5)             # mayo de 2021: incapacidad temporal
ATRASOS = (2024, 3)             # marzo de 2024: atrasos de convenio
DIETAS = [(2019, 10), (2023, 6), (2025, 11)]
EXTRAS = (6, 12)                # meses en los que se abona la paga extra

DIAS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
         "septiembre", "octubre", "noviembre", "diciembre"]


def dos(x):
    return round(x + 1e-9, 2)


def nomina_anual(anio, mes):
    """Devuelve (empresa, puesto, devengos, bonificación, irpf_pct, base_cot)."""
    p = dict(ANIOS[anio])
    if anio == 2019 and mes < CAMBIO_B[1]:
        p = dict(ANIOS[2018])          # enero y febrero de 2019 siguen en la empresa A
        puesto = p["puesto"]
        empresa = "A"
    else:
        empresa, puesto = p["empresa"], p["puesto"]
    # el ascenso cambia el salario a partir de julio
    if anio == 2022 and mes < ASCENSO[1]:
        p["sb"] = 2378.06 * 1.02
        p["extra"] = p["sb"]
        puesto = "Analista senior"
    return empresa, puesto, p


def conceptos(anio, mes):
    """Lista de (etiqueta, importe, atrasos) del recibo mensual."""
    if (anio, mes) in [(y, m) for y in (2016,) for m in ()]:
        pass
    empresa, puesto, p = nomina_anual(anio, mes)
    filas = [("Salario base", dos(p["sb"]), 0.0)]
    if p["plus"]:
        filas.append(("Plus convenio", dos(p["plus"]), 0.0))
    # retribución variable: se paga en marzo, junio?, septiembre y diciembre
    if p["var"] and mes in (3, 9):
        filas.append(("Retribución variable", dos(p["var"] / 2), 0.0))
    # dietas en meses sueltos
    if (anio, mes) in DIETAS:
        filas.append(("Dietas", 180.00, 0.0))
    # atrasos de convenio, en su columna
    if (anio, mes) == ATRASOS:
        filas.append(("Atrasos convenio 2023", 452.18, 0.0))
    # objetivos del año anterior, pagados en febrero
    if mes == 2 and anio >= 2023:
        filas.append(("Objetivos ejercicio anterior", {2023: 2500.0, 2024: 3000.0, 2025: 3500.0}[anio], 0.0))
    # incapacidad temporal
    if (anio, mes) == BAJA_IT:
        filas = [("Salario base", dos(p["sb"] * 0.35), 0.0),
                 ("Prestación incapacidad temporal", dos(p["sb"] * 0.45), 0.0),
                 ("Complemento incapacidad temporal", dos(p["sb"] * 0.20), 0.0)]
    return empresa, puesto, p, filas


def especie(anio, mes, empresa):
    """Retribución en especie: solo en la tercera empresa y fuera de las extras."""
    if empresa != "C" or mes in EXTRAS:
        return []
    return [("Seguro médico", 42.00), ("Vale comida", 120.00)]


def calcula(anio, mes, es_extra):
    empresa, puesto, p, filas = conceptos(anio, mes)
    esp = especie(anio, mes, empresa)
    if es_extra:
        devengos = [("Paga extra de " + ("verano" if mes == 6 else "Navidad"), dos(p["extra"]), 0.0)]
    else:
        devengos = filas
    bruto = dos(sum(v for _, v, _ in devengos) + sum(a for _, _, a in devengos))
    # base de cotización: la mensualidad más la parte proporcional de las extras
    if es_extra:
        base = 0.0
        cot = 0.0
    else:
        base = dos((p["sb"] + p["plus"]) * 14 / 12) if not (anio, mes) == BAJA_IT else dos(p["sb"] * 14 / 12)
        cot = dos(base * (4.70 + 1.55 + 0.10) / 100)
    irpf = dos((bruto - cot) * p["irpf"] / 100)
    total_ded = dos(cot + irpf)
    neto = dos(bruto - total_ded)
    base_irpf = dos(bruto - cot)
    return dict(empresa=empresa, puesto=puesto, devengos=devengos, especie=esp, bruto=bruto,
                base_cot=base, cot=cot, irpf_pct=p["irpf"], irpf=irpf, ded=total_ded,
                neto=neto, base_irpf=base_irpf, extra=es_extra)


# --------------------------------------------------------------------------- pdf
ANCHO = 595.0
IZQ = 46.0
COL_ETQ = 52.0
COL_PCT = 372.0      # borde derecho de la columna de porcentajes
COL_IMP = 425.0      # borde derecho de la columna de importes
COL_ATR = 480.0
COL_TOT = 540.0


def ancho(txt, size, negrita=False):
    return fitz.get_text_length(txt, fontname="hebo" if negrita else "helv", fontsize=size)


def escribe(pag, x, y, txt, size=8, negrita=False, derecha=False, color=0):
    if derecha:
        x = x - ancho(txt, size, negrita)
    pag.insert_text((x, y), txt, fontname="hebo" if negrita else "helv",
                    fontsize=size, color=(color, color, color))


def linea(pag, y, x0=IZQ, x1=550.0, grosor=0.4, tono=0.55):
    pag.draw_line((x0, y), (x1, y), color=(tono, tono, tono), width=grosor)


def recibo_pdf(ruta, anio, mes, datos):
    pag = fitz.open()
    pagina = pag.new_page(width=ANCHO, height=842)
    emp = EMPRESAS[datos["empresa"]]
    dias = DIAS[mes - 1]

    escribe(pagina, IZQ, 46, "RECIBO INDIVIDUAL JUSTIFICATIVO DEL PAGO DE SALARIOS", 10.5, True)
    linea(pagina, 52, grosor=0.8, tono=0.2)

    # empresa y trabajador
    y = 68
    escribe(pagina, IZQ, y, "EMPRESA", 7, True)
    escribe(pagina, 300, y, "TRABAJADOR", 7, True)
    y += 11
    escribe(pagina, IZQ, y, emp["nombre"], 8.5, True)
    escribe(pagina, 300, y, TRABAJADOR["nombre"], 8.5, True)
    for etq_a, val_a, etq_b, val_b in [
        ("CIF", emp["cif"], "NIF", TRABAJADOR["nif"]),
        ("C.C.C.", emp["ccc"], "N.A.F.", TRABAJADOR["naf"]),
        ("Domicilio", emp["domicilio"], "Categoría", TRABAJADOR["categoria"]),
        ("", "", "Puesto", datos["puesto"]),
    ]:
        y += 10
        if etq_a:
            escribe(pagina, IZQ, y, etq_a, 7, color=0.35)
            escribe(pagina, IZQ + 42, y, val_a, 7.5)
        if etq_b:
            escribe(pagina, 300, y, etq_b, 7, color=0.35)
            escribe(pagina, 300 + 52, y, val_b, 7.5)
    y += 10
    escribe(pagina, IZQ, y, "Cuenta de abono", 7, color=0.35)
    escribe(pagina, IZQ + 62, y, TRABAJADOR["iban"], 7.5)

    # periodo
    y += 20
    etiqueta = "Paga extra" if datos["extra"] else "Mensual"
    escribe(pagina, IZQ, y, f"Periodo de liquidación: del 01 de {MESES[mes - 1]} al {dias} de {MESES[mes - 1]} de {anio}", 8)
    escribe(pagina, 470, y, f"Liquidación: {etiqueta}", 8, derecha=True)
    y += 10
    escribe(pagina, IZQ, y, f"Número de días: {dias}", 8)
    escribe(pagina, 470, y, f"Fecha de abono: {dias:02d}/{mes:02d}/{anio}", 8, derecha=True)

    # cabecera de la tabla
    y += 20
    linea(pagina, y - 10, grosor=0.6, tono=0.3)
    escribe(pagina, COL_ETQ, y, "I. DEVENGOS", 8, True)
    escribe(pagina, COL_IMP, y, "IMPORTE", 7.5, True, derecha=True)
    escribe(pagina, COL_ATR, y, "ATRASOS", 7.5, True, derecha=True)
    escribe(pagina, COL_TOT, y, "TOTALES", 7.5, True, derecha=True)
    linea(pagina, y + 4, grosor=0.4, tono=0.3)

    y += 17
    for etq, imp, atr in datos["devengos"]:
        escribe(pagina, COL_ETQ, y, etq, 8)
        if imp:
            escribe(pagina, COL_IMP, y, f"{imp:,.2f}".replace(",", "@").replace(".", ",").replace("@", "."), 8, derecha=True)
        if atr:
            escribe(pagina, COL_ATR, y, f"{atr:,.2f}".replace(",", "@").replace(".", ",").replace("@", "."), 8, derecha=True)
        total = dos(imp + atr)
        escribe(pagina, COL_TOT, y, f"{total:,.2f}".replace(",", "@").replace(".", ",").replace("@", "."), 8, derecha=True)
        y += 13

    # retribución en especie (informativa, fuera del total devengado)
    if datos["especie"]:
        y += 4
        escribe(pagina, COL_ETQ, y, "Retribución en especie", 7.5, color=0.35)
        y += 12
        for etq, imp in datos["especie"]:
            escribe(pagina, COL_ETQ + 8, y, etq, 7.5)
            escribe(pagina, COL_IMP, y, f"{imp:,.2f}".replace(",", "@").replace(".", ",").replace("@", "."), 7.5, derecha=True)
            escribe(pagina, COL_TOT, y, f"{imp:,.2f}".replace(",", "@").replace(".", ",").replace("@", "."), 7.5, derecha=True)
            y += 11

    # total devengado
    y += 4
    linea(pagina, y - 5, grosor=0.4, tono=0.4)
    escribe(pagina, 300, y + 9, "A. TOTAL DEVENGADO", 8.5, True)
    escribe(pagina, COL_TOT, y + 9, f"{datos['bruto']:,.2f}".replace(",", "@").replace(".", ",").replace("@", "."), 8.5, True, derecha=True)
    linea(pagina, y + 13, grosor=0.5, tono=0.3)

    # deducciones
    y += 32
    escribe(pagina, COL_ETQ, y, "II. DEDUCCIONES", 8, True)
    escribe(pagina, COL_PCT, y, "TIPO", 7, True, derecha=True)
    escribe(pagina, COL_IMP, y, "IMPORTE", 7.5, True, derecha=True)
    linea(pagina, y + 4, grosor=0.35, tono=0.45)
    y += 15

    def fmt(v):
        return f"{v:,.2f}".replace(",", "@").replace(".", ",").replace("@", ".")

    if datos["cot"]:
        base = datos["base_cot"]
        for etq, tipo in [("1. Contingencias comunes", 4.70), ("2. Desempleo", 1.55),
                          ("3. Formación profesional", 0.10)]:
            escribe(pagina, COL_ETQ, y, etq, 8)
            escribe(pagina, COL_PCT, y, f"{tipo:,.2f}".replace(".", ","), 8, derecha=True)
            escribe(pagina, COL_IMP, y, fmt(dos(base * tipo / 100)), 8, derecha=True)
            y += 12
        escribe(pagina, COL_ETQ, y, "Total aportaciones", 8, color=0.35)
        escribe(pagina, COL_IMP, y, fmt(datos["cot"]), 8, derecha=True)
        y += 14

    escribe(pagina, COL_ETQ, y, "4. Impuesto sobre la renta de las personas físicas", 8)
    escribe(pagina, COL_PCT, y, f"{datos['irpf_pct']:,.2f}".replace(".", ","), 8, derecha=True)
    escribe(pagina, COL_IMP, y, fmt(datos["irpf"]), 8, derecha=True)
    y += 16

    escribe(pagina, 300, y, "TOTAL A DEDUCIR", 8.5, True)
    escribe(pagina, COL_TOT, y, fmt(datos["ded"]), 8.5, True, derecha=True)
    linea(pagina, y + 4, grosor=0.5, tono=0.3)

    # líquido
    y += 24
    pagina.draw_rect(fitz.Rect(300, y - 11, 550, y + 6), color=(0.3, 0.3, 0.3), width=0.6)
    escribe(pagina, 306, y, "LÍQUIDO TOTAL A PERCIBIR", 9, True)
    escribe(pagina, COL_TOT, y, fmt(datos["neto"]), 9.5, True, derecha=True)

    # bases
    y += 30
    linea(pagina, y - 8, grosor=0.35, tono=0.5)
    escribe(pagina, COL_ETQ, y, "DETERMINACIÓN DE LAS BASES DE COTIZACIÓN", 7.5, True)
    y += 13
    escribe(pagina, COL_ETQ, y, "Base de cotización", 7.5)
    escribe(pagina, COL_IMP, y, fmt(datos["base_cot"]), 7.5, derecha=True)
    escribe(pagina, COL_ETQ, y + 11, "Base sujeta a retención del IRPF", 7.5)
    escribe(pagina, COL_IMP, y + 11, fmt(datos["base_irpf"]), 7.5, derecha=True)

    escribe(pagina, IZQ, 812, "Documento ficticio generado para demostrar el panel de nóminas. "
                              "No corresponde a ninguna persona ni empresa real.", 7, color=0.45)

    pag.save(ruta)
    pag.close()


# --------------------------------------------------------------------------- main
def main():
    destino = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
    carpeta = os.path.join(destino, "nominas")
    os.makedirs(carpeta, exist_ok=True)

    detalle = []
    for anio in sorted(ANIOS):
        for mes in range(1, 13):
            for es_extra in ([False, True] if mes in EXTRAS else [False]):
                d = calcula(anio, mes, es_extra)
                nombre = f"{anio}-{mes:02d}{'_paga-extra' if es_extra else ''}_{EMPRESAS[d['empresa']]['nombre'].split(',')[0].lower().replace(' ', '-')}.pdf"
                recibo_pdf(os.path.join(carpeta, nombre), anio, mes, d)
                detalle.append(dict(
                    archivo=nombre, anio=anio, mes=mes, extra=es_extra,
                    empresa=EMPRESAS[d["empresa"]]["nombre"], puesto=d["puesto"],
                    bruto=d["bruto"], cotizacion=d["cot"], irpf=d["irpf"],
                    irpf_pct=d["irpf_pct"], deducciones=d["ded"], neto=d["neto"],
                    base_cotizacion=d["base_cot"], base_irpf=d["base_irpf"],
                    devengos=[dict(concepto=e, importe=i, atrasos=a) for e, i, a in d["devengos"]],
                    especie=[dict(concepto=e, importe=i) for e, i in d["especie"]],
                ))

    with open(os.path.join(destino, "datos_demo.json"), "w", encoding="utf-8") as f:
        json.dump(dict(descripcion="Nóminas ficticias 2016-2025, 14 pagos al año, tres empresas",
                       trabajador=TRABAJADOR, empresas=list(EMPRESAS.values()),
                       recibos=detalle), f, ensure_ascii=False, indent=1)

    print(f"{len(detalle)} recibos en {carpeta}")
    total = sum(d["neto"] for d in detalle)
    print(f"neto acumulado de los diez años: {total:,.2f} €")


if __name__ == "__main__":
    main()
