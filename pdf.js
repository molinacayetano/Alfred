'use strict';
/* =========================================================
   Alfred — Leer extractos en PDF, sin librerías de fuera
   1) saca el texto del PDF con su posición;
   2) busca las líneas con fecha e importe.
   El archivo se lee en el aparato. No se envía a ningún sitio.
   ========================================================= */
const PDF_WS = /[\s\0]/, PDF_END = /[\s\0()<>\[\]{}\/%]/;

// Lector de la sintaxis PDF: devuelve un valor cada vez.
function pdfReader(s, pos) {
  const r = { i: pos || 0 };
  const skip = () => {
    for (;;) {
      while (r.i < s.length && PDF_WS.test(s[r.i])) r.i++;
      if (s[r.i] !== '%') return;
      while (r.i < s.length && s[r.i] !== '\n' && s[r.i] !== '\r') r.i++;
    }
  };
  const word = () => { const a = r.i; while (r.i < s.length && !PDF_END.test(s[r.i])) r.i++; return s.slice(a, r.i); };
  const literal = () => {
    let out = '', depth = 1; r.i++;
    while (r.i < s.length) {
      let c = s[r.i++];
      if (c === '\\') {
        c = s[r.i++];
        if (c >= '0' && c <= '7') { let o = c; while (o.length < 3 && s[r.i] >= '0' && s[r.i] <= '7') o += s[r.i++]; out += String.fromCharCode(parseInt(o, 8)); }
        else if (c === '\r') { if (s[r.i] === '\n') r.i++; }
        else if (c !== '\n') out += { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' }[c] || c;
        continue;
      }
      if (c === '(') depth++; else if (c === ')' && !--depth) break;
      out += c;
    }
    return { str: out };
  };
  r.next = () => {
    skip();
    if (r.i >= s.length) return undefined;
    const c = s[r.i];
    if (c === '/') { r.i++; return { name: word().replace(/#([0-9a-f]{2})/gi, (m, h) => String.fromCharCode(parseInt(h, 16))) }; }
    if (c === '(') return literal();
    if (c === '<' && s[r.i + 1] === '<') {
      r.i += 2;
      const d = {};
      for (;;) {
        skip();
        if (r.i >= s.length || s.startsWith('>>', r.i)) { r.i += 2; return { dict: d }; }
        const k = r.next();
        if (k && k.name !== undefined) d[k.name] = r.next();
      }
    }
    if (c === '<') {
      const e = s.indexOf('>', r.i), hex = s.slice(r.i + 1, e).replace(/\s/g, ''); r.i = e + 1;
      return { str: (hex.length % 2 ? hex + '0' : hex).replace(/../g, h => String.fromCharCode(parseInt(h, 16))) };
    }
    if (c === '[') {
      r.i++;
      const a = [];
      for (;;) { skip(); if (r.i >= s.length || s[r.i] === ']') { r.i++; return a; } a.push(r.next()); }
    }
    if (PDF_END.test(c)) { r.i++; return { op: c }; }
    const w = word();
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(w)) {
      if (/^\d+$/.test(w)) { const m = /^\s+(\d+)\s+R(?![^\s\0()<>\[\]{}\/%])/.exec(s.slice(r.i, r.i + 24)); if (m) { r.i += m[0].length; return { ref: Number(w) }; } }
      return Number(w);
    }
    if (w === 'true' || w === 'false') return w === 'true';
    if (w === 'null') return null;
    return { op: w };
  };
  r.skip = skip;
  return r;
}
const latin = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768)); return s; };
const rawBytes = s => Uint8Array.from(s, c => c.charCodeAt(0));
async function inflate(bytes) {
  if (!bytes.length) return ''; // bloques vacíos: los trae el extracto de eToro
  // Algunos PDF dejan un salto de línea al final y el navegador protesta: se quita y se reintenta
  for (let cut = 0; cut < 2; cut++) { try { return await inflateRaw(bytes.subarray(0, bytes.length - cut)); } catch (e) { /* otro intento */ } }
  return inflateRaw(bytes.subarray(0, bytes.length - 2));
}
async function inflateRaw(bytes) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
  const parts = [];
  try { for (;;) { const x = await reader.read(); if (x.done) break; parts.push(x.value); } } catch (e) { if (!parts.length) throw e; } // algún byte sobrante al final
  return latin(new Uint8Array(await new Blob(parts).arrayBuffer()));
}

