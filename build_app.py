"""Genera el HTML único y autocontenido del panel de nóminas.

Empotra pdf.js, su worker (en base64 para esquivar el aislamiento de ficheros) y
la serie del IPC. El resultado no incluye ningún dato personal ni hace peticiones
de red: se puede abrir con doble clic o publicar en GitHub Pages.

Uso:  python3 build_app.py
"""
import base64
import json
import os
import subprocess

APP = os.path.dirname(os.path.abspath(__file__))
BASE = os.path.dirname(APP)
FUENTES = os.path.join(APP, "app_fuentes")
LIB = os.path.join(FUENTES, "pdf.min.js")
WORKER = os.path.join(FUENTES, "pdf.worker.min.js")
VERSION_PDFJS = "3.11.174"
CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/" + VERSION_PDFJS


def descarga_fuentes():
    if os.path.exists(LIB) and os.path.exists(WORKER):
        return
    os.makedirs(FUENTES, exist_ok=True)
    print("descargando pdf.js", VERSION_PDFJS)
    subprocess.run(["curl", "-sSL", f"{CDN}/pdf.min.js", "-o", LIB], check=True)
    subprocess.run(["curl", "-sSL", f"{CDN}/pdf.worker.min.js", "-o", WORKER], check=True)


def main():
    descarga_fuentes()
    plantilla = open(os.path.join(APP, "plantilla_app.html"), encoding="utf-8").read()
    parser = open(os.path.join(APP, "parser.js"), encoding="utf-8").read()
    lib = open(LIB, encoding="utf-8").read()
    worker = base64.b64encode(open(WORKER, "rb").read()).decode()

    ruta_ipc = os.path.join(APP, "ipc.json")
    if not os.path.exists(ruta_ipc):
        ruta_ipc = os.path.join(BASE, "ipc.json")
    if os.path.exists(ruta_ipc):
        ipc = json.load(open(ruta_ipc))
        serie = {k: v for k, v in ipc["valores"].items() if k >= "2001-01"}
    else:
        serie = {}
        print("aviso: no hay ipc.json; el panel saldrá sin ajuste por inflación")

    ruta_demo = os.path.join(APP, "demo", "datos_demo_app.json")
    demo = "[]"
    if os.path.exists(ruta_demo):
        demo = open(ruta_demo, encoding="utf-8").read()

    html = (plantilla
            .replace("__PDFJS__", lib)
            .replace("__PARSER__", parser)
            .replace("__WORKER_B64__", worker)
            .replace("__IPC__", json.dumps(serie, separators=(",", ":")))
            .replace("__DEMO__", demo))
    destino = os.path.join(APP, "index.html")
    open(destino, "w", encoding="utf-8").write(html)
    print("escrito", destino, "·", round(len(html) / 1024 / 1024, 2), "MB")


if __name__ == "__main__":
    main()
