# Nóminas ficticias para probar el panel

Ciento cuarenta recibos inventados: diez años (2016-2025) a catorce pagos por año
(doce mensualidades más la paga de verano y la de Navidad), con tres empresas
distintas y una carrera que va cambiando.

Todo es ficticio. La persona, las empresas, los CIF, el número de afiliación y la
cuenta son marcadores evidentes (`00000000T`, CIF `B-00000001`, IBAN con ceros),
y los importes son plausibles pero no corresponden a nadie. Cada recibo lo dice
al pie.

## El caso

Ana Persona de Ejemplo empieza en 2016 como analista en **Consultora Ejemplo,
S.L.**, con 21.000 € brutos anuales. En marzo de 2019 cambia a **Servicios
Digitales Ejemplo, S.A.**, donde sube a 32.000 €; en julio de 2022 la ascienden a
responsable de equipo. En enero de 2023 vuelve a cambiar, esta vez a
**Tecnología Aplicada Ejemplo, S.L.**, como responsable de datos y cerca de
52.000 €.

A lo largo de los diez años el panel debería enseñar:

- **Tres saltos de empresa** en marzo de 2019 y enero de 2023, y el ascenso de
  julio de 2022 dentro de la segunda.
- **Catorce pagos al año**: los meses de junio y diciembre llevan dos recibos, la
  mensualidad y la paga extra, que se suman en el mismo mes.
- **Un mes de incapacidad temporal**, mayo de 2021, con el devengo partido entre
  salario, prestación y complemento.
- **Objetivos del año anterior** pagados en febrero de 2023, 2024 y 2025, que es
  el pico que aparece al principio de cada año.
- **Retribución variable** en marzo y septiembre desde 2018.
- **Atrasos de convenio** en marzo de 2024.
- **Dietas** en octubre de 2019, junio de 2023 y noviembre de 2025.
- **Salario en especie** desde 2023 (seguro médico y vale comida), que aparece en
  la composición pero no suma en el total devengado.

## Cómo usarlo

La vía rápida es el botón **Cargar la demo** del panel: los 140 recibos van
incrustados en la aplicación, así que aparecen en un clic y sin conexión.

Si lo que quieres es probar el lector de PDF, arrastra la carpeta `nominas/`
completa a la zona de carga: acepta selección múltiple y carpetas. Los 140
ficheros se leen en el navegador y las gráficas quedan construidas sin tocar
ningún servidor.

Los nombres de fichero llevan el periodo (`2023-04_...`), pero el panel no los
usa: el periodo se saca del contenido de cada recibo.

## Regenerar o cambiar el caso

```sh
python3 generar_demo.py           # escribe nominas/ y datos_demo.json
```

El guion está en Python con PyMuPDF y no tiene nada de aleatorio: los importes
salen de la tabla `ANIOS` y de los hitos (`CAMBIO_B`, `ASCENSO`, `BAJA_IT`,
`ATRASOS`, `DIETAS`). Cambiar un salario o añadir un año es editar esas dos
estructuras.

`datos_demo.json` guarda lo que debería leer el panel de cada recibo (bruto,
cotización, IRPF, neto, bases y conceptos). Sirve para comprobar que el lector no
se desvía: los 140 recibos se han verificado contra ese fichero y coinciden al
céntimo en bruto, neto e IRPF, sin ningún aviso de cuadre.