async function pdfObjects(text) {
  const objs = new Map(), re = /(?:^|[^\d])(\d+)\s+\d+\s+obj(?![A-Za-z])/g;
  let m;
  while ((m = re.exec(text))) {
    const rd = pdfReader(text, re.lastIndex), v = rd.next(), o = { v };
    rd.skip();
    if (text.startsWith('stream', rd.i)) {
      let a = rd.i + 6; if (text[a] === '\r') a++; if (text[a] === '\n') a++;
      const len = v && v.dict && typeof v.dict.Length === 'number' ? v.dict.Length : null;
      let b = len != null && /^\s*endstream/.test(text.slice(a + len, a + len + 20)) ? a + len : text.indexOf('endstream', a);
      if (b < 0) b = text.length;
      o.raw = text.slice(a, b);
      re.lastIndex = b;
    } else re.lastIndex = rd.i;
    objs.set(Number(m[1]), o);
  }
  const get = v => (v && v.ref !== undefined ? get((objs.get(v.ref) || {}).v) : v);
  const dict = v => { const x = get(v); return x && x.dict ? x.dict : {}; };
  const stream = async ref => {
    const o = ref && objs.get(ref.ref);
    if (!o || o.raw === undefined) return '';
    const d = o.v.dict, filters = [].concat(get(d.Filter) || []).map(f => f.name);
    let data = o.raw;
    for (const f of filters) {
      if (f !== 'FlateDecode') return '';
      data = await inflate(rawBytes(data));
    }
    return data;
  };
  // Objetos guardados dentro de otros comprimidos.
  for (const [num, o] of [...objs]) {
    if (!o.v || !o.v.dict || !o.v.dict.Type || o.v.dict.Type.name !== 'ObjStm') continue;
    const data = await stream({ ref: num }), first = o.v.dict.First, head = data.slice(0, first).trim().split(/\s+/).map(Number);
    for (let i = 0; i + 1 < head.length; i += 2) if (!objs.has(head[i])) objs.set(head[i], { v: pdfReader(data, first + head[i + 1]).next() });
  }
  return { objs, get, dict, stream };
}

// Tabla de letras de una fuente.
async function pdfFont(pdf, ref) {
  const d = pdf.dict(ref), composite = d.Subtype && d.Subtype.name === 'Type0';
  const font = { bytes: composite ? 2 : 1, map: new Map(), widths: new Map(), dw: composite ? 1000 : 500, composite };
  if (composite) {
    const child = pdf.dict((pdf.get(d.DescendantFonts) || [])[0]);
    if (typeof child.DW === 'number') font.dw = child.DW;
    const w = pdf.get(child.W) || [];
    for (let i = 0; i < w.length;) {
      const a = w[i], b = pdf.get(w[i + 1]);
      if (Array.isArray(b)) { b.forEach((x, k) => font.widths.set(a + k, x)); i += 2; }
      else { for (let c = a; c <= b && c - a < 70000; c++) font.widths.set(c, w[i + 2]); i += 3; }
    }
  } else (pdf.get(d.Widths) || []).forEach((x, k) => font.widths.set((pdf.get(d.FirstChar) || 0) + k, pdf.get(x)));
  if (d.ToUnicode) {
    const cmap = await pdf.stream(d.ToUnicode);
    const uni = h => (h.length < 4 ? String.fromCharCode(parseInt(h, 16)) : h.replace(/.{4}/g, x => String.fromCharCode(parseInt(x, 16))));
    const range = cmap.match(/begincodespacerange\s*<([0-9a-f]+)>/i);
    if (range) font.bytes = range[1].length / 2;
    (cmap.match(/beginbfchar[\s\S]*?endbfchar/g) || []).forEach(block => {
      for (const x of block.matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]*)>/gi)) font.map.set(parseInt(x[1], 16), uni(x[2]));
    });
    (cmap.match(/beginbfrange[\s\S]*?endbfrange/g) || []).forEach(block => {
      for (const x of block.matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>\s*(<[0-9a-f]+>|\[[^\]]*\])/gi)) {
        const a = parseInt(x[1], 16), b = Math.min(parseInt(x[2], 16), a + 65535);
        if (x[3][0] === '[') [...x[3].matchAll(/<([0-9a-f]+)>/gi)].forEach((y, k) => font.map.set(a + k, uni(y[1])));
        else { const base = uni(x[3].slice(1, -1)); for (let c = a; c <= b; c++) font.map.set(c, base.slice(0, -1) + String.fromCharCode(base.charCodeAt(base.length - 1) + c - a)); }
      }
    });
  }
  return font;
}
let winDecoder = null;
const winChar = c => (winDecoder || (winDecoder = new TextDecoder('windows-1252'))).decode(Uint8Array.of(c & 255));
const mul = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];

