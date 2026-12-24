/* قراءة ملفات Excel و CSV داخل المتصفح، بدون أي مكتبة خارجية. */
const Importer = (() => {
  const KEYS = {
    en: ['english', 'english term', 'term', 'term (english)', 'en', 'المصطلح بالإنجليزي', 'المصطلح بالانجليزي', 'المصطلح بالإنجليزية', 'المصطلح بالانجليزية', 'الإنجليزي', 'الانجليزي'],
    ar: ['arabic', 'arabic term', 'term (arabic)', 'ar', 'المصطلح بالعربي', 'المصطلح بالعربية', 'العربي', 'الترجمة'],
    ex: ['example', 'example sentence', 'sentence', 'المثال', 'مثال', 'الجملة', 'جملة المثال', 'المثال بالإنجليزي'],
    xa: ['example (arabic)', 'arabic example', 'example translation', 'sentence translation', 'ترجمة المثال', 'ترجمة الجملة', 'المثال بالعربي', 'الجملة بالعربي'],
    d: ['explanation', 'definition', 'الشرح', 'الشرح بالعربي', 'التعريف', 'المعنى'],
    a: ['source', 'reference', 'المصدر', 'المرجع']
  };
  async function unzip(buf) {
    const v = new DataView(buf), u = new Uint8Array(buf), out = {};
    let e = buf.byteLength - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw Error('zip');
    let p = v.getUint32(e + 16, true);
    for (let i = v.getUint16(e + 10, true); i--;) {
      const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true);
      const at = v.getUint32(p + 42, true), name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
      if (!/\.(xml|rels)$/.test(name)) continue;
      out[name] = async () => {
        const s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = u.subarray(s, s + size);
        const body = method ? new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')) : raw;
        return new DOMParser().parseFromString(await new Response(body).text(), 'application/xml');
      };
    }
    return out;
  }
  const all = (n, t) => [...n.getElementsByTagNameNS('*', t)];
  const textOf = n => all(n, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
  async function xlsx(buf) {
    const z = await unzip(buf), book = await z['xl/workbook.xml'](), rels = await z['xl/_rels/workbook.xml.rels']();
    const first = all(book, 'sheet')[0], rid = [...first.attributes].find(a => a.localName === 'id' && a.name !== 'id').value;
    const target = all(rels, 'Relationship').find(r => r.getAttribute('Id') === rid).getAttribute('Target');
    const sheet = await z[target.startsWith('/') ? target.slice(1) : 'xl/' + target]();
    const shared = z['xl/sharedStrings.xml'] ? all(await z['xl/sharedStrings.xml'](), 'si').map(textOf) : [];
    return all(sheet, 'row').map(r => {
      const row = []; let n = -1;
      for (const c of all(r, 'c')) {
        const ref = (c.getAttribute('r') || '').replace(/\d/g, '');
        n = ref ? [...ref].reduce((x, l) => x * 26 + l.charCodeAt(0) - 64, 0) - 1 : n + 1;
        const t = c.getAttribute('t'), val = all(c, 'v')[0]?.textContent ?? '';
        row[n] = t === 's' ? shared[+val] : t === 'inlineStr' ? textOf(c) : val;
      }
      return Array.from(row, x => x ?? '');
    });
  }
  function csv(buf) {
    let s;
    try { s = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { s = new TextDecoder('windows-1256').decode(buf); }
    const head = s.split('\n', 1)[0], sep = [',', ';', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0];
    const rows = [[]]; let cell = '', q = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"' && !cell) q = true;
      else if (c === sep) { rows.at(-1).push(cell); cell = ''; }
      else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
      else if (c !== '\r') cell += c;
    }
    rows.at(-1).push(cell);
    return rows;
  }
  /* يعيد {items, skipped} أو يرمي خطأ برسالة مفهومة */
  async function read(file) {
    if (file.size > 5e6) throw Error('حجم الملف كبير. الحد الأقصى 5 ميجابايت.');
    const buf = await file.arrayBuffer(); let rows;
    try {
      if (/\.xls$/i.test(file.name)) throw 0;
      rows = new Uint8Array(buf, 0, Math.min(2, buf.byteLength)).join() === '80,75' ? await xlsx(buf) : csv(buf);
    } catch { throw Error('تعذّرت قراءة الملف. يرجى حفظه بصيغة ‎.xlsx أو ‎.csv ثم المحاولة مجدداً.'); }
    const norm = x => String(x).replace(/[*\uFEFF]/g, '').trim().toLowerCase();
    let h = -1, map = {};
    for (let i = 0; i < Math.min(rows.length, 10); i++) {
      const m = {};
      rows[i].forEach((c, j) => { for (const k in KEYS) if (!(k in m) && KEYS[k].includes(norm(c))) { m[k] = j; break; } });
      if ('en' in m && 'ar' in m) { h = i; map = m; break; }
    }
    if (h < 0) throw Error('لم أجد عمودي «المصطلح بالإنجليزي» و«المصطلح بالعربي». يرجى استخدام القالب الجاهز.');
    const items = []; let skipped = 0;
    for (const r of rows.slice(h + 1)) {
      if (!r.some(c => String(c).trim())) continue;
      const o = {};
      for (const k in KEYS) o[k] = String(r[map[k]] ?? '').trim().slice(0, 1500);
      o.en && o.ar ? items.push(o) : skipped++;
    }
    return { items, skipped };
  }
  return { read };
})();
