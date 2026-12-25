// Rules and calculations, kept apart from the screens so they can be tested.
const L = {
  STAGES: [['cond', 'Conditions'], ['tech', 'Technical'], ['fin', 'Financial'], ['award', 'Award'], ['agr', 'Agreement'], ['run', 'Work and bills'], ['closed', 'Closed']],
  ROLES: { tender: 'Tender cell', committee: 'Evaluation committee', division: 'Division', accounts: 'Accounts', admin: 'Administrator' },

  // A tender's stage always follows from what is on the file. It is never typed in.
  stage(t) {
    if (t.cancel) return 'cancel';
    if (t.closed) return 'closed';
    if (t.agr) return 'run';
    if (t.award) return 'agr';
    if (t.fin?.final) return 'award';
    if (t.tech?.final) return 'fin';
    return t.locked ? 'tech' : 'cond';
  },

  // Result of one condition for one bidder. A number condition decides itself.
  mark(c, b) {
    const m = b.marks?.[c.id];
    if (!m) return null;
    if (c.kind === 'min' && m.v !== 'clar') return Number(m.val) >= Number(c.min) ? 'pass' : 'fail';
    return m.v;
  },

  // A bidder can be excluded only by failing a mandatory condition of the tender.
  verdict(t, b) {
    let open = 0; const fails = [];
    for (const c of t.conds || []) {
      const r = L.mark(c, b);
      if (!r || r === 'clar') open++;
      else if (r === 'fail' && c.must) fails.push(c);
    }
    return { open, fails, state: open ? 'open' : fails.length ? 'out' : 'in' };
  },
  bidders: t => Object.values(t.bidders || {}).sort((a, b) => a.n - b.n),
  qualified: t => L.bidders(t).filter(b => L.verdict(t, b).state === 'in'),

  amount(t, p) { return t.quote === 'pct' ? Math.round(t.estimate * (1 + Number(p) / 100)) : Number(p); },
  ranking(t) {
    const q = L.qualified(t).filter(b => b.price != null).map(b => ({ b, amt: L.amount(t, b.price) })).sort((x, y) => x.amt - y.amt || x.b.n - y.b.n);
    let rank = 0, last = null;
    q.forEach(r => { if (r.amt !== last) { rank++; last = r.amt; } r.rank = rank; });
    q.forEach(r => { r.tie = q.filter(x => x.rank === r.rank).length > 1; r.diff = t.estimate ? (r.amt / t.estimate - 1) * 100 : 0; });
    return q;
  },

  endDate: a => a.ext?.length ? a.ext[a.ext.length - 1].end : a.end,
  days: (a, b) => Math.round((Date.UTC(...L.ymd(b)) - Date.UTC(...L.ymd(a))) / 864e5),
  ymd(s) { const [y, m, d] = s.split('-').map(Number); return [y, m - 1, d]; },

  ld(a, value, workTo) {
    const late = workTo && L.endDate(a) ? L.days(L.endDate(a), workTo) : 0;
    if (late <= 0) return { late: 0, pct: 0, amt: 0 };
    const pct = Math.min(Math.ceil(late / 7) * Number(a.ldRate || 0), Number(a.ldMax || 0));
    return { late, pct, amt: Math.round(value * pct / 100) };
  },

  // v.value is on the same basis as the agreement (with GST if a.incl, else without).
  bill(a, v) {
    const n = x => Number(x) || 0, g = n(a.gst) / 100, value = n(v.value);
    const base = a.incl ? Math.round(value / (1 + g)) : value;
    const gst = a.incl ? value - base : Math.round(base * g);
    const total = base + gst, p = k => Math.round(base * n(v[k]) / 100);
    const ded = { tds: p('tds'), gtds: p('gtds'), cess: p('cess'), sd: p('sd'), ld: Math.round(n(v.ld)), other: Math.round(n(v.other)) };
    const deds = Object.values(ded).reduce((s, x) => s + x, 0);
    return { base, gst, total, ded, deds, net: total - deds };
  },
  // ---- previous tenders list: tender, agreement, date, two amounts, firm, three codes, work ----
  iso(v) {
    if (v instanceof Date && !isNaN(v)) { v = new Date(v.getTime() + 36e5); return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`; }
    const m = String(v ?? '').trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/), n = String(v ?? '').trim().match(/^(\d{4})-(\d\d)-(\d\d)$/);
    if (n) return n[0];
    return m && +m[2] <= 12 && +m[1] <= 31 ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
  },
  clean: s => String(s ?? '').replace(/\s+/g, ' ').trim(),
  agrNo: s => L.clean(s).replace(/-\s+(?=\d)/g, '-').replace(/\s*\(\s*GEMC/i, ' (GEMC').replace(/\s+\)/g, ')'),
  key: s => { const m = L.agrNo(s).match(/GEMC-?\s*(\d+)/i); return m ? m[1] : L.agrNo(s).toLowerCase().replace(/[^a-z0-9]/g, ''); },
  num: s => Number(String(s ?? '').replace(/[₹,\s]/g, '')),
  row(o) {
    const r = { no: L.clean(o.no), agr: L.agrNo(o.agr), date: o.date, amount: L.num(o.amount), di: L.num(o.di) || 0, firm: L.clean(o.firm), vendor: L.clean(o.vendor), sap1: L.clean(o.sap1), sap2: L.clean(o.sap2), work: L.clean(o.work), start: o.start || '', end: o.end || '', je: L.clean(o.je) };
    r.err = [!r.no && 'tender number', !r.agr && 'agreement number', !r.date && 'date', !(r.amount > 0) && 'amount', !r.firm && 'firm', !r.work && 'name of work'].filter(Boolean);
    return r;
  },
  // Text of a PDF in the attached format, whatever the line breaks.
  parseText(t) {
    const no = '\\d+\\/[A-Z]+(?:\\([A-Z]+\\))?\\/?\\s*\\d{4}-\\s*\\d{2}';
    const re = new RegExp(`(${no})\\s+(${no}\\s*\\(\\s*GEMC-?\\s*\\d+\\s*\\))\\s*(\\d{2}\\.\\d{2}\\.\\d{4})\\s+([\\d,.]+)\\s+([\\d,.]+)\\s+(.+?)\\s+(\\d{10})\\s+(\\d{10})\\s+(\\d{10})\\s+(.*?)(?=\\s*${no}\\s+${no}\\s*\\(|$)`, 'g');
    return [...L.clean(t).matchAll(re)].map(m => L.row({ no: m[1], agr: m[2], date: L.iso(m[3]), amount: m[4], di: m[5], firm: m[6], vendor: m[7], sap1: m[8], sap2: m[9], work: m[10].replace(/\s+20\d\d-\d\d$/, '') }));
  },
  // Rows from Excel, CSV or a paste. The agreement date fixes the position of the other cells.
  parseRows(rows) {
    const out = [];
    for (const r of rows) {
      const d = r.findIndex((c, i) => i >= 2 && L.iso(c)); if (d < 0) continue;
      const code = c => /^\d{10}$/.test(L.clean(c)), rest = r.slice(d + 1), amt = [], codes = [], days = [], txt = [];
      for (const c of rest) { if (L.clean(c) === '') continue; if (L.iso(c)) days.push(L.iso(c)); else if (code(c) && amt.length) codes.push(c); else if (!isNaN(L.num(c)) && amt.length < 2 && !txt.length) amt.push(c); else txt.push(c); }
      out.push(L.row({ no: r[d - 2], agr: r[d - 1], date: L.iso(r[d]), amount: amt[0], di: amt[1], firm: txt[0], vendor: codes[0], sap1: codes[1], sap2: codes[2], work: txt[1], je: txt[2], start: days[0], end: days[1] }));
    }
    return out;
  },
  // Workshops named in a work title, such as "at New Shade No 2 Mau Workshop Mau" or "at Azamgarh, Mau & Ballia Workshop".
  shops(w) {
    const t = L.clean(w), out = new Set(), no = /^(repairing|other|and|or|electricity|different|the|division|transformer|under|center|centre|store|from|at|shade|no|\d+)$/i;
    const add = x => { if (x && !no.test(x)) out.add(x[0].toUpperCase() + x.slice(1).toLowerCase()); };
    for (const m of t.matchAll(/((?:[A-Za-z]+, ?)*[A-Za-z]+ ?& ?)?([A-Za-z]+) workshop(?! (?:cent|division))/gi)) { (m[1] || '').split(/[,&]/).forEach(x => add(x.trim())); add(m[2]); }
    for (const m of t.matchAll(/workshop cent(?:er|re) area ([A-Za-z]+)/gi)) add(m[1]);
    return [...out];
  },
  // Type of work, read from the first deciding word of the work title. The office can set another type by hand.
  WT: [['rep', 'Repairing'], ['rpl', 'Replacement'], ['ct', 'Carriage: Transformers'], ['cm', 'Carriage: Material'], ['co', 'Carriage: Oil'], ['rec', 'Oil reclamation'], ['oth', 'Other']],
  wtype(w) {
    const t = L.clean(w).toLowerCase(), first = o => { let k = '', at = 1e9; for (const [n, re] of o) { const i = t2.search(re); if (i >= 0 && i < at) { at = i; k = n; } } return k; };
    let t2 = t; const k = first([['rec', /reclamation|reclaiming/], ['car', /\bcarriage|loading|cartage|transportation|stacking/], ['rpl', /\breplac/], ['rep', /\brepair/]]);
    if (k !== 'car') return k || 'oth';
    t2 = t.replace(/(transformers?|t\/f|tf) oil/g, 'oil').replace(/(transformers?|t\/f|tf) repair\w*/g, ' ');
    return first([['co', /\boil\b/], ['cm', /\bmaterials?\b|\bscrap\b|\bspares?\b/], ['ct', /\btransformers?\b|\bt\/f\b|\btfs?\b|\bdts?\b/]]) || 'cm';
  },
  firm: n => L.clean(n).replace(/^m\/s\.?\s*/i, '').replace(/\.$/, '').toLowerCase(),
  BANDS: [['0', 'Not started (0%)'], ['a', '1% to 25%'], ['b', '26% to 50%'], ['c', '51% to 75%'], ['d', '76% to 99%'], ['e', 'Complete (100%)']],
  band: p => p <= 0 ? '0' : p >= 99.995 ? 'e' : p <= 25 ? 'a' : p <= 50 ? 'b' : p <= 75 ? 'c' : 'd',
  fy: d => { const [y, m] = d.split('-').map(Number), a = m >= 4 ? y : y - 1; return `${a}-${String(a + 1).slice(2)}`; },
  used: (bills, tid, div, except) => bills.filter(b => b.tid === tid && (!div || b.div === div) && b.status !== 'Returned' && b.id !== except).reduce((s, b) => s + b.value, 0),
};
if (typeof module !== 'undefined') module.exports = L;
