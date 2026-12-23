/**
 * Lector y analizador de recibos de salario en el navegador.
 * Todo el proceso ocurre en local: no hay ninguna petición de red.
 *
 * Requiere pdf.js (global pdfjsLib) ya cargado.
 *
 * Estrategia: se extraen las palabras con su posición, se agrupan en filas y se
 * interpretan con un diccionario de conceptos habituales en los recibos
 * españoles. Si la maqueta no trae cabeceras ni secciones reconocibles, se
 * resuelven los totales por aritmética (bruto − deducciones = líquido).
 */
(function (global) {
  "use strict";

  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio",
    "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const RE_IMP = /^[-+]?\d{1,3}(?:\.\d{3})*,\d{2}-?$|^\d+,\d{2}-?$|^[-+]?\d+\.\d{2}$/;
  const RE_PCT = /^\d{1,2}(?:[.,]\d{1,2})?$/;

  function aNumero(s) {
    if (s == null) return null;
    let t = String(s).trim();
    let neg = false;
    if (/-$/.test(t)) { neg = true; t = t.slice(0, -1); }
    if (t.startsWith("-")) { neg = true; t = t.slice(1); }
    if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
    const v = parseFloat(t);
    if (!isFinite(v)) return null;
    return neg ? -v : v;
  }

  function esImporte(s) { return !!s && RE_IMP.test(String(s).trim()); }

  function normaliza(s) {
    return String(s || "").toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ").trim();
  }

  function mesDesdeNombre(txt) {
    const t = normaliza(txt);
    for (let i = 0; i < MESES.length; i++) {
      const m = normaliza(MESES[i]);
      if (t === m || t.startsWith(m.slice(0, 3))) return i + 1;
    }
    return null;
  }

  // ---------------------------------------------------------------- periodo
  function detectaPeriodo(texto) {
    const t = String(texto).replace(/\s+/g, " ");
    let m = t.match(/periodo\s+de\s+liquidaci[oó]n:?\s*del\s*(\d{1,2})\s*de\s*([a-záéíóú]+)/i);
    if (m) {
      const mes = mesDesdeNombre(m[2]);
      const a = t.match(/de\s+(\d{4})/);
      const rango = t.match(/del\s*(\d{1,2})\s*de\s*[a-záéíóú]+\s*al\s*(\d{1,2})\s*de\s*[a-záéíóú]+/i);
      if (mes) return { mes: mes, anio: a ? +a[1] : null,
        diaIni: rango ? +rango[1] : null, diaFin: rango ? +rango[2] : null };
    }
    m = t.match(/\b(\d{1,2})\s+([a-záéíóú]{3,})\s+(?:de\s+)?(\d{4})\b/i);
    if (m) {
      const mes = mesDesdeNombre(m[2]);
      if (mes) return { mes: mes, anio: +m[3] };
    }
    // maqueta antigua: dos fechas seguidas dd mm aaaa (antes que cualquier
    // fecha con puntos, porque la cabecera lleva la fecha de alta)
    m = t.match(/\b(\d{2})\s+(\d{2})\s+(\d{4})\b/);
    if (m && +m[2] >= 1 && +m[2] <= 12) return { mes: +m[2], anio: +m[3] };
    m = t.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (m && +m[2] >= 1 && +m[2] <= 12) return { mes: +m[2], anio: +m[3] };
    return null;
  }

  // ---------------------------------------------------------------- conceptos
  const CATEGORIAS = [
    ["salario_base", ["salario base", "sueldo base", "base salarial", "salario convenio", "salario"]],
    ["antiguedad", ["antiguedad", "antig."]],
    ["objetivos", ["dpo", "objetivo", "bonus", "incentivo"]],
    ["variable", ["variable", "retr. var", "anticipo retr", "productividad", "comision",
      "hora extra", "horas extra", "gratificacion", "plus variable"]],
    ["pagas", ["paga extra", "pagas extra", "extraordinaria", "paga de junio", "paga de diciembre",
      "paga de navidad", "paga de verano"]],
    ["atrasos", ["atraso", "recuperacion", "incremento", "regularizacion", "retroactivo",
      "diferencia salarial", "paga atrasada"]],
    ["dietas", ["dieta", "manutencion", "locomocion", "kilometraje", "desplazamiento"]],
    ["especie", ["especie", "seguro", "vale comida", "ticket", "cheque comida",
      "retribucion en especie", "plan de pensiones"]],
    ["otros", []]
  ];

  function claveDeduccion(etiqueta) {
    const t = normaliza(etiqueta);
    if (/irpf|impuesto|retencion/.test(t)) return "irpf";
    if (/solidar/.test(t)) return "solidaridad";
    if (/\bmei\b|equidad/.test(t)) return "mei";
    if (/contingencias?|contigencias?|^c\.?\s?c\b|^cc\b/.test(t)) return "cc";
    if (/desempleo|\bparo\b/.test(t)) return "desempleo";
    if (/formacion|^f\.?\s?p\b|^fp\b/.test(t)) return "formacion";
    if (/at y ep|at\/ep|accidentes/.test(t)) return "atep";
    if (/fogasa|garantia salarial/.test(t)) return "fogasa";
    if (/seguro|medico|especie/.test(t)) return "seguro_medico";
    if (/anticipo|prestamo|credito/.test(t)) return "anticipo";
    return "otro";
  }

  function categoriaConcepto(etiqueta, esDeduccion) {
    const t = normaliza(etiqueta);
    if (esDeduccion) {
      const c = claveDeduccion(etiqueta);
      if (c === "irpf") return "irpf";
      if (c === "cc" || c === "desempleo" || c === "formacion" || c === "atep" ||
          c === "fogasa" || c === "mei" || c === "solidaridad") return "ss";
      if (c === "seguro_medico") return "seguro_medico";
      if (c === "anticipo") return "anticipo";
      return "otros_ded";
    }
    for (const par of CATEGORIAS) {
      const cat = par[0], claves = par[1];
      for (const k of claves) if (k && t.includes(k)) return cat;
    }
    return "otros";
  }

  // ---------------------------------------------------------------- filas
  function agrupaFilas(items) {
    const orden = items.slice().sort((a, b) => b.y - a.y || a.x - b.x);
    const filas = [];
    for (const it of orden) {
      const ult = filas[filas.length - 1];
      if (ult && Math.abs(ult.y - it.y) <= 2.2) ult.items.push(it);
      else filas.push({ y: it.y, items: [it] });
    }
    filas.forEach(f => f.items.sort((a, b) => a.x - b.x));
    return filas;
  }

  function textoFila(fila) {
    return fila.items.map(i => i.s).join(" ").replace(/\s+/g, " ").trim();
  }

  function etiquetaDe(fila) {
    return fila.items.filter(i => !esImporte(i.s) && !RE_PCT.test(i.s.trim()))
      .map(i => i.s).join(" ").replace(/\s+/g, " ").trim();
  }

  function importesDe(fila) {
    const out = [];
    for (const i of fila.items) {
      if (esImporte(i.s)) {
        const v = aNumero(i.s);
        if (v != null) out.push({ valor: v, x: i.x, x1: i.x + (i.w || 0), texto: i.s });
      }
    }
    return out;
  }

  function columnasDeCabecera(filas) {
    for (const f of filas) {
      const t = textoFila(f);
      if (!/importe/i.test(t)) continue;
      const cols = [];
      for (const it of f.items) {
        const s = normaliza(it.s);
        if (s === "importe" || s === "atrasos" || s === "totales" || s === "total") {
          cols.push({ nombre: s === "total" ? "totales" : s, centro: it.x + (it.w || 0) / 2 });
        }
      }
      if (cols.length >= 2) return cols;
    }
    return null;
  }

  function columnaDe(x1, cols) {
    let mejor = null, dist = Infinity;
    for (const c of cols) {
      const d = Math.abs(x1 - c.centro);
      if (d < dist) { dist = d; mejor = c; }
    }
    return mejor ? mejor.nombre : null;
  }

  function importeCol(importes, cols, nombre) {
    if (!cols) return null;
    for (const imp of importes) if (columnaDe(imp.x1, cols) === nombre) return imp.valor;
    return null;
  }

  const OBSOLETO = /seg[-. ]?social atrasos|seg\. social/;

  // tope de la base de cotización por contingencias comunes (€/mes), Seguridad Social
  const TOPES = { 2023: 4495.50, 2024: 4720.50, 2025: 4909.50, 2026: 5101.20 };
  const CLAVES_COTIZA = ["cc", "desempleo", "formacion", "mei", "solidaridad", "atep", "fogasa"];
  const fmt2 = v => (Math.round(v * 100) / 100).toLocaleString("es-ES",
    { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // ---------------------------------------------------------------- PDF
  function nuevoRecibo() {
    return {
      periodo: null, devengos: [], deducciones: {}, detalleDed: [], bruto: null,
      deduccionesTotal: null, neto: null, ss: null, irpf: null, irpfPct: null,
      baseSS: null, avisos: []
    };
  }

  function parsearPaginas(paginas) {
    const recibos = [];
    let r = nuevoRecibo();
    let cols = null, fase = null, haySecciones = false;

    paginas.forEach(function (pagina, indice) {
      const filas = agrupaFilas(pagina);
      const texto = filas.map(textoFila).join("\n");
      if (!r.periodo && indice === 0) r.periodo = detectaPeriodo(texto);
      if (r.dias == null) {
        const dm = texto.match(/total\s+d[ií]as\s*([\d.,]+)/i);
        if (dm) r.dias = aNumero(dm[1]);
      }
      if (!cols) cols = columnasDeCabecera(filas);

      for (const fila of filas) {
        const etiqueta = etiquetaDe(fila);
        const t = normaliza(etiqueta);
        let importes = importesDe(fila);

        if (cols && importes.length) {
          const minc = Math.min.apply(null, cols.map(c => c.centro));
          importes = importes.filter(imp => !(RE_PCT.test(imp.texto.trim()) && imp.x1 < minc - 25));
        }
        if (!t && !importes.length) continue;

        if (/total\s+devengado|total\s+bruto|total\s+devengos|importe\s+bruto/.test(t)) {
          if (r.bruto != null || r.neto != null) { recibos.push(r); r = nuevoRecibo(); r.periodo = recibos[0].periodo; }
          r.bruto = importeCol(importes, cols, "totales");
          if (r.bruto == null) r.bruto = importes.length ? importes[importes.length - 1].valor : null;
          fase = "ded";
          continue;
        }
        if (/liquido|importe\s+neto|total\s+a\s+percibir|neto\s+a\s+percibir/.test(t)) {
          r.neto = importeCol(importes, cols, "totales");
          if (r.neto == null) r.neto = importes.length ? importes[importes.length - 1].valor : null;
          continue;
        }
        if (/total\s+a\s+deducir|total\s+deducciones|total\s+a\s+descontar/.test(t)) {
          r.deduccionesTotal = importeCol(importes, cols, "totales");
          if (r.deduccionesTotal == null) r.deduccionesTotal = importes.length ? importes[importes.length - 1].valor : null;
          const ss = importeCol(importes, cols, "importe");
          if (ss != null) r.ss = ss;
          continue;
        }
        if (/total\s+aportacion|total\s+cotizacion|total\s+seguridad\s+social/.test(t)) {
          r.ss = importeCol(importes, cols, "totales");
          if (r.ss == null) r.ss = importes.length ? importes[importes.length - 1].valor : null;
          continue;
        }
        if (/impuesto|irpf/.test(t) && !/total/.test(t)) {
          const minImp = importes.length ? Math.min.apply(null, importes.map(i => i.x)) : Infinity;
          const pct = fila.items.filter(i => RE_PCT.test(i.s.trim()) && (i.x + (i.w || 0)) < minImp - 8);
          if (pct.length && importes.length) {
            r.irpfPct = aNumero(pct[0].s);
            r.irpf = importes.length > 1 ? importes[importes.length - 1].valor : importes[0].valor;
          }
          continue;
        }
        if (/base\s+(de\s+)?cotizaci/.test(t) && r.baseSS == null && importes.length) {
          r.baseSS = importes[0].valor;
          continue;
        }
        if (/periodo de liquidacion|total d[ií]as|fecha de (alta|baja|antig)|n[ºo] de d[ií]as/.test(t)) continue;
        if (/(^|\s)devengos\b/.test(t)) { fase = "dev"; haySecciones = true; continue; }
        if (/(^|\s)deducciones\b/.test(t)) { fase = "ded"; haySecciones = true; continue; }
        if (!importes.length) continue;

        if (fase === "dev") {
          const imp = importeCol(importes, cols, "importe");
          const atr = importeCol(importes, cols, "atrasos");
          // con cabecera de columnas, ATRASOS desglosa una fila que ya va en
          // IMPORTE (así lo hace el recibo oficial); sin cabecera, el importe
          // puede venir solo en la columna de atrasos.
          if (imp != null) {
            r.devengos.push({ etiqueta: etiqueta || "—", valor: imp, atrasos: atr });
          } else if (atr != null && !cols) {
            r.devengos.push({ etiqueta: etiqueta || "—", valor: atr, atrasos: atr });
          } else if (!cols) {
            parejaPorColumnas(fila, r);
          }
        } else if (fase === "ded") {
          if (!etiqueta) continue;
          if (/^total/.test(t)) continue;
          const imp = importeCol(importes, cols, "importe");
          const valor = imp != null ? imp : importes[0].valor;
          const cat = categoriaConcepto(etiqueta, true);
          r.deducciones[cat] = (r.deducciones[cat] || 0) + valor;
          const minImp = Math.min.apply(null, importes.map(i => i.x));
          const tipo = fila.items.filter(i => RE_PCT.test(i.s.trim()) && (i.x + (i.w || 0)) < minImp - 8)[0];
          r.detalleDed.push({ etiqueta: etiqueta, valor: valor, cat: cat,
            clave: claveDeduccion(etiqueta), pct: tipo ? aNumero(tipo.s) : null });
        }
      }
    });

    recibos.push(r);
    for (const rec of recibos) {
      if (!haySecciones || rec.bruto == null || rec.neto == null) {
        resolverLegacy(paginas, rec);
        rec.legacy = true;
      }
    }
    return recibos;
  }

  function parejaPorColumnas(fila, r) {
    let pendiente = "";
    for (const it of fila.items) {
      if (esImporte(it.s) && !RE_PCT.test(it.s.trim())) {
        const v = aNumero(it.s);
        if (v != null) r.devengos.push({ etiqueta: pendiente.trim() || "—", valor: v, atrasos: null });
        pendiente = "";
      } else {
        pendiente += " " + it.s;
      }
    }
  }

  // maqueta sin etiquetas de totales: se resuelve por aritmética
  function resolverLegacy(paginas, r) {
    const filas = agrupaFilas(paginas[0] || []);
    const todos = [];
    filas.forEach(f => { importesDe(f).forEach(imp => todos.push(imp)); });
    const maxX = Math.max.apply(null, todos.map(i => i.x1));
    const puntos = todos.filter(i => i.x >= maxX * 0.7).map(i => ({ v: i.valor, x1: i.x1 }));
    if (!puntos.length) return;

    const valores = puntos.map(p => p.v);
    const red = v => Math.round(v * 100) / 100;
    let mejor = null;
    for (const b of puntos) {
      if (b.v < 200) continue;
      for (const d of puntos) {
        if (d.v <= 0 || d.v >= b.v) continue;
        const n = red(b.v - d.v);
        if (n <= d.v) continue;
        if (!valores.some(v => Math.abs(v - n) < 0.02)) continue;
        if (!mejor || b.v > mejor.bruto || (b.v === mejor.bruto && d.v > mejor.ded))
          mejor = { bruto: b.v, ded: d.v, neto: n };
      }
    }
    if (!mejor) return;
    if (r.bruto == null) r.bruto = mejor.bruto;
    if (r.deduccionesTotal == null) r.deduccionesTotal = mejor.ded;
    if (r.neto == null) r.neto = mejor.neto;
    if (!r.avisos.length) r.avisos.push("totales deducidos por aritmética: la maqueta no los trae etiquetados");

    let salario = false;
    filas.forEach(f => {
      const et = etiquetaDe(f);
      if (/periodo de liquidacion|total d[ií]as|fecha de (alta|baja|antig)/.test(normaliza(et))) return;
      const imp = importesDe(f);
      if (!et && imp.length === 1 && !salario && imp[0].x < maxX * 0.7) {
        r.devengos.push({ etiqueta: "Salario base", valor: imp[0].valor, atrasos: null });
        salario = true;
        return;
      }
      if (!et || !imp.length) return;
      if (r.devengos.some(d => normaliza(d.etiqueta) === normaliza(et))) return;
      const valor = imp[imp.length - 1].valor;
      if (/famil|deduccion transport/.test(normaliza(et))) {
        const cat = categoriaConcepto(et, true);
        r.deducciones[cat] = (r.deducciones[cat] || 0) + valor;
        r.detalleDed.push({ etiqueta: et, valor: valor, cat: cat,
          clave: claveDeduccion(et), pct: null });
      } else {
        r.devengos.push({ etiqueta: et, valor: valor, atrasos: null });
      }
    });

    filas.forEach(f => {
      const imps = importesDe(f);
      const pct = f.items.filter(i => RE_PCT.test(i.s.trim()));
      if (!pct.length || !imps.length) return;
      const p = aNumero(pct[0].s);
      if (p == null) return;
      const valor = imps[imps.length - 1].valor;
      if (p > 5 && p < 60) {
        if (r.irpfPct == null || valor > (r.irpf || 0)) { r.irpfPct = p; r.irpf = valor; }
      } else if (p < 5) {
        r.ss = Math.round(((r.ss || 0) + valor) * 100) / 100;
      }
    });
  }

  // ---------------------------------------------------------------- TXT
  function parsearTXT(texto) {
    const filas = [];
    for (const linea of texto.split(/\r?\n/)) {
      const partes = linea.split("!");
      const izq = (partes[1] || "").trim();
      const der = (partes[2] || "").trim();
      if (izq || der) filas.push([izq, der]);
    }
    if (!filas.length) return null;
    const r = {
      periodo: detectaPeriodo(texto), devengos: [], deducciones: {}, detalleDed: [], bruto: null,
      deduccionesTotal: null, neto: null, ss: null, irpf: null, irpfPct: null,
      baseSS: null, dias: null, avisos: []
    };
    let especie = false, enDed = false, fin = false;
    const RE_NUM = /(-?\d{1,3}(?:\.\d{3})*,\d{2}-?)\s*$/;
    const RE_PAR = /^(.*?)\s{2,}(-?\d{1,3}(?:\.\d{3})*,\d{2}-?)$/;

    for (const par of filas) {
      const izq = par[0], der = par[1];
      const li = normaliza(izq), ld = normaliza(der);
      if (/base (de )?cotizaci|base imponible/.test(ld)) {
        const m = der.match(RE_NUM);
        if (m && r.baseSS == null) r.baseSS = aNumero(m[1]);
        continue;
      }
      if (/pagos? especie/.test(li)) { especie = true; continue; }
      if (/total devengado/.test(ld)) { const m = der.match(RE_NUM); r.bruto = m ? aNumero(m[1]) : null; enDed = true; continue; }
      if (/^irpf|impuesto/.test(ld)) {
        const m = der.match(/(\d{1,2},\d{2})\s*%\s*(-?[\d.]+,\d{2}-?)/);
        if (m) { r.irpfPct = aNumero(m[1]); r.irpf = aNumero(m[2]); }
        continue;
      }
      if (/total deducciones|total a deducir/.test(ld)) {
        const m = der.match(RE_NUM); r.deduccionesTotal = m ? aNumero(m[1]) : null;
        const m2 = izq.match(RE_NUM);
        if (/total aportacion/.test(li) && m2) r.ss = aNumero(m2[1]);
        continue;
      }
      if (/liquido/.test(ld)) { const m = der.match(RE_NUM); r.neto = m ? aNumero(m[1]) : null; fin = true; continue; }
      if (/total aportacion/.test(li)) { const m = izq.match(RE_NUM); r.ss = m ? aNumero(m[1]) : null; continue; }

      if (fin) continue;
      if (enDed && der) {
        const m = der.match(RE_PAR);
        if (m && !/^(total|base|liquido|irpf|20\d\d)/i.test(m[1].trim())) {
          const cat = categoriaConcepto(m[1], true);
          const v = aNumero(m[2]);
          r.deducciones[cat] = (r.deducciones[cat] || 0) + v;
          const p = der.match(/(\d{1,2},\d{2})\s*%/);
          r.detalleDed.push({ etiqueta: m[1].trim(), valor: v, cat: cat,
            clave: claveDeduccion(m[1]), pct: p ? aNumero(p[1]) : null });
        }
      }
      const etq = normaliza(izq.split(/\s{2,}/)[0] || "");
      if (!enDed && /^(c\.c|cc|desempleo|f\.p|fp|contingencias|formacion|solidaria|at y ep)/.test(etq)) continue;
      const m = izq.match(RE_PAR);
      if (!m) continue;
      const etiqueta = m[1].replace(/\s*\d{1,2},\d{2}\s*%\s*$/, "").replace(/\s+/g, " ").trim();
      const valor = aNumero(m[2]);
      if (!enDed) r.devengos.push({ etiqueta: etiqueta, valor: valor, atrasos: null, especie: especie });
      else {
        const cat = categoriaConcepto(etiqueta, true);
        r.deducciones[cat] = (r.deducciones[cat] || 0) + valor;
        const p = etiqueta.match(/(\d{1,2},\d{2})\s*%/);
        r.detalleDed.push({ etiqueta: etiqueta, valor: valor, cat: cat,
          clave: claveDeduccion(etiqueta), pct: p ? aNumero(p[1]) : null });
      }
    }
    return r;
  }

  // ---------------------------------------------------------------- recibo
  function aRecibo(parsed, archivo) {
    const lista = Array.isArray(parsed) ? parsed : [parsed];
    const avisos = [];
    const cats = { salario_base: 0, antiguedad: 0, objetivos: 0, variable: 0, pagas: 0,
      atrasos: 0, dietas: 0, especie: 0, otros: 0 };
    let sumaTotal = 0, bruto = 0, ded = 0, neto = 0, ss = 0, irpf = 0, baseSS = null, legacy = false;
    let pct = null, detalle = [], detalleDed = [];
    const varios = lista.length > 1;

    for (const r of lista) {
      let suma = 0;
      for (const d of r.devengos || []) {
        if (OBSOLETO.test(normaliza(d.etiqueta))) continue;
        const cat = d.cat || categoriaConcepto(d.etiqueta, false);
        cats[cat] += d.valor;
        if (cat !== "especie" && !OBSOLETO.test(normaliza(d.etiqueta))) suma += d.valor;
        detalle.push({ etiqueta: d.etiqueta, valor: d.valor });
      }
      sumaTotal += suma;
      if (r.detalleDed) detalleDed = detalleDed.concat(r.detalleDed);
      if (r.legacy) legacy = true;
      bruto += r.bruto || 0;
      ded += r.deduccionesTotal || 0;
      neto += r.neto || 0;
      ss += r.ss || 0;
      irpf += r.irpf || 0;
      if (baseSS == null && r.baseSS != null) baseSS = r.baseSS;
      if (pct == null && r.irpfPct != null) pct = r.irpfPct;
      for (const a of (r.avisos || [])) {
        if (varios && !/aritmética/.test(a)) avisos.push("recibo " + (lista.indexOf(r) + 1) + ": " + a);
        else if (!avisos.includes(a)) avisos.push(a);
      }
    }

    const hayTotales = lista.some(r => r.bruto != null && r.neto != null);
    const per = lista[0].periodo || {};

    // --- comprobaciones: solo se marca lo que se deduce del propio documento
    const ver = [];
    const add = (id, nivel, ok, texto, detalle) =>
      ver.push({ id: id, nivel: nivel, ok: !!ok, texto: texto, detalle: detalle || "" });

    const okCuadre = hayTotales && (!ded || Math.abs(bruto - ded - neto) <= 0.05);
    add("cuadre", "error", okCuadre,
      hayTotales ? "Bruto menos deducciones es el líquido" : "No se han encontrado los totales del recibo",
      hayTotales ? fmt2(bruto) + " − " + fmt2(ded) + " = " + fmt2(neto) + " (líquido " + fmt2(neto) + ")" : "");

    const cotiza = detalleDed.filter(d => CLAVES_COTIZA.indexOf(d.clave) >= 0);
    const sumaCot = cotiza.reduce((a, d) => a + d.valor, 0);
    if (cotiza.length && ss) {
      const dif = Math.round((sumaCot - ss) * 100) / 100;
      add("cotizacion", "aviso", Math.abs(dif) <= 0.25,
        "Las líneas de cotización suman el total de aportaciones",
        "suman " + fmt2(sumaCot) + " y el total dice " + fmt2(ss) +
        (Math.abs(dif) > 0.25 ? " (diferencia " + fmt2(dif) + " €)" : ""));
    }

    const malSigno = detalleDed.filter(d => d.valor < 0 &&
      (CLAVES_COTIZA.indexOf(d.clave) >= 0 || d.clave === "irpf"));
    add("signos", "error", malSigno.length === 0,
      "Los importes negativos son solo descuentos",
      malSigno.map(d => d.etiqueta).join(", "));

    if (bruto && sumaTotal) {
      add("conceptos", legacy ? "info" : "aviso", Math.abs(sumaTotal - bruto) <= 0.06,
        legacy ? "Maqueta antigua: no detalla todos los conceptos" : "Los conceptos suman el total devengado",
        fmt2(sumaTotal) + " frente a " + fmt2(bruto));
    }

    const tope = TOPES[per.anio];
    if (baseSS && tope) {
      add("tope", "aviso", baseSS <= tope + 0.01,
        "La base de cotización no pasa del tope legal",
        "base " + fmt2(baseSS) + " frente al tope de " + fmt2(tope) + " € de " + per.anio);
    }

    const raras = detalleDed.filter(d => d.clave === "otro");
    if (detalleDed.length) {
      add("lectura", "info", raras.length === 0,
        "Todas las líneas de deducción se reconocen",
        raras.map(d => d.etiqueta + " " + fmt2(d.valor)).join(" · "));
    }

    for (const v of ver) if (!v.ok && v.nivel !== "info") {
      const t = v.nivel === "error" ? "error: " : "";
      if (!avisos.includes(t + v.texto)) avisos.push(t + v.texto);
    }
    return {
      archivo: archivo, anio: per.anio || null, mes: per.mes || null,
      bruto: hayTotales ? Math.round(bruto * 100) / 100 : null,
      deducciones: ded ? Math.round(ded * 100) / 100 : null,
      neto: hayTotales ? Math.round(neto * 100) / 100 : null,
      ss: ss ? Math.round(ss * 100) / 100 : null,
      irpf: irpf ? Math.round(irpf * 100) / 100 : null,
      irpfPct: pct, baseSS: baseSS,
      conceptos: cats,
      sumaDevengos: Math.round(sumaTotal * 100) / 100,
      detalle: detalle,
      detalleDed: detalleDed,
      verificacion: ver,
      legacy: legacy,
      dias: lista.reduce((a, r) => a + (r.dias || 0), 0) || null,
      diaIni: per.diaIni != null ? per.diaIni : null,
      diaFin: per.diaFin != null ? per.diaFin : null,
      recibos: lista.length,
      avisos: avisos
    };
  }

  // ---------------------------------------------------------------- entrada
  async function leerPDF(data) {
    const doc = await pdfjsLib.getDocument({ data: data, isEvalSupported: false }).promise;
    const paginas = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      const items = [];
      for (const it of tc.items) {
        if (!it.str) continue;
        items.push({ s: it.str, x: it.transform[4], y: it.transform[5], w: it.width || 0 });
      }
      paginas.push(items);
    }
    try { doc.destroy(); } catch (e) { /* noop */ }
    const conTabla = paginas.filter(pg => /devengo/i.test(pg.map(i => i.s).join(" ")));
    return parsearPaginas(conTabla.length ? conTabla : paginas);
  }

  async function leerArchivo(file) {
    const nombre = file.name;
    if (/\.txt$/i.test(nombre) || /^text\//.test(file.type)) {
      const r = parsearTXT(await file.text());
      if (!r) throw new Error("el fichero de texto no tiene el formato esperado");
      return [aRecibo(r, nombre)];
    }
    const buf = new Uint8Array(await file.arrayBuffer());
    const cab = String.fromCharCode.apply(null, buf.slice(0, 4));
    if (cab !== "%PDF") {
      try {
        const texto = new TextDecoder("utf-8").decode(buf);
        if (/l[ií]quido/i.test(texto)) {
          const r = parsearTXT(texto);
          if (r) return [aRecibo(r, nombre)];
        }
      } catch (e) { /* noop */ }
      throw new Error("no es un PDF ni un volcado de texto reconocible");
    }
    return [aRecibo(await leerPDF(buf), nombre)];
  }

  global.Nominas = {
    leerArchivo: leerArchivo, leerPDF: leerPDF, parsearTXT: parsearTXT, aRecibo: aRecibo,
    aNumero: aNumero, normaliza: normaliza, detectaPeriodo: detectaPeriodo, MESES: MESES,
    _interno: { parsearPaginas: parsearPaginas, agrupaFilas: agrupaFilas,
      columnasDeCabecera: columnasDeCabecera, textoFila: textoFila,
      resolverLegacy: resolverLegacy, importesDe: importesDe, etiquetaDe: etiquetaDe }
  };
})(window);
