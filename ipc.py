"""Descarga el IPC general nacional del INE y reescribe ipc.json.

Fuente: tabla 24077 «Índice general nacional. Series desde enero de 1961»
(serie IPC290751, base 2025 = 100) y tabla 76125 para las variaciones, que sirven
para verificar el índice y para estimar el último mes si aún no se ha publicado.

Uso:
    python3 ipc.py            # descarga, valida y escribe ipc.json
    python3 build_app.py      # vuelve a generar index.html con la serie nueva

Necesita conexión a internet la primera vez (solo este script; la aplicación no
hace ninguna petición).
"""
import json
import os
import subprocess
import sys

APP = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(APP, ".ipc_cache")
URL_INDICE = "https://servicios.ine.es/wstempus/js/ES/DATOS_TABLA/24077?tip=M&nult=400"
URL_VAR = "https://servicios.ine.es/wstempus/js/ES/DATOS_TABLA/76125?tip=M&nult=40"
SERIE_INDICE = "IPC290751"
SERIE_MENSUAL = "IPC290752"
SERIE_ANUAL = "IPC290750"


def descarga(url, nombre):
    os.makedirs(CACHE, exist_ok=True)
    ruta = os.path.join(CACHE, nombre)
    subprocess.run(["curl", "-sS", "--max-time", "90", url, "-o", ruta], check=True)
    try:
        return json.load(open(ruta, encoding="utf-8"))
    except Exception:
        sys.exit("el INE no ha devuelto JSON válido: mira " + ruta)


def serie(datos, cod):
    s = next((x for x in datos if x.get("COD") == cod), None)
    if not s:
        return {}
    return {(d["Anyo"], d["FK_Periodo"]): d["Valor"] for d in s["Data"]
            if 1 <= d["FK_Periodo"] <= 12}


def main():
    indice = serie(descarga(URL_INDICE, "indice.json"), SERIE_INDICE)
    var = descarga(URL_VAR, "variaciones.json")
    mensual = serie(var, SERIE_MENSUAL)
    anual = serie(var, SERIE_ANUAL)
    if not indice:
        sys.exit("no se ha podido leer el índice del INE")

    # el índice puede ir un mes por detrás de las variaciones: se estima con la
    # variación mensual publicada y se marca como estimado
    estimados = []
    for k in sorted(set(mensual) | set(indice)):
        if k in indice:
            continue
        prev = (k[0], k[1] - 1) if k[1] > 1 else (k[0] - 1, 12)
        if prev in indice and k in mensual:
            indice[k] = round(indice[prev] * (1 + mensual[k] / 100), 3)
            estimados.append(f"{k[0]}-{k[1]:02d}")

    # verificación contra la variación anual publicada
    fallos = []
    comprobados = 0
    for (y, m), publicada in sorted(anual.items()):
        if (y, m) in indice and (y - 1, m) in indice:
            comprobados += 1
            calc = (indice[(y, m)] / indice[(y - 1, m)] - 1) * 100
            if abs(calc - publicada) > 0.06:
                fallos.append((y, m, publicada, round(calc, 2)))
    print("verificación anual: %d meses comprobados, %d discrepancias" % (comprobados, len(fallos)))
    for f in fallos[:10]:
        print("   ", f)
    if comprobados and len(fallos) > comprobados / 10:
        sys.exit("demasiadas discrepancias: no se escribe ipc.json")

    fin = max(indice)
    print("rango IPC:", f"{min(indice)[0]}-01 .. {fin[0]}-{fin[1]:02d}",
          "| puntos:", len(indice), "| estimados:", estimados)

    json.dump(dict(fuente="INE, tabla 24077 (índice general nacional)",
                   base="2025=100", serie=SERIE_INDICE, estimados=estimados,
                   valores={f"{y}-{m:02d}": v for (y, m), v in sorted(indice.items())}),
              open(os.path.join(APP, "ipc.json"), "w", encoding="utf-8"), ensure_ascii=False)
    print("escrito ipc.json · ahora ejecuta:  python3 build_app.py")


if __name__ == "__main__":
    main()
