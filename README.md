# Panel de nóminas

Aplicación web de un solo archivo que lee tus nóminas en PDF o TXT **dentro del navegador**
y dibuja la evolución de tu salario: neto, bruto, retenciones, pagas extra, retribución
variable, atrasos y poder adquisitivo ajustado por el IPC.

Nada sale de tu equipo. No hay servidor, no hay analítica y no hay peticiones de red:
el fichero se abre con doble clic y todo el proceso ocurre en la propia pestaña. Los
recibos se guardan en el almacenamiento local del navegador (IndexedDB) para que puedas
ir añadiendo meses sin repetir los anteriores.

Se puede usar directamente en <https://jmfontani.github.io/panel-nominas/> o descargando
`index.html` y abriéndolo sin conexión.

## Uso

1. Abre `index.html` (doble clic, o publicarlo en GitHub Pages y entrar por la URL).
2. Arrastra los PDF de tus nóminas sobre la zona de carga, o usa «Elegir ficheros».
   Puedes añadir más en cualquier momento.
3. Las gráficas se generan solas. La tabla «Recibos cargados» dice qué se ha leído bien
   y qué conviene revisar.

También acepta volcados de texto del recibo (celdas separadas por `!`, como los exportan
algunos programas de nómina) y ficheros PDF guardados sin extensión. Los nombres de fichero dan igual: el periodo se saca del
contenido.

## Demostración con datos inventados

En [`demo/`](demo/) hay 140 recibos ficticios —diez años, catorce pagos al año, tres
empresas, un ascenso, un mes de baja, atrasos y salario en especie— para probar el panel
sin usar nóminas reales. El botón **Cargar la demo** los mete en un clic, sin descargar
nada: van incrustados en el propio `index.html`. También puedes arrastrar la carpeta
`demo/nominas/` completa a la zona de carga si prefieres probar el lector con los PDF. El caso está descrito en
[`demo/LEEME.md`](demo/LEEME.md) y el generador (`demo/generar_demo.py`) permite cambiar
salarios o añadir años.

## Qué calcula

- **Evolución mensual**: bruto, neto, deducciones y media móvil de doce meses.
- **Neto real**: cada mes se deflacta con el IPC general nacional de ese mes (INE) y se
  expresa en euros del último mes disponible. La tarjeta de poder adquisitivo añade la
  variación real de cada año y la acumulada.
- **Composición del devengo**: salario base, antigüedad, objetivos/bonus, retribución
  variable, pagas extra, atrasos, dietas, otros y salario en especie.
- **Presión fiscal**: IRPF y cotización anuales, con el tipo medio de retención.
- **Tu última nómina, línea a línea**: reparto del último recibo entre Seguridad Social, IRPF y
  líquido, con cada contingencia (tipo, importe y para qué sirve) tal como aparece en el documento.
- **Coste empresa**: lo que cuesta el puesto (bruto más la cotización de la empresa) y cómo se
  reparte, con la parte de cada una de las contingencias a cargo de la empresa (contingencias
  comunes, desempleo, formación, FOGASA, MEI) y la tuya. Se puede ver para el último recibo o
  para el último año completo. Si el recibo no trae la base de cotización, se estima a partir de
  lo que te descuentan y se indica.
- **Verificación opcional** (casilla en la cabecera): comprueba que cada recibo cuadra consigo
  mismo —bruto menos deducciones igual a líquido, líneas de cotización frente al total de
  aportaciones, signos de los importes, líneas de devengo frente al total devengado, base de
  cotización frente al tope legal del año y etiquetas reconocidas—. Va desactivada por defecto,
  dice qué datos verifica en cada comprobación y avisa de que es una lectura automática que
  puede equivocarse y no sustituye a revisar el PDF original.
- **Entender tu nómina**: guía con el desglose de tu último recibo, el significado de cada
  concepto (qué cotiza y qué tributa), los tipos de cotización del año y cómo funciona la
  retención de IRPF, más cuatro comprobaciones para detectar un error.

## Cómo se leen los recibos