async function pdfContent(pdf, code, resources, ctm, out, depth) {
  const fonts = pdf.dict(resources.Font), xobj = pdf.dict(resources.XObject), cache = {};
  const rd = pdfReader(code);
  let args = [], tm = [1, 0, 0, 1, 0, 0], line = tm, font = null, size = 1, tc = 0, tw = 0, th = 1, lead = 0;
  const stack = [];
  const move = (x, y) => { line = mul([1, 0, 0, 1, x, y], line); tm = line; };
  const show = str => {
    if (!font) return;
    const start = mul(tm, ctm);
    let text = '', adv = 0;
    for (let i = 0; i + font.bytes <= str.length; i += font.bytes) {
      let c = str.charCodeAt(i); if (font.bytes === 2) c = c * 256 + str.charCodeAt(i + 1);
      const ch = font.map.get(c);
      text += ch !== undefined ? ch : font.composite ? '' : winChar(c);
      const w = font.widths.has(c) ? font.widths.get(c) : font.dw;
      adv += (w / 1000 * size + tc + (c === 32 && font.bytes === 1 ? tw : 0)) * th;
    }
    tm = mul([1, 0, 0, 1, adv, 0], tm);
    const end = mul(tm, ctm);
    if (text.trim()) out.push({ x: start[4], x2: end[4], y: start[5], size: Math.abs(size * Math.hypot(start[0], start[1])) || 1, s: text });
  };
  for (;;) {
    const t = rd.next();
    if (t === undefined) break;
    if (!t || t.op === undefined) { args.push(t); continue; }
    const a = args; args = [];
    switch (t.op) {
      case 'q': stack.push(ctm); break;
      case 'Q': ctm = stack.pop() || ctm; break;
      case 'cm': ctm = mul(a, ctm); break;
      case 'BT': tm = line = [1, 0, 0, 1, 0, 0]; break;
      case 'Tf': {
        const n = a[0] && a[0].name; size = a[1];
        if (fonts[n]) font = cache[n] || (cache[n] = await pdfFont(pdf, fonts[n]));
        break;
      }
      case 'Td': move(a[0], a[1]); break;
      case 'TD': lead = -a[1]; move(a[0], a[1]); break;
      case 'Tm': tm = line = a.slice(0, 6); break;
      case 'T*': move(0, -lead); break;
      case 'TL': lead = a[0]; break;
      case 'Tc': tc = a[0]; break;
      case 'Tw': tw = a[0]; break;
      case 'Tz': th = a[0] / 100; break;
      case 'Tj': show(a[0].str); break;
      case "'": move(0, -lead); show(a[0].str); break;
      case '"': tw = a[0]; tc = a[1]; move(0, -lead); show(a[2].str); break;
      case 'TJ': (a[0] || []).forEach(x => { if (typeof x === 'number') tm = mul([1, 0, 0, 1, -x / 1000 * size * th, 0], tm); else show(x.str); }); break;
      case 'ID': { const e = code.slice(rd.i).search(/\sEI(?=\s|$)/); rd.i = e < 0 ? code.length : rd.i + e + 3; break; }
      case 'Do': {
        const ref = xobj[a[0] && a[0].name], d = pdf.dict(ref);
        if (depth < 5 && d.Subtype && d.Subtype.name === 'Form') await pdfContent(pdf, await pdf.stream(ref), d.Resources ? pdf.dict(d.Resources) : resources, d.Matrix ? mul(pdf.get(d.Matrix), ctm) : ctm, out, depth + 1);
        break;
      }
    }
  }
}
// Junta los trozos en líneas y cada línea en casillas.
function pdfLines(chunks) {
  const lines = [];
  chunks.sort((a, b) => b.y - a.y || a.x - b.x).forEach(c => {
    const l = lines[lines.length - 1];
    if (l && Math.abs(l.y - c.y) <= Math.max(1.5, c.size * 0.3)) l.chunks.push(c); else lines.push({ y: c.y, chunks: [c] });
  });
  return lines.map(l => {
    const cells = [];
    l.chunks.sort((a, b) => a.x - b.x).forEach(c => {
      const p = cells[cells.length - 1], gap = p ? c.x - p.x2 : 0;
      if (p && gap < c.size * 0.9) { p.s += (gap > c.size * 0.17 && !/\s$/.test(p.s) && !/^\s/.test(c.s) ? ' ' : '') + c.s; p.x2 = Math.max(p.x2, c.x2); }
      else cells.push({ x: c.x, x2: c.x2, s: c.s });
    });
    cells.forEach(c => { c.s = c.s.replace(/\s+/g, ' ').trim(); });
    return { y: l.y, size: Math.max(...l.chunks.map(c => c.size)), cells };
  });
}
async function pdfPages(buf) {
  const text = latin(new Uint8Array(buf));
  if (/\/Encrypt\s+\d+\s+\d+\s+R/.test(text)) throw new Error('el PDF está protegido con contraseña');
  const pdf = await pdfObjects(text), pages = [];
  const walk = (ref, inherited, seen) => {
    const d = pdf.dict(ref), res = d.Resources || inherited;
    if (d.Kids) { if (seen < 20) pdf.get(d.Kids).forEach(k => walk(k, res, seen + 1)); }
    else if (d.Type && d.Type.name === 'Page') pages.push({ d, res });
  };
  const root = [...pdf.objs.values()].find(o => o.v && o.v.dict && o.v.dict.Type && o.v.dict.Type.name === 'Catalog');
  if (root) walk(root.v.dict.Pages, null, 0);
  if (!pages.length) [...pdf.objs.keys()].forEach(n => { const d = pdf.dict({ ref: n }); if (d.Type && d.Type.name === 'Page') pages.push({ d, res: d.Resources }); });
  const out = [];
  for (const p of pages) {
    let code = '';
    const c = p.d.Contents;
    for (const ref of [].concat(Array.isArray(pdf.get(c)) ? pdf.get(c) : c || [])) code += (await pdf.stream(ref)) + '\n';
    const chunks = [];
    await pdfContent(pdf, code, pdf.dict(p.res), [1, 0, 0, 1, 0, 0], chunks, 0);
    out.push(pdfLines(chunks));
  }
  return out;
}