El PDF se abre con [pdf.js](https://mozilla.github.io/pdf.js/) y se extraen las palabras
con su posición. Después:

1. Las palabras se agrupan en filas por su coordenada vertical.
2. Si la cabecera de la tabla trae las columnas `IMPORTE` / `ATRASOS` / `TOTALES`, cada
   importe se asigna a su columna por la posición horizontal.
3. Los conceptos se clasifican con un diccionario de etiquetas habituales en los recibos
   españoles; lo que no reconoce va a «otros».
4. Los totales se buscan por su etiqueta («total devengado», «total a deducir»,
   «líquido a percibir»). Si la maqueta no los trae etiquetados, se resuelven con la
   aritmética `bruto − deducciones = líquido`.
5. Cada recibo se valida solo: si el bruto menos las deducciones no da el líquido, o los
   conceptos no suman el total devengado, se marca con un aviso y se muestra igual, porque
   las cifras son las del documento.

### ¿Sirve con nóminas de otras empresas?

Con las de cualquier gestoría que use un recibo de salarios al uso: etiquetas
reconocibles y cada concepto con su importe en la misma fila. Se ha probado con recibos
de dos proveedores distintos y con dos maquetas muy diferentes (una de ellas sin totales
etiquetados).

No funciona con:

- **PDF escaneados o fotografiados**: no hay texto que extraer. Haría falta OCR, que esta
  aplicación no incluye.
- **Maquetas con el importe en una columna y la etiqueta en otra fila**: el emparejamiento
  falla y el recibo aparece con avisos.
- **Recibos con varios pagadores en el mismo documento**: se leen como un solo recibo.

Cuando falla, lo dice: el fichero aparece como «revisar» con el motivo, y puedes
corregirlo a mano exportando la copia JSON. Si un concepto concreto se clasifica en
«otros», se puede ampliar el diccionario en `parser.js` (constante `CATEGORIAS`).

## Actualizar el IPC

La serie del índice va incrustada en `index.html` (INE, tabla 24077, base 2025 = 100).
Hay dos formas de traer meses nuevos:

- **Reconstruyendo**: `python3 ipc.py` descarga el índice y las variaciones del INE,
  comprueba la variación anual publicada y reescribe `ipc.json`; luego
  `python3 build_app.py` vuelve a generar el fichero. Es la vía recomendada: el dato
  queda en el repositorio y se puede auditar.
- **Desde la aplicación**: el botón «Cargar IPC» acepta un JSON de pares
  `{"2027-01": 106.3}` (o el propio `ipc.json`) y un CSV de líneas `AAAA-MM;índice`.
  Los valores se guardan en el navegador y se superponen a la serie incrustada; el
  botón «Quitar IPC» los elimina. Se rechaza lo que no cuadra: meses mal escritos,
  índices fuera de rango, valores que no coinciden con los meses ya conocidos (otra
  base del índice) y saltos improbables frente al último mes.

Al añadir meses, la referencia pasa a ser el último con índice, así que los valores
«reales» se recalculan en euros de esa fecha. Los meses sin índice publicado se
quedan sin neto real hasta que llegue su dato.

## Datos y privacidad

- No se envía nada a ningún servidor. No hay `fetch`, ni balizas, ni análisis de uso.
- Los recibos quedan en el `IndexedDB` de tu navegador, bajo el origen donde abras el
  fichero. «Vaciar» los borra.
- «Guardar copia» descarga un JSON con lo leído y «Restaurar copia» lo vuelve a cargar:
  sirve para pasar los datos a otro navegador o para no depender del almacenamiento local.
- El repositorio no contiene ningún dato personal: solo el código y la serie del IPC, que
  es pública.

## Estructura

```
index.html            aplicación completa (HTML + CSS + JS + pdf.js + IPC), es lo que se publica
plantilla_app.html    plantilla con marcadores (__PDFJS__, __PARSER__, __WORKER_B64__, __IPC__)
parser.js             lectura y clasificación de los recibos
build_app.py          genera index.html; descarga pdf.js si falta
```

Para regenerar el fichero tras tocar el parser o la plantilla:

```sh
python3 build_app.py
```

El ajuste por inflación usa la serie del IPC general nacional del INE (base 2025 = 100).
Si quieres actualizarla, edita el objeto `IPC` incrustado o vuelve a generar el fichero
con una serie nueva. La aplicación funciona igual sin IPC: las gráficas nominales salen y
las reales se quedan vacías.

## Licencia

El código de este repositorio se publica bajo licencia MIT. Incluye
[pdf.js](https://mozilla.github.io/pdf.js/) 3.11.174, de Mozilla, bajo licencia
Apache 2.0; su aviso de licencia viaja dentro de `index.html`.