/* ---------- De líneas a movimientos ---------- */
const PDF_DAY = /^(\d{4}-\d{2}-\d{2}|\d{1,2}[\/.]\d{1,2}[\/.](?:\d{4}|\d{2})|\d{1,2} (?:de )?(?:ene|feb|mar|abr|apr|may|mai|jun|jul|ago|aug|sep|sept|oct|okt|nov|dic|dec|dez|jan)[a-zé.]*(?: (?:de )?\d{4})?)(?=\s|$)/i;
const PDF_MONEY = /^[+\-−]?\s?(?:€\s?)?(?:\d{1,3}(?:[. ]\d{3})*,\d{2}|\d{1,3}(?:,\d{3})*\.\d{2}|\d+[.,]\d{2})\s?(?:€|EUR)?-?$/;
const HEAD_ONLY = /^(?:(?:fecha|tipo|descripci[oó]n|entrada|salida|de|dinero|balance|saldo|date|type|description|money|in|out|concepto|importe|cargo|abono)(?:\s+|$))+$/i;
const HEAD_COL = { in: /entrada|ingreso|abono|money in|incoming|zahlungseingang/i, out: /salida|cargo|money out|outgoing|zahlungsausgang/i, bal: /balance|saldo/i, date: /fecha|date|datum/i, amt: /^(?:importe|amount|betrag|cantidad)/i };
function pdfStatement(pages) {
  const all = pages.map(p => p.map(l => l.cells.map(c => c.s).join(' ')).join('\n')).join('\n');
  const yearGuess = (all.match(/\b(20\d\d)\b/) || [])[1];
  const rows = [];
  let cols = null, done = false;
  const recs = []; // primero se leen todas las líneas; el signo se decide al final, con el saldo
  pages.forEach(lines => {
    if (done) return;
    // Cabecera de la tabla: dice en qué columna está cada cifra.
    let from = 0;
    lines.forEach((l, i) => {
      if (!l.cells.some(c => HEAD_COL.date.test(c.s))) return;
      const near = lines.filter(x => Math.abs(l.y - x.y) < 20).flatMap(x => x.cells);
      const found = {};
      Object.keys(HEAD_COL).forEach(k => { const c = near.find(x => x.s.length < 40 && HEAD_COL[k].test(x.s)); if (c) found[k] = (c.x + c.x2) / 2; });
      // «ENTRADA DE SALIDA DE» en una sola casilla: la entrada es la mitad izquierda
      if (found.in !== undefined && found.in === found.out) { const c = near.find(x => HEAD_COL.in.test(x.s) && HEAD_COL.out.test(x.s)); if (c) { found.in = c.x + (c.x2 - c.x) / 4; found.out = c.x2 - (c.x2 - c.x) / 4; } }
      if (found.in !== undefined || found.out !== undefined || found.bal !== undefined || found.amt !== undefined) {
        cols = found; from = i + 1;
        for (let j = i + 1; j < i + 4 && lines[j] && l.y - lines[j].y < 20; j++) if (HEAD_ONLY.test(lines[j].cells.map(c => c.s).join(' '))) from = j + 1;
      }
    });
    let body = lines.slice(from);
    const stop = body.findIndex(l => /resumen de (?:saldo|cuentas)|balance overview|saldo en cuentas|fondos? (?:del )?mercado monetario|money market fund|geldmarktfonds/i.test(l.cells.map(c => c.s).join(' ')));
    if (stop >= 0 && (rows.length || body.slice(0, stop).some(l => l.cells[0] && PDF_DAY.test(l.cells[0].s)))) { body = body.slice(0, stop); done = true; }
    const anchors = [];
    body.forEach((l, i) => {
      const first = l.cells[0] && l.cells[0].s.match(PDF_DAY);
      if (!first) return;
      let y = l.y, year = /\d{4}|[\/.]\d\d$/.test(first[1]) ? '' : null;
      if (year === null) {
        const under = body.slice(i + 1, i + 4).find(x => l.y - x.y < 26 && x.cells[0] && /^20\d\d(?=\s|$)/.test(x.cells[0].s));
        if (under) { year = under.cells[0].s.slice(0, 4); y = (l.y + under.y) / 2; under.yearOf = true; } else year = yearGuess || '';
      }
      anchors.push({ y, line: l, date: parseDate((first[1] + ' ' + year).trim()), lines: [] });
    });
    // Las líneas muy juntas forman un bloque: normalmente, un movimiento.
    const blocks = [];
    body.forEach((l, i) => { const p = body[i - 1]; if (p && p.y - l.y < l.size * 1.55) blocks[blocks.length - 1].push(l); else blocks.push([l]); });
    blocks.forEach(block => {
      const inside = anchors.filter(a => block.includes(a.line));
      block.forEach(l => {
        const pool = inside.length ? inside : anchors.filter(a => Math.abs(a.y - l.y) < 30);
        const own = anchors.find(a => a.line === l) || pool.slice().sort((p, q) => Math.abs(p.y - l.y) - Math.abs(q.y - l.y))[0];
        if (own && Math.abs(own.y - l.y) < 60) own.lines.push(l);
      });
    });
    anchors.forEach(a => {
      if (!a.date) return;
      const money = [], words = [];
      a.lines.forEach(l => l.cells.forEach((c, k) => {
        let s = c.s;
        if (k === 0 && l === a.line) s = s.replace(PDF_DAY, '').trim();
        if (k === 0 && l.yearOf) s = s.replace(/^20\d\d/, '').trim();
        if (!s) return;
        // Importe y saldo pegados en la misma casilla: «150,00 € 4.010,72 €»
        const two = s.match(/^([+\-−]?[\d.]+,\d{2} ?(?:€|EUR)) ([+\-−]?[\d.]+,\d{2} ?(?:€|EUR))$/);
        if (two) { const w = c.x2 - c.x; [two[1], two[2]].forEach((t, n) => money.push({ v: parseNum(t), mid: n ? c.x2 - w / 4 : c.x + w / 5, sign: /^[+\-−]/.test(t) })); return; }
        if (PDF_MONEY.test(s)) money.push({ v: parseNum(s), mid: (c.x + c.x2) / 2, sign: /^[+\-−]|-$/.test(s) });
        else words.push({ x: c.x, y: l.y, s });
      }));
      if (!money.length) return;
      money.sort((x, y) => x.mid - y.mid);
      const colOf = m => cols ? ['in', 'out', 'bal'].filter(k => cols[k] !== undefined).sort((p, q) => Math.abs(cols[p] - m.mid) - Math.abs(cols[q] - m.mid))[0] : null;
      const bal = money.length > 1 ? money[money.length - 1] : null, mv = money[0], size = Math.abs(mv.v);
      const col = colOf(mv), amount = col === 'in' ? size : col === 'out' ? -size : mv.sign ? mv.v : null;
      // El texto de una misma columna va junto, aunque ocupe varias líneas.
      words.sort((p, q) => p.x - q.x || q.y - p.y);
      const groups = [];
      words.forEach(w => { const g = groups[groups.length - 1]; if (g && w.x - g.x < 12) g.w.push(w); else groups.push({ x: w.x, w: [w] }); });
      const desc = groups.map(g => g.w.sort((p, q) => q.y - p.y).map(w => w.s).join(' ')).join(' · ').slice(0, 147);
      if (/saldo (?:inicial|final)|opening balance|closing balance/i.test(desc)) return;
      // La fecha valor es el día real de la compra; la otra es cuando el banco la apunta
      const val = desc.match(/Fecha valor: (\d{2}\/\d{2}\/\d{4})(?: · )?/i);
      rows.push(1);
      recs.push({ date: (val && parseDate(val[1])) || a.date, desc: val ? desc.replace(val[0], '').trim() : desc, size, amount, bal: bal ? bal.v : null });
    });
  });
  // El saldo dice si entra o sale. Unos bancos van del más antiguo al más nuevo, y otros al revés.
  const step = (i, d) => (recs[i + d] && recs[i].bal != null && recs[i + d].bal != null ? recs[i].bal - recs[i + d].bal : null);
  const fits = (i, d) => { const x = step(i, d); return x != null && Math.abs(Math.abs(x) - recs[i].size) < 0.011; };
  const hits = d => recs.filter((r, i) => fits(i, d)).length, dir = hits(1) > hits(-1) ? 1 : -1;
  const negs = recs.some(r => r.amount < 0);
  const out = recs.map((r, i) => {
    const v = fits(i, dir) ? step(i, dir) : r.amount != null ? r.amount : negs ? r.size : -r.size;
    return [r.date, r.desc, Math.round(v * 100) / 100];
  });
  const can = recs.filter((r, i) => step(i, dir) != null).length;
  const fin1 = recs[dir === 1 ? 0 : recs.length - 1], date = recs.map(r => r.date).sort().pop();
  out.check = { seen: recs.length, can, ok: hits(dir), bal: can && hits(dir) === can && fin1.bal != null ? fin1.bal : null, date }; // cuántas líneas cuadran con el saldo
  return out;
}
async function parsePdf(buf) {
  const pages = await pdfPages(buf);
  if (!pages.some(p => p.length)) throw new Error('no encuentro texto en el PDF (quizá es una foto escaneada)');
  const rows = pdfStatement(pages);
  if (!rows.length) throw new Error('no reconozco movimientos en este PDF');
  return [{ name: 'PDF', rows: [['Fecha', 'Concepto', 'Importe']].concat(Array.from(rows)), check: rows.check }];
}
