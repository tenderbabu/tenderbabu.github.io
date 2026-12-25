{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = n => '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(Number(n || 0)) ? 0 : 2, maximumFractionDigits: 2 });
const big = n => n >= 1e7 ? '₹' + (n / 1e7).toFixed(2) + ' crore' : n >= 1e5 ? '₹' + (n / 1e5).toFixed(2) + ' lakh' : inr(n);
const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const plus = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const dt = s => s ? s.slice(0, 10).split('-').reverse().join('.') : 'Not given';
const when = s => { const d = new Date(s); return isNaN(d) ? '' : `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const pct = n => (n > 0 ? '+' : '') + n.toFixed(2) + '%';
const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

const S = { tenders: [], bills: [], users: [], divs: [], cfg: [], me: null, ready: {}, q: '', fs: '', fd: '', fy: '', ff: '', fw: '', ft: '', fp: '', fb: '', fm: '', rp: 'agr', bt: '', tt: 'all' };
const SV = window.TBServer || null;
let db = null, assets = null, dl = null, form = null;
const LS = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { } } };

/* ---------- data ---------- */
const COLS = { tenders: 'tenders', bills: 'bills', users: 'users', divs: 'divisions', cfg: 'settings' };
async function put(key, id, fn) {
  let cur = S[key].find(x => x.id === id);
  if (db) { const s = await db.doc(`${COLS[key]}/${id}`).get(); if (s.exists) cur = s.data(); }
  const next = cur ? JSON.parse(JSON.stringify(cur)) : { id };
  const out = fn(next) || next;
  if (db) await db.doc(`${COLS[key]}/${id}`).set(out);
  const i = S[key].findIndex(x => x.id === id);
  i < 0 ? S[key].push(out) : S[key][i] = out;
  render();
}
const log = (o, what) => { (o.log ||= []).push({ at: new Date().toISOString(), by: `${S.me.name}, ${S.me.desig}`, what }); if (o.log.length > 300) o.log.shift(); };
const T = (id, what, fn) => put('tenders', id, t => { fn(t); log(t, what); });
const say = m => { if (cut.a && !m.endsWith('…')) { m += `. PDF made smaller: ${mb(cut.a)} to ${mb(cut.b)}`; cut.a = cut.b = 0; } if (S.nt) { m += '. ' + S.nt; S.nt = ''; } $('#toast').textContent = m; clearTimeout(say.t); say.t = setTimeout(() => $('#toast').textContent = '', 4200); };

// Where a paper is kept in the office Google Drive, so that people can also find it there.
const place = (kind, t, x = {}) => { const d = (t?.divs || []).map(divName).join(', ') || 'Not given', at = x.date || t?.agr?.date || t?.published || today(), no = x.no || (kind === 'Agreements' ? t?.agr?.no : '') || t?.no || ''; return { pre: kind === 'Agreements' || kind === 'Bills' ? no.replace(/\s*\(\s*GEMC.*/i, '') : '', path: kind === 'Bidder papers' ? [kind, L.fy(at), no || 'Tender', x.firm].filter(Boolean) : [kind, d, L.fy(at)] }; };
// A scanned PDF is made smaller by saving its page pictures again, at most 2200 dots on the long side, at a lower quality. Typed text is not touched, and a digitally signed file is never changed.
async function shrink(f) {
  if (!/\.pdf$/i.test(f.name) || f.size < 400000) return f;
  try {
    const u = new Uint8Array(await f.arrayBuffer()), raw = new TextDecoder('latin1').decode(u); if (/\/ByteRange|\/Encrypt\b/.test(raw)) return f;
    const P = await lib('PDFLib', 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js'), N = P.PDFName.of, d = await P.PDFDocument.load(u, { updateMetadata: false }); if (d.catalog.get(N('AcroForm'))) return f;
    let done = 0;
    for (const [ref, o] of d.context.enumerateIndirectObjects()) {
      if (!(o instanceof P.PDFRawStream) || String(o.dict.get(N('Subtype'))) !== '/Image' || !/^\[?\s*\/DCTDecode\s*\]?$/.test(String(o.dict.get(N('Filter')))) || o.contents.length < 60000 || o.dict.get(N('Decode')) || o.dict.get(N('Mask')) || o.dict.get(N('SMask')) || o.dict.get(N('DecodeParms'))) continue;
      const cs = d.context.lookup(o.dict.get(N('ColorSpace'))), icc = cs instanceof P.PDFArray ? cs.lookup(1) : null; if (!/^\/Device(RGB|Gray)$/.test(String(cs)) && !(icc?.dict && /^[13]$/.test(String(icc.dict.get(N('N')))))) continue;
      const im = await createImageBitmap(new Blob([o.contents], { type: 'image/jpeg' })), c = document.createElement('canvas'); if (im.width !== Number(String(d.context.lookup(o.dict.get(N('Width'))))) || im.height !== Number(String(d.context.lookup(o.dict.get(N('Height')))))) { im.close(); continue; }
      const k = Math.min(1, 2200 / Math.max(im.width, im.height)), g = (c.width = Math.round(im.width * k), c.height = Math.round(im.height * k), c.getContext('2d')); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); im.close(); const w = c.width, h = c.height;
      const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .55)); c.width = c.height = 0; if (!b || b.size > o.contents.length * .85) continue;
      const dict = o.dict.clone(d.context); dict.set(N('ColorSpace'), N('DeviceRGB')); dict.set(N('Width'), P.PDFNumber.of(w)); dict.set(N('Height'), P.PDFNumber.of(h)); dict.set(N('Length'), P.PDFNumber.of(b.size)); d.context.assign(ref, P.PDFRawStream.of(dict, new Uint8Array(await b.arrayBuffer()))); done++;
    }
    if (!done) return f;
    const out = await d.save(); return out.length < f.size * .85 && (await P.PDFDocument.load(out)).getPageCount() === d.getPageCount() ? new File([out], f.name, { type: 'application/pdf' }) : f;
  } catch (e) { console.warn('kept as it is', e); return f; }
}
// Shrinks before upload, and tells how much was saved with the next message.
const cut = { a: 0, b: 0 };
const small = async f => { if (/\.pdf$/i.test(f.name) && f.size >= 400000) say('Making the PDF smaller…'); const o = await shrink(f); if (o !== f) { cut.a += f.size; cut.b += o.size; } return o; };
async function upload(input, at) {
  const out = [];
  for (let f of input?.files || []) {
    if (assets) { f = await small(f); const a = await assets.upload(f, at); out.push({ id: a.id, name: f.name, size: f.size }); }
    else out.push({ name: f.name });
  }
  return out;
}
const files = a => (a || []).map(f => f.id && SV ? `<button type="button" class="lnk" data-act="openfile" data-id="${esc(f.id)}" data-n="${esc(f.name)}">${esc(f.name)}</button>` : f.id ? `<a href="/_blob/${encodeURIComponent(f.id)}" target="_blank" rel="noopener">${esc(f.name)}</a>` : `<span>${esc(f.name)}</span>`).join(', ') || '<span class="soft">No file attached</span>';

/* ---------- who may do what ---------- */
// The administrator can also do all tender cell work. Approval, bills and payment stay with their own desks.
// An AE/JE user is a division user limited to some workshops (and, if chosen, some firms). can(): may change records of the division or tender cell.
const subU = () => S.me?.role === 'division' && S.me.scope?.ws?.length ? S.me.scope : null, can = () => is('tender') || (S.me?.role === 'division' && !subU()), canBill = () => S.me?.role === 'division' && (!subU() || !!subU().bill);
const is = (...r) => r.includes(S.me?.role) || (S.me?.role === 'admin' && r.includes('tender'));
const divName = c => S.divs.find(d => d.id === c)?.name || c;
const inScope = t => { const u = subU(); if (!u) return true; if (!t?.agr) return false; const w = shopSet(t) || t.agr.wsa || (wsGroup(t) === ALLW ? ['*'] : shopRaw(t)); return ((w.includes('*') && !!u.all) || w.some(x => u.ws.includes(x))) && (!u.firms?.length || u.firms.includes(L.firm(win(t)))); };
const mineT = () => S.tenders.filter(t => !is('division') || (t.divs.includes(S.me.div) && inScope(t))).sort((a, b) => b.published.localeCompare(a.published));
const mineB = () => S.bills.filter(b => !is('division') || (b.div === S.me.div && (!subU() || inScope(S.tenders.find(t => t.id === b.tid))))).sort((a, b) => b.date.localeCompare(a.date));
const stName = t => { const s = L.stage(t); return s === 'cancel' ? 'Cancelled' : L.STAGES.find(x => x[0] === s)[1]; };

function waiting(me = S.me) {
  const out = [], add = (t, tab, what) => out.push({ t, tab, what });
  for (const t of S.tenders) {
    const s = L.stage(t), n = L.bidders(t).length;
    if (me.role === 'tender' || me.role === 'admin') {
      if (s === 'cond') add(t, 'cond', t.conds?.length ? 'Lock the conditions before bids are opened' : 'Enter the tender conditions');
      if (s === 'tech' && !t.tech?.sent) add(t, 'tech', !n ? 'Add the bidders' : t.tech?.back ? 'Sent back by committee: ' + t.tech.back : 'Complete technical marking');
      if (s === 'fin' && !t.fin?.sent) add(t, 'fin', t.fin?.back ? 'Sent back by committee: ' + t.fin.back : 'Enter prices and recommend');
      if (s === 'award') add(t, 'award', 'Issue the letter of award');
      if (s === 'agr') add(t, 'agr', t.portal === 'GeM' ? 'Upload the GeM contract' : 'Upload the signed agreement');
    }
    if (me.role === 'committee') {
      if (s === 'tech' && t.tech?.sent) add(t, 'tech', 'Approve technical evaluation');
      if (s === 'fin' && t.fin?.sent) add(t, 'fin', 'Approve financial recommendation');
    }
  }
  for (const b of S.bills) {
    const t = S.tenders.find(x => x.id === b.tid); if (!t) continue;
    if (me.role === 'division' && !me.scope?.ws?.length && b.div === me.div && b.status === 'Prepared') add(t, 'run', `Check bill ${b.no} prepared by ${b.log?.at(-1)?.by || 'division staff'}`);
    if (me.role === 'division' && b.div === me.div && b.status === 'Returned') add(t, 'run', `Bill ${b.no} returned: ${b.back}`);
    if (me.role === 'accounts' && b.status === 'Submitted') add(t, 'run', `Check bill ${b.no}, ${divName(b.div)}`);
    if (me.role === 'accounts' && b.status === 'Passed') add(t, 'run', `Enter payment for bill ${b.no}`);
  }
  return out;
}
function dates() {
  const out = [], now = today();
  for (const t of mineT()) {
    const s = L.stage(t);
    if (['cond', 'tech'].includes(s) && t.close && t.close >= now) out.push({ t, tab: 'tender', d: t.close, what: 'Bid closing' });
    if (s === 'run') { if (L.endDate(t.agr) && !t.old) out.push({ t, tab: 'agr', d: L.endDate(t.agr), what: 'Completion date' }); if (t.agr.pbg?.exp) out.push({ t, tab: 'agr', d: t.agr.pbg.exp, what: 'Performance guarantee expires' }); }
    if (s === 'agr' && t.award.signBy) out.push({ t, tab: 'award', d: t.award.signBy, what: 'Agreement to be signed by' });
  }
  return out.filter(x => L.days(now, x.d) <= 60).sort((a, b) => a.d.localeCompare(b.d));
}

const COL = { no: 'Tender no.', agr: 'Agreement / GeM contract no.', date: 'Date', amount: 'Agreement amount', di: 'DI amount', firm: 'Firm', vendor: 'Vendor code', sap1: 'PO number', sap2: 'DI number', work: 'Name of work' };
const colName = k => S.cfg.find(x => x.id === 'cols')?.[k] || COL[k];
const jes = () => [...new Set([...S.tenders.map(t => t.agr?.je), ...S.bills.map(b => b.je)].filter(Boolean))].sort();
const period = (a, b) => a || b ? `${a ? dt(a) : '?'} to ${b ? dt(b) : '?'}` : 'Not entered';
const isSample = t => /SAMPLE/i.test(t.no);
/* ---------- navigation ---------- */
const NAV = () => [['home', 'Home'], ['tenders', 'Tenders'], ['bills', 'Bills'], ...(can() || is('accounts') ? [['upload', 'Upload']] : []), ['reports', 'Reports'], ...(is('admin') || (S.me.role === 'division' && can()) ? [['users', S.me.role === 'division' ? 'User IDs' : 'Users']] : [])];
const IC = { home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', tenders: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5"/>', bills: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6"/>', upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v4h16v-4"/>', reports: '<path d="M4 20V11M10 20V4M16 20v-7M22 20H2"/>', users: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>' };
const route = () => { const h = location.hash.slice(1); if (h.startsWith('t-')) { const [, id, tab] = h.split('-'); return { page: 'file', id, tab: tab || 'tender' }; } return { page: h || 'home' }; };
const link = (t, tab) => `#t-${esc(t.id)}-${tab}`;

document.querySelectorAll('[data-face]').forEach(e => e.innerHTML = Babu.badge); $('#art').innerHTML = Babu.scene;
function story(k) { clearTimeout(story.t); $('#story').className = k; $('#tell').textContent = k === 'bad' ? 'Files everywhere, and the tender is still pending.' : 'Every tender, agreement and bill on one screen.'; document.querySelectorAll('[data-story]').forEach(b => b.setAttribute('aria-pressed', b.dataset.story === k)); }
document.querySelectorAll('[data-story]').forEach(b => b.addEventListener('click', () => story(b.dataset.story)));
function lock() {
  if (!S.me && $('#login').hidden) { story('bad'); story.t = setTimeout(() => story('good'), 4500); }
  $('#boot').hidden = true; $('#login').hidden = !!S.me; $('#app').hidden = !S.me;
  if (S.me) return false;
  if (SV) return true;
  const o = S.users.filter(u => u.active).map(u => `<option value="${esc(u.id)}">${esc(u.login)} (${esc(u.role === 'division' ? divName(u.div) : L.ROLES[u.role])})</option>`).join('');
  if (lock.o !== o) { const v = $('#lu').value; $('#lu').innerHTML = lock.o = o; if (v) $('#lu').value = v; }
  return true;
}
function render() {
  if (lock()) return;
  known = null; const r = route(), n = waiting().length;
  $('#nav').innerHTML = NAV().map(([k, l]) => `<a href="#${k}" ${r.page === k || (r.page === 'file' && k === 'tenders') ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>${l}${k === 'home' && n ? `<i aria-label="${n} waiting">${n}</i>` : ''}</a>`).join('');
  const sel = $('#who');
  if (SV) { $('#mename').innerHTML = `<b>${esc(S.me.name)}</b><br>${esc(subU() ? `${divName(S.me.div)}${subU().ws.includes('*') ? '' : ', ' + subU().ws.join(', ')}` : S.me.role === 'division' ? divName(S.me.div) : L.ROLES[S.me.role])}`; }
  else if (document.activeElement !== sel) sel.innerHTML = S.users.filter(u => u.active).map(u => `<option value="${esc(u.id)}" ${u.id === S.me.id ? 'selected' : ''}>${esc(u.name)}, ${esc(u.role === 'division' ? divName(u.div) : L.ROLES[u.role])}</option>`).join('');
  $('#bk').hidden = r.page === 'home';
  const keep = document.activeElement?.id, pos = document.activeElement?.selectionStart, sx = $('.rib')?.scrollLeft, gx = $('.gridwrap')?.scrollLeft;
  $('#main').innerHTML = (PAGES[r.page] || PAGES.home)(r);
  const rb = $('.rib'), on = rb?.querySelector('[aria-selected=true]');
  if (on) rb.scrollLeft = Math.max(0, on.offsetLeft - rb.offsetLeft - 60); else if (rb && sx) rb.scrollLeft = sx;
  const rt = $('.rt [aria-selected=true]'); if (rt) rt.parentElement.scrollLeft = Math.max(0, rt.offsetLeft - rt.parentElement.offsetLeft - 60);
  if (gx && $('.gridwrap')) $('.gridwrap').scrollLeft = gx;
  if (keep && (keep === 'q' || FL.includes(keep))) { const e = $('#' + keep); e?.focus(); if (keep === 'q') e?.setSelectionRange(pos, pos); }
}

const empty = (h, p, b = '') => `<div class="box stack-y"><h2>${h}</h2><p>${p}</p>${b ? `<div class="row">${b}</div>` : ''}</div>`;
const btn = (act, label, c = '', data = '') => `<button type="button" class="btn ${c}" data-act="${act}" ${data}>${label}</button>`;
const tItem = (t, tab, right, sub) => `<a class="item" href="${link(t, tab)}"><span><b>${esc(t.title)}</b><br><span class="soft sm">${sub}</span></span><span class="num">${right}</span></a>`;

const drv = () => S.cfg.find(x => x.id === 'drive'), full = d => d?.lim > 0 ? d.used / d.lim * 100 : 0;
const inSup = () => { const m = new Map(), add = (a, at) => { for (const f of a || []) if (f.id && !f.id.startsWith('g_')) m.set(f.id, { id: f.id, name: f.name, folder: at().path, pre: at().pre }); };
  for (const t of S.tenders) { add(t.files, () => place('Tender papers', t)); for (const c of t.corr || []) add(c.files, () => place('Tender papers', t)); add(t.award?.files, () => place('Award letters', t)); for (const b of Object.values(t.bidders || {})) { const at = () => place('Bidder papers', t, { firm: b.name }); add(b.files, at); for (const k of Object.values(b.marks || {})) add(k.files, at); } add(t.agr?.files, () => place('Agreements', t)); }
  for (const b of S.bills) { const t = S.tenders.find(x => x.id === b.tid); add(b.files, () => place('Bills', t, b)); } return [...m.values()]; };
/* ---------- dashboard summary ---------- */
// One line for each agreement and division, so that a shared agreement counts only its own share under each division.
const dashRows = (list = agrs()) => list.flatMap(t => (is('division') ? [S.me.div] : t.divs).map(d => { const bs = S.bills.filter(b => b.tid === t.id && b.div === d && b.status !== 'Returned'), u = bs.reduce((s, b) => s + b.value, 0), v = t.agr.alloc?.[d] ?? (t.divs.length === 1 ? t.agr.amount : 0); return { t, d, v, u, p: bs.filter(b => b.status === 'Paid').reduce((s, b) => s + b.value, 0), y: L.fy(t.agr.date), f: L.firm(win(t)), fn: win(t), w: wsGroup(t), k: wtOf(t) }; }));
const dSum = x => { const s = k => x.reduce((a, r) => a + r[k], 0), ids = new Map(); for (const r of x) { const o = ids.get(r.t.id) || { u: 0, v: 0 }; o.u += r.u; o.v += r.v; ids.set(r.t.id, o); } const a = [...ids.values()], c = a.filter(o => o.v > 0 && o.u >= o.v - .5).length, z = a.filter(o => o.u < .5).length, v = s('v'), u = s('u'); return { n: a.length, z, m: a.length - c - z, c, v, u, p: s('p'), b: v - u, pc: v ? u / v * 100 : 0 }; };
const dBy = (x, k) => { const m = new Map(); for (const r of x) m.has(r[k]) ? m.get(r[k]).push(r) : m.set(r[k], [r]); return [...m]; };
const lk = n => (n / 1e5).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Every number of agreements opens the list behind it; amounts are plain. DL keeps those lists until the page is drawn again; p picks the part: all, not started, in progress, completed, billed, paid, balance.
const DL = [], PART = { a: ['', () => true], z: ['Not started', o => o.u < .5], m: ['In progress', o => o.u >= .5 && o.u < o.v - .5], c: ['Completed', o => o.v > 0 && o.u >= .5 && o.u >= o.v - .5], u: ['Billed', o => o.u > .5], p: ['With payment', o => o.p > .5], b: ['With balance', o => o.v - o.u > .5] };
const dNum = (x, label, p, text) => `<button type="button" class="nm" data-act="dlist" data-i="${DL.push([x, label, p]) - 1}" aria-label="${text}, show list">${text}</button>`;
const dCells = (x, label) => { const q = dSum(x), n = (v, c, p) => `<td class="${v ? c : 'z'}">${v ? dNum(x, label, p, v) : v}</td>`, m = (v, c) => `<td class="${Math.abs(v) > .5 ? c : 'z'}">${lk(v)}</td>`; return n(q.n, '', 'a') + n(q.z, 'o', 'z') + n(q.m, '', 'm') + n(q.c, 'g', 'c') + m(q.v, '') + m(q.u, '') + m(q.p, 'g') + m(q.b, 'o') + `<td class="pcb" data-v="${q.pc}"><b>${q.pc > 0 && q.pc < 1 ? '<1' : Math.floor(q.pc + 1e-9)}%</b><span class="bar"><i style="width:${Math.min(100, q.pc)}%"></i></span></td>`; };
const opened = new Set(), isOpen = k => !!opened.every9 || opened.has(k);
const dGo = (label, o) => `<button type="button" class="dn2" data-act="dgo" ${Object.entries(o).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}>${esc(label)}</button>`;
const dTap = (key, label) => `<button type="button" class="dn2 tap" data-act="dtap" data-k="${esc(key)}" id="tap-${esc(key)}" aria-expanded="${isOpen(key)}">${esc(label)}<i aria-hidden="true">${isOpen(key) ? '▴' : '▾'}</i></button>`;
const dTable = (head, rows, all, col = '') => `<div class="scroll"><table class="dsh"><thead><tr><th rowspan="2">${head}</th>${col ? `<th rowspan="2">${col}</th>` : ''}<th colspan="4" class="ho">Agreements</th><th colspan="4" class="hg">Value (₹ in lakh)</th><th rowspan="2" class="hb">Work completed</th></tr><tr><th class="ho">Total</th><th class="ho">Not started</th><th class="ho">In progress</th><th class="ho">Completed</th><th class="hg">Agreement</th><th class="hg">Billed</th><th class="hg">Paid</th><th class="hg">Balance</th></tr></thead><tbody>${rows}<tr class="tot"><th scope="row">Total</th>${col ? '<td></td>' : ''}${dCells(all, 'All agreements')}</tr></tbody></table></div>`;
const tapAt = k => `data-act="dtap" data-k="${esc(k)}"`;      // the whole line opens, not only its name
const dRow = (name, x, c = '', tap = '', col = null) => `<tr class="${c}${tap ? ' tl' : ''}" ${tap ? tapAt(tap) : ''}><th scope="row">${name}</th>${col == null ? '' : `<td class="wsn">${col}</td>`}${dCells(x, name)}</tr>`;
const years = x => dBy(x, 'y').sort((a, b) => b[0].localeCompare(a[0]));
const shopsBy = x => dBy(x, 'w').sort((a, b) => (a[0] === ALLW) - (b[0] === ALLW) || a[0].localeCompare(b[0]));
const firmsBy = x => dBy(x, 'f').sort((a, b) => b[1].reduce((s, r) => s + r.v, 0) - a[1].reduce((s, r) => s + r.v, 0));
const dSec = (t, h, sub = '') => `<section class="stack-y dsec" data-t="${t}"><div class="row sp dhd"><h2>${t}</h2><div class="row">${dl ? btn('dxl', 'Excel', 's', `data-k="${t}"`) : ''}${SV ? btn('dpr', 'Print / PDF', 's', `data-k="${t}"`) : ''}</div></div>${h}${sub}</section>`;
// Firms under their workshop, each workshop closed by its own total.
const firmLines = (r, d) => shopsBy(r).map(([w, z]) => `<tr class="wsh"><th scope="rowgroup" colspan="10">${esc(w === ALLW ? w : w + ' workshop')}</th></tr>` + firmsBy(z).map(([f, y]) => dRow(dGo(y[0].fn, { ...(d ? { fd: d } : {}), fw: w, ff: f }), y, 'in')).join('') + dRow(esc(w === ALLW ? 'All workshops total' : w + ' workshop total'), z, 'wst')).join('');
// Lines of the work type table: carriage has its three kinds and then its own total. Other shows only when there is one.
const typeRows = x => { const g = k => x.filter(r => r.k === k), o = g('oth'); return [['Repairing', g('rep'), '', 'rep'], ['Replacement', g('rpl'), '', 'rpl'], ...CAR.map(k => [wtName(k), g(k), 'in', k]), ['Carriage total', x.filter(r => CAR.includes(r.k)), 'grp', 'car'], ['Oil reclamation', g('rec'), '', 'rec'], ...(o.length ? [['Other', o, '', 'oth']] : [])]; };
const typeTable = (x, d) => dTable('Work type', typeRows(x).map(([l, r, c, k]) => dRow(dGo(l, d ? { fd: d, ft: k } : { ft: k }), r, c)).join(''), x);
const typeGrid = (head, rows, all) => { const oth = all.some(r => r.k === 'oth'), G = [['rep', 'ho'], ['rpl', 'hb'], ['ct', 'hg'], ['cm', 'hg'], ['co', 'hg'], ['car', 'hg ht'], ['rec', 'hy'], ...(oth ? [['oth', 'hb']] : []), ['', '']], cell = (x0, k, l) => { const x = !k ? x0 : x0.filter(r => k === 'car' ? CAR.includes(r.k) : r.k === k), q = dSum(x), nm = (l === 'Total' ? 'All agreements' : l) + (k ? ', ' + (k === 'car' ? 'Carriage total' : wtName(k)) : ''), c = k === 'car' ? ' ct' : k ? '' : ' al'; return `<td class="${q.n ? '' : 'z'}${c}">${q.n ? dNum(x, nm, 'a', q.n) : 0}</td><td class="${q.v ? '' : 'z'}${c}">${lk(q.v)}</td>`; }, th = (k, l) => `<th colspan="2" rowspan="2" class="${G.find(g => g[0] === k)[1]}">${l}</th>`;
  return `<div class="scroll"><table class="dsh mx"><thead><tr><th rowspan="3">${head}</th>${th('rep', 'Repairing')}${th('rpl', 'Replacement')}<th colspan="8" class="hg">Carriage</th>${th('rec', 'Oil reclamation')}${oth ? th('oth', 'Other') : ''}${th('', 'Total')}</tr><tr>${['Transformers', 'Material', 'Oil'].map(l => `<th colspan="2" class="hg">${l}</th>`).join('')}<th colspan="2" class="hg ht">Carriage total</th></tr><tr>${G.map(g => `<th class="${g[1]}">No.</th><th class="${g[1]}">₹ lakh</th>`).join('')}</tr></thead><tbody>${[...rows, ['Total', all, 'tot']].map(([l, x, c = '', tap = '', more = '']) => `<tr class="${c}${tap ? ' tl' : ''}" ${tap ? tapAt(tap) : ''}><th scope="row">${l}</th>${G.map(g => cell(x, g[0], l)).join('')}</tr>${more ? `<tr class="more"><td colspan="${G.length * 2 + 1}">${more}</td></tr>` : ''}`).join('')}</tbody></table></div>`; };
const tapBar = (k, label, html) => `<button type="button" class="tapbar" ${tapAt(k)} id="tap-${esc(k)}" aria-expanded="${isOpen(k)}">${label}<i aria-hidden="true">${isOpen(k) ? '▴' : '▾'}</i><span class="soft sm">${isOpen(k) ? 'Tap to close' : 'Tap to open'}</span></button>${isOpen(k) ? html() : ''}`;
function dashboard() {
  const x = dashRows(); DL.length = 0; if (!x.length) return ''; const q = dSum(x), ask = x.filter(r => wsAsk(r.t) && canWs(r.t)).length;
  const tools = `<div class="row sp dtools"><span class="soft">All summaries</span><div class="row"><button type="button" class="circ" data-act="chart" title="Charts and one pager" aria-label="Charts and one pager"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V11M10 20V4M16 20v-7M22 20H2"/></svg></button>${dl ? btn('dxl', 'Excel', 's p') : ''}${SV ? btn('dpr', 'Print / PDF', 's') : ''}</div></div>`;
  const tiles = tools + `<div class="skpi six">${[['Agreements', q.n, `${q.z} not started`, 0, 'a'], ['Agreement value', big(q.v), 'total awarded', 1], ['Billed', big(q.u), `${q.pc.toFixed(q.pc && q.pc < 10 ? 1 : 0)}% of value`, 5], ['Paid', big(q.p), 'by accounts', 3], ['Balance', big(q.b), 'left to bill', 4], ['Completed', q.c, `${q.m} in progress`, 2, 'c']].map(([l, v, d, k, p]) => { const h = `<b>${l}</b><strong>${v}</strong><span>${d}</span>`; return p ? `<button type="button" class="k${k}" data-act="dlist" data-i="${DL.push([x, 'All agreements', p]) - 1}">${h}</button>` : `<div class="k${k}">${h}</div>`; }).join('')}</div>`;
  const note = ask ? `<div class="row sp"><p class="soft">${pl(ask, 'agreement')} ${ask > 1 ? 'do' : 'does'} not name a workshop, so ${ask > 1 ? 'they are' : 'it is'} counted under All workshops.</p>${btn('wsask', 'Choose workshop', 's')}</div>` : '';
  const yr = dSec('Year wise summary', dTable('Financial year', years(x).map(([y, r]) => dRow(dGo(y, { fy: y }), r)).join(''), x));
  if (is('division')) {
    const kids = (r, k, how, c = 'in') => isOpen(k) ? how.map(([l, z, f]) => dRow(dGo(l, f), z, c)).join('') : '', tapRow = (k, l, r, c, n) => dRow(dTap(k, l) + (n ? `<span class="soft sm">${n}</span>` : ''), r, c + (isOpen(k) ? ' grp' : ''), k);
    const byFirm = (r, w) => firmsBy(r).map(([f, z]) => [z[0].fn, z, { fw: w, ff: f }]), byShop = (r, f) => shopsBy(r).map(([w, z]) => [w === ALLW ? w : w + ' workshop', z, { ...f, fw: w }]);
    const ws9 = dTable('Workshop and firm', shopsBy(x).map(([w, r]) => tapRow('w-' + w, w, r, '', pl(firmsBy(r).length, 'firm')) + kids(r, 'w-' + w, byFirm(r, w))).join(''), x);
    const wt9 = dTable('Work type and workshop', typeRows(x).map(([l, r, c, k]) => !r.length ? dRow(esc(l), r, c) : tapRow('k-' + k, l, r, c) + kids(r, 'k-' + k, byShop(r, { ft: k }), 'in in2')).join(''), x);
    const yr9 = dTable('Financial year and workshop', years(x).map(([y, r]) => tapRow('y-' + y, y, r, '') + kids(r, 'y-' + y, byShop(r, { fy: y }))).join(''), x);
    // Each firm with its workshop beside it. A firm in several workshops opens into one line for each.
    const fm9 = dTable('Firm', firmsBy(x).map(([f, r]) => { const k = 'm-' + f, z = shopsBy(r), n = r[0].fn, go = w => dGo(w, { ff: f, fw: w }); return z.length === 1 ? dRow(dGo(n, { ff: f }), r, '', '', go(z[0][0])) : dRow(dTap(k, n), r, isOpen(k) ? 'grp' : '', k, esc(z.map(y => y[0]).join(', '))) + (isOpen(k) ? z.map(([w, y]) => dRow(esc(n), y, 'in', '', go(w))).join('') : ''); }).join(''), x, 'Workshop'), tip = t => `<p class="soft">Tap a line to see ${t}.</p>`;
    return tiles + dSec('Workshop wise status', tip('its firms') + ws9, note) + dSec('Work type wise summary', tip('its workshops') + wt9, tapBar('wtw', 'All work types together', () => typeGrid('Workshop', shopsBy(x).map(([w, z]) => [dGo(w, { fw: w }), z]), x))) + dSec('Year wise summary', tip('its workshops') + yr9) + dSec('Firm wise progress', '<p class="soft">Tap a firm that has more than one workshop to see each workshop.</p>' + fm9);
  }
  const divs9 = S.divs;
  const ds = dBy(x, 'd').sort((a, b) => divName(a[0]).localeCompare(divName(b[0])));
  const none = divs9.filter(d => !ds.some(([k]) => k === d.id)).map(d => dRow(`<span class="dn2">${esc(d.name)}</span>`, []));
  const shops = tapBar('shops', 'Workshop wise', () => dTable('Division and workshop', ds.map(([d, r]) => dRow(esc(divName(d)), r, 'grp') + shopsBy(r).map(([w, z]) => dRow(dGo(w, { fd: d, fw: w }), z, 'in')).join('')).join(''), x) + note);
  const types = typeGrid('Division', [...ds.map(([d, r]) => { const k = 't-' + d, on = isOpen(k); return [dTap(k, divName(d)), r, on ? 'grp' : '', k, on ? typeTable(r, d) : '']; }), ...divs9.filter(d => !ds.some(([k]) => k === d.id)).map(d => [esc(d.name), []])], x);
  const typeShops = tapBar('wtw', 'Workshop wise', () => typeGrid('Division and workshop', ds.flatMap(([d, r]) => [[esc(divName(d)), r, 'grp'], ...shopsBy(r).map(([w, z]) => [dGo(w, { fd: d, fw: w }), z, 'in'])]), x));
  const firms = dTable('Division, workshop and firm', ds.map(([d, r]) => { const fs = firmsBy(r), k = 'f-' + d; return dRow(dTap(k, divName(d)) + `<span class="soft sm">${pl(fs.length, 'firm')}</span>`, r, isOpen(k) ? 'grp' : '', k) + (isOpen(k) ? firmLines(r, d) + dRow(esc(divName(d)) + ' total', r, 'grp dvt') : ''); }).join(''), x);
  return tiles + dSec('Division wise status', dTable('Division', ds.map(([d, r]) => dRow(dGo(divName(d), { fd: d }), r)).join('') + none.join(''), x), shops) + dSec('Work type wise summary', '<p class="soft">Tap a division line to see its full work type status.</p>' + types, typeShops) + yr + dSec('Firm wise progress', '<p class="soft">Tap a division to see all its firms.</p>' + firms);
}
/* ---------- download and print of the summaries ---------- */
// Draws every summary with all its parts open, away from the screen, and hands over the sections asked for.
function dashParts(k) {
  const keep = [...DL]; opened.every9 = 1;
  const e = document.createElement('div'); try { e.innerHTML = dashboard(); } finally { opened.every9 = 0; } DL.length = 0; DL.push(...keep);
  return [...e.querySelectorAll('.dsec')].filter(x => !k || x.dataset.t === k).map(x => { x.querySelector('.dhd').replaceWith(Object.assign(document.createElement('h2'), { textContent: x.dataset.t })); x.querySelectorAll('.tapbar').forEach(b => { b.replaceWith(Object.assign(document.createElement('h3'), { textContent: x.dataset.t + ': ' + b.firstChild.textContent })); }); x.querySelectorAll(':scope > p, :scope > .row, .dn2 i').forEach(y => y.remove()); return x; });
}
async function dashExcel(k) {
  const X = await lib('ExcelJS', 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js'), wb = new X.Workbook(), E = { style: 'thin', color: { argb: 'FF555555' } }, bd = { top: E, left: E, bottom: E, right: E };
  const col = { ho: 'FFFBD8B0', hg: 'FFCDEEDD', ht: 'FFA9DCC2', hb: 'FFDBE4FD', hy: 'FFFBEEBF' };
  for (const sec of dashParts(k)) {
    const ws = wb.addWorksheet(sec.dataset.t.slice(0, 31), { pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: .3, right: .3, top: .4, bottom: .4, header: .2, footer: .2 } } }); let R = 1;
    const line = (t, z, b) => { const c = ws.getCell(R++, 1); c.value = t; c.font = { bold: b, size: z }; };
    line(sec.dataset.t + (is('division') ? ', ' + divName(S.me.div) : ''), 15, true); line(`Tender Babu, prepared on ${now9()}. Values are in ₹ lakh.`, 10); R++;
    const put9 = (tb, title) => {
      if (title) line(title, 12, true); const used = {}, later = [];
      for (const tr of [...tb.tHead.rows, ...tb.tBodies[0].rows]) {
        if (tr.classList.contains('more')) { later.push([tr.querySelector('table'), tr.previousElementSibling.cells[0].textContent.trim()]); continue; }
        let C = 1; const head = tr.parentNode === tb.tHead;
        for (const td of tr.cells) {
          while (used[R + '_' + C]) C++; const cs = td.colSpan, rs = td.rowSpan; for (let i = 0; i < rs; i++) for (let j = 0; j < cs; j++) used[(R + i) + '_' + (C + j)] = 1;
          const t = td.cloneNode(true); t.querySelectorAll('i').forEach(i => i.remove()); const sp = t.querySelector('.soft'); if (sp) sp.textContent = ' (' + sp.textContent + ')'; const x = t.textContent.trim(), n = x.replace(/,/g, ''), c = ws.getCell(R, C), name = td.tagName === 'TH';
          if (td.dataset.v != null) { c.value = Number(td.dataset.v) / 100; c.numFmt = '0.0%'; } else if (!name && n !== '' && !isNaN(n)) { c.value = Number(n); if (/\./.test(x)) c.numFmt = '#,##0.00'; } else c.value = x;
          const f = head ? col[['ht', 'ho', 'hg', 'hb', 'hy'].find(z => td.classList.contains(z))] || 'FFF2E8D9' : tr.classList.contains('tot') ? 'FFF5E9D8' : /grp|wst/.test(tr.className) ? 'FFE9EFFE' : tr.classList.contains('wsh') ? 'FFFFF4DF' : '';
          c.font = { bold: head || /tot|grp|wst|wsh/.test(tr.className) }; c.alignment = { vertical: 'middle', wrapText: head, horizontal: name && !head ? 'left' : 'center', indent: tr.classList.contains('in') && name ? 1 : 0 };
          for (let i = 0; i < rs; i++) for (let j = 0; j < cs; j++) { const y = ws.getCell(R + i, C + j); y.border = bd; if (f) y.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: f } }; }
          if (cs > 1 || rs > 1) ws.mergeCells(R, C, R + rs - 1, C + cs - 1); C += cs;
        } R++;
      } R++; later.forEach(([x, t]) => put9(x, t + ': work type'));
    };
    for (const e of sec.children) { if (e.tagName === 'H3') { line(e.textContent, 12, true); continue; } const tb = e.querySelector?.('table'); if (tb) put9(tb); }
    ws.getColumn(1).width = 38; for (let i = 2; i < 24; i++) ws.getColumn(i).width = 12;
  }
  await dl.save({ filename: `${(k || 'All summaries').replace(/ /g, '-')}-${today().split('-').reverse().join('-')}.xlsx`, data: await wb.xlsx.writeBuffer() });
}
/* ---------- charts and one pager ---------- */
const CH = { div: 'Division wise', yr: 'Year wise', wt: 'Work type wise', ws: 'Workshop wise', firm: 'Firm wise' };
const SER = { n: [['Completed', '#2e8f5a', q => q.c], ['In progress', '#3d5fd0', q => q.m], ['Not started', '#c8501a', q => q.z]], v: [['Paid', '#2e8f5a', q => q.p / 1e5], ['Billed, not paid', '#3d5fd0', q => (q.u - q.p) / 1e5], ['Balance', '#c8501a', q => q.b / 1e5]] };
const chRows = f => dashRows().filter(r => (!f.d || r.d === f.d) && (!f.y || r.y === f.y) && (!f.w || r.w === f.w) && (!f.t || (f.t === 'car' ? CAR.includes(r.k) : r.k === f.t)));
function chGroups(x, by) {
  let g = by === 'div' ? dBy(x, 'd').map(([k, r]) => [divName(k), r]).sort((a, b) => a[0].localeCompare(b[0])) : by === 'yr' ? years(x).reverse() : by === 'wt' ? typeRows(x).filter(r => r[3] !== 'car' && r[1].length).map(r => [r[0], r[1]]) : by === 'ws' ? shopsBy(x) : firmsBy(x).map(([, r]) => [r[0].fn, r]);
  if (by === 'firm' && g.length > 11) g = [...g.slice(0, 10), [`Other ${g.length - 10} firms`, g.slice(10).flatMap(y => y[1])]];
  return g.map(([l, r]) => ({ l, r, q: dSum(r) }));
}
function chSVG(G, m, H = 400) {
  const W = 1000, rot = G.length > 6 || G.some(g => g.l.length > 16), pb = rot ? 116 : 40, pt = 26, pl9 = rot ? 92 : 62, ih = H - pb - pt, tot = G.map(g => SER[m].reduce((s, z) => s + Math.max(0, z[2](g.q)), 0)), mx = Math.max(...tot, 0) || 1;
  const p = 10 ** Math.floor(Math.log10(mx / 4)), st = Math.max(m === 'n' ? 1 : 0, [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k * 5 >= mx) || p * 10), step = m === 'n' ? Math.ceil(st) : st, top = Math.ceil(mx / step) * step, y = v => pt + ih - v / top * ih, bw = (W - pl9 - 10) / G.length, w = Math.min(64, bw * .62), fmt = v => m === 'n' ? String(v) : v.toLocaleString('en-IN', { maximumFractionDigits: v >= 100 ? 0 : 1 });
  let o = ''; for (let v = 0; v <= top + 1e-9; v += step) o += `<line x1="${pl9}" x2="${W - 6}" y1="${y(v)}" y2="${y(v)}" stroke="${v ? '#e3d8c8' : '#6b5a48'}" stroke-width="1"/><text x="${pl9 - 8}" y="${y(v) + 4}" text-anchor="end" font-size="13" fill="#6b5a48">${fmt(+v.toFixed(2))}</text>`;
  G.forEach((g, i) => { const cx = pl9 + bw * (i + .5); let v = 0; const zs = SER[m].map(z => [z, Math.max(0, z[2](g.q))]).filter(z => z[1] > 0);
    zs.forEach(([z, n], j) => { const y1 = y(v), y2 = y(v + n), h = Math.max(1, y1 - y2 - (j ? 2 : 0)), last = j === zs.length - 1, x0 = cx - w / 2, rr = last ? Math.min(4, h) : 0, yb = y1 - (j ? 2 : 0), yt = yb - h; o += `<path d="M${x0} ${yb}V${yt + rr}Q${x0} ${yt} ${x0 + rr} ${yt}H${x0 + w - rr}Q${x0 + w} ${yt} ${x0 + w} ${yt + rr}V${yb}Z" fill="${z[1]}" data-tip="${esc(g.l)}|${z[0]}: ${m === 'n' ? n : '₹' + fmt(n) + ' lakh'}"/>${h > 20 && zs.length > 1 ? `<text x="${cx}" y="${yt + h / 2 + 5}" text-anchor="middle" font-size="13" font-weight="700" fill="#fff" pointer-events="none">${fmt(n)}</text>` : ''}`; v += n; });
    o += `<text x="${cx}" y="${y(v) - 7}" text-anchor="middle" font-size="15" font-weight="800" fill="#14205c">${fmt(v)}</text>`; const l0 = g.l.replace(/^m\/s\.?\s*/i, ''), l = l0.length > 21 ? l0.slice(0, 20) + '…' : l0; o += rot ? `<text transform="translate(${cx + 6} ${pt + ih + 18}) rotate(-32)" text-anchor="end" font-size="13" fill="#2a2118">${esc(l)}</text>` : `<text x="${cx}" y="${pt + ih + 22}" text-anchor="middle" font-size="14" fill="#2a2118">${esc(l)}</text>`; });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Stacked bar chart. The same figures are in the table below.">${o}</svg>`;
}
function chFacts(x, G, by) {
  const q = dSum(x), K = [], A = [], P = (a, b) => b ? Math.round(a / b * 100) : 0, ids = new Set(x.map(r => r.t.id)), ts = [...new Map(x.map(r => [r.t.id, r.t])).values()], ds = new Set(x.map(r => r.d)), bs = S.bills.filter(b => ids.has(b.tid) && ds.has(b.div)), s9 = (z, f = b => b.net) => z.reduce((s, b) => s + f(b), 0);
  K.push(`${pl(q.n, 'agreement')} worth ${big(q.v)}. ${q.pc && q.pc < 1 ? 'Less than 1' : Math.floor(q.pc)}% of the value is billed.`);
  const t = [...G].filter(g => !/^Other \d/.test(g.l)).sort((a, b) => b.q.v - a.q.v)[0]; if (t && G.length > 1) K.push(`${t.l} has the largest value: ${big(t.q.v)}, ${P(t.q.v, q.v)}% of the total.`);
  if (by !== 'firm') { const f = firmsBy(x); if (f.length > 1) { const z = dSum(f[0][1]); K.push(`${pl(f.length, 'firm')} are working. ${f[0][1][0].fn} has the most: ${big(z.v)} in ${pl(z.n, 'agreement')}.`); } }
  const b = G.filter(g => g.q.pc > 0).sort((a, c) => c.q.pc - a.q.pc)[0]; if (b && G.length > 1) K.push(`${b.l} is ahead on billing, at ${b.q.pc < 1 ? 'less than 1' : Math.floor(b.q.pc)}%.`);
  if (q.u) K.push(`${big(q.p)} is paid out of ${big(q.u)} billed. ${pl(q.c, 'agreement')} fully billed.`); else K.push('No bill is entered yet.');
  const z = ts.filter(y => !S.bills.some(c => c.tid === y.id && c.status !== 'Returned')).sort((a, c) => a.agr.date.localeCompare(c.agr.date)); if (z.length) A.push(`${pl(z.length, 'agreement')} ${z.length > 1 ? 'have' : 'has'} no bill. The oldest is ${z[0].agr.no.replace(/\s*\(\s*GEMC.*/i, '')} of ${dt(z[0].agr.date)}, ${pl(Math.max(0, L.days(z[0].agr.date, today())), 'day')} ago.`);
  const w = k => bs.filter(c => c.status === k); if (w('Prepared').length) A.push(`${pl(w('Prepared').length, 'bill')} with the division for checking.`); if (w('Submitted').length) A.push(`${pl(w('Submitted').length, 'bill')} of ${big(s9(w('Submitted')))} with accounts for checking.`); if (w('Passed').length) A.push(`${pl(w('Passed').length, 'bill')} of ${big(s9(w('Passed')))} passed but not paid.`); if (w('Returned').length) A.push(`${pl(w('Returned').length, 'bill')} returned to the division for correction.`);
  const e = ts.filter(y => L.stage(y) === 'run' && L.endDate(y.agr) && L.endDate(y.agr) < today() && L.used(S.bills, y.id) < y.agr.amount - .5); if (e.length) A.push(`${pl(e.length, 'agreement')} past the completion date with work still to bill.`);
  const c = ts.filter(y => !(y.agr.files || []).some(f => f.id)); if (c.length) A.push(`${pl(c.length, 'agreement')} without an agreement copy.`); if (!A.length) A.push('Nothing needs attention now.');
  return [K, A];
}
const chNow = () => { const f = { by: V('ch_by'), m: V('ch_m'), d: $('#ch_d') ? V('ch_d') : '', y: V('ch_y'), t: V('ch_t'), w: V('ch_w') }, x = chRows(f), G = chGroups(x, f.by), sub = [is('division') ? divName(S.me.div) : f.d ? divName(f.d) : 'All divisions', f.y || 'All years', f.t ? wtName(f.t) : 'All work types', f.w || 'Any workshop'].join(' | '); return { f, x, G, sub, title: `${CH[f.by]}: ${f.m === 'n' ? 'agreements' : 'value in ₹ lakh'}` }; };
const chTiles = q => `<div class="ckpi">${[['Agreements', q.n, 0], ['Agreement value', big(q.v), 1], ['Billed', big(q.u), 5], ['Paid', big(q.p), 3], ['Balance', big(q.b), 4], ['Work completed', (q.pc && q.pc < 1 ? '<1' : Math.floor(q.pc)) + '%', 2]].map(([l, v, k]) => `<div class="k${k}"><b>${l}</b><strong>${v}</strong></div>`).join('')}</div>`;
const chLegend = m => `<p class="lg">${SER[m].map(z => `<span><i style="background:${z[1]}"></i>${z[0]}</span>`).join('')}</p>`;
const chBody = (C, H) => { const [K, A] = chFacts(C.x, C.G, C.f.by), li = (t, a, c) => `<div class="cfx ${c}"><h3>${t}</h3><ul>${a.map(v => `<li>${esc(v)}</li>`).join('')}</ul></div>`; return `${chTiles(dSum(C.x))}<div class="cbox">${chLegend(C.f.m)}${chSVG(C.G, C.f.m, H)}</div><div class="cfs">${li('Key findings', K, 'a')}${li('Working areas', A, 'b')}</div>`; };
const chTable = C => ({ cols: [[CH[C.f.by].replace(' wise', ''), 't', 34], ['Agreements', 'n'], ['Not started', 'n'], ['In progress', 'n'], ['Completed', 'n'], ['Agreement value', 'm'], ['Billed', 'm'], ['Paid', 'm'], ['Balance', 'm'], ['Work completed', 'p', [6, 5]]], rows: C.G.map(({ l, q }) => [l, q.n, q.z, q.m, q.c, q.v, q.u, q.p, q.b, q.pc]), count: [1, dSum(C.x).n] });
/* ---------- bulk upload of old bills ---------- */
const canBulk = () => ['admin', 'accounts', 'division'].includes(S.me.role) && !subU();
const UPC = () => [['di', colName('sap2'), 15, /^di\b(?!.*amount)/i], ['po', colName('sap1'), 15, /^po\b/i], ['agr', 'Agreement / GeM contract no.', 30, /agreement|gem ?c/i], ['firm', 'Firm (only to help you)', 26, /^firm/i], ['no', 'Bill no. *', 16, /^bill (no|number)/i], ['date', 'Bill date *', 13, /^bill date/i], ['type', 'Bill type', 14, /^bill type/i], ['value', 'Work value without GST *', 18, /^work value|^bill (value|amount)/i], ['gst', 'GST %', 8, /^gst ?(%|rate)/i], ['tds', 'Income tax TDS ₹', 13, /^income/i], ['gtds', 'GST TDS ₹', 12, /^gst tds/i], ['cess', 'Labour cess ₹', 12, /^labour/i], ['sd', 'Security deposit ₹', 13, /^security/i], ['ld', 'Late work deduction ₹', 14, /^late|penalty/i], ['other', 'Other recovery ₹', 13, /^other/i], ['from', 'Period from', 13, /^period.*from|^from/i], ['to', 'Period to', 13, /^period.*to|^to$/i], ['ws', 'Workshop', 16, /^workshop/i], ['je', 'JE name', 20, /^je\b/i], ['ref', 'CRAC / MB no.', 16, /crac|\bmb\b|measurement/i], ['status', 'Status *', 13, /^status/i], ['utr', 'Payment ref / UTR', 20, /utr|payment ref/i], ['pdate', 'Payment date', 13, /^payment date|^paid on/i]];
const oldRun = () => mineT().filter(t => t.old && t.agr && L.stage(t) === 'run').sort((a, b) => a.agr.date.localeCompare(b.agr.date) || (parseInt(a.agr.no) || 0) - (parseInt(b.agr.no) || 0));
async function upFormat() {
  const X = await lib('ExcelJS', 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js'), wb = new X.Workbook(), U = UPC(), ws = wb.addWorksheet('Bills', { views: [{ state: 'frozen', ySplit: 1, xSplit: 3 }] }), ts = oldRun(), E = { style: 'thin', color: { argb: 'FFBBBBBB' } }, bd = { top: E, left: E, bottom: E, right: E }, fill = c => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: c } }), n = Math.max(ts.length + 1, 2) + 300, L9 = i => ws.getColumn(i + 1).letter;
  ws.columns = U.map(u => ({ width: u[2] })); U.forEach((u, i) => { const c = ws.getCell(1, i + 1); c.value = u[1]; c.font = { bold: true }; c.border = bd; c.alignment = { wrapText: true, vertical: 'middle', horizontal: 'center' }; c.fill = fill(/\*$/.test(u[1]) ? 'FFFBD8B0' : i < 4 ? 'FFDBE4FD' : 'FFCDEEDD'); });
  ts.forEach((t, r) => { const a = t.agr, v = { di: a.sap2, po: a.sap1, agr: a.no, firm: win(t), gst: a.gst ?? 18, ws: wsGroup(t) }; U.forEach((u, i) => { const c = ws.getCell(r + 2, i + 1); c.value = v[u[0]] ?? null; c.border = bd; if (i < 4) c.font = { color: { argb: 'FF555555' } }; }); });
  U.forEach((u, i) => { ws.getColumn(i + 1).numFmt = ['date', 'from', 'to', 'pdate'].includes(u[0]) ? 'dd.mm.yyyy' : ['di', 'po', 'agr', 'no', 'utr', 'ref'].includes(u[0]) ? '@' : 'General'; });
  const li = (k, l) => { const i = U.findIndex(u => u[0] === k); ws.dataValidations.add(`${L9(i)}2:${L9(i)}${n}`, { type: 'list', allowBlank: true, formulae: [`"${l}"`], showErrorMessage: true, error: 'Choose from the list' }); }; li('status', S.me.role === 'division' ? 'Submitted' : 'Submitted,Passed,Paid'); li('type', 'Running bill,Final bill');
  const h = wb.addWorksheet('How to fill'); h.getColumn(1).width = 110;
  ['HOW TO FILL', '1. Fill the Bills sheet. Your running previous agreements are already there. A line with no bill number and no work value is ignored.', '2. More than one bill for the same agreement: copy the line and fill the next bill.', '3. DI number, PO number or agreement number: any one of them is enough.', '4. Orange columns with * must be filled. Green columns are optional.', '5. Dates as 25.12.2026. Amounts in rupees, not in lakh. Work value is without GST.', '6. Status: Submitted (with accounts), Passed (payment due) or Paid. For Paid, fill the payment date. The UTR is optional.', '7. Payment of a bill that is already in the app: upload the same bill number again with status Paid. The bill is not added twice, only its payment is updated.', '8. Do not change the headings.', '', 'कैसे भरें', '1. Bills शीट भरें। आपके पुराने चालू agreement पहले से लिखे हैं। जिस लाइन में bill no. और work value खाली है, वह छोड़ दी जाएगी।', '2. एक agreement के एक से ज्यादा bill हों तो लाइन copy करके अगला bill भरें।', '3. DI, PO या agreement number में से कोई एक काफी है।', '4. नारंगी (*) कॉलम जरूरी हैं, हरे कॉलम जरूरी नहीं।', '5. तारीख 25.12.2026 की तरह लिखें। रकम रुपये में लिखें, लाख में नहीं। Work value बिना GST के।', '6. Paid के लिए payment date जरूरी है। UTR न हो तो खाली छोड़ सकते हैं।', '7. पहले से दर्ज bill का payment डालने के लिए वही bill number Paid लिखकर दोबारा upload करें।'].forEach((x, i) => { const c = h.getCell(i + 1, 1); c.value = x; c.alignment = { wrapText: true, vertical: 'top' }; c.font = { bold: !x.match(/^\d/), size: 12 }; });
  await dl.save({ filename: 'Old-bills-and-payments-format.xlsx', data: await wb.xlsx.writeBuffer() });
}
// The payment export from SAP (EXPORT_date_time.xlsx) is read as it is. Its own column names are used.
const SAP = { di: 'DI No.', po: 'Contract No.', vendor: 'Vendor Code', firm: 'Vendor Name', no: 'Vendor Bill No.', date: 'Invoice Doc. Date', value: 'Base Invoice Amount', gross: 'Gross Amount', inc: 'Invoice Amount(inc. tax)', npa: 'Net payable amount', tds: 'TDS Contractor', g1: 'TDS CGST', g2: 'TDS SGST', g3: 'TDS IGST', cess: 'Labour Cess', s1: 'Adjustment Amount- Security Deposit', s2: 'Adjustment Amount- Retention', s3: 'Man. Ret. Amount', l1: 'Adjustment Amount- LD', l2: 'Adjustment Amount- LD SGST', l3: 'Adjustment Amount- LD CGST', l4: 'Adjustment Amount- LD IGST', adv: 'Adjustment Amount- Advance', paid: 'Payment Amount', bal: 'Bal. Amt. (residual Amount)', pdate: 'Payment Posting Date', pdoc: 'Payment Document No.', miro: 'Miro Doc No.', fi: 'FI Invoice No' };
function sapRow(r, H, line) {
  const v = k => H[k] == null ? '' : r[H[k]], n = k => L.num(v(k)) || 0, t = k => L.clean(v(k)), sum = (...k) => Math.round(k.reduce((s, x) => s + n(x), 0) * 100) / 100, paid = n('paid') > 0 && t('pdate') && Math.abs(n('bal')) <= 1, net = n('npa') || n('paid'), ds = sum('tds', 'g1', 'g2', 'g3', 'cess', 's1', 's2', 's3', 'l1', 'l2', 'l3', 'l4', 'adv');
  // Bill total: normally the invoice with tax. Where the department pays the GST itself (carriage), it is the gross amount. SAP's gross is already after late work and retention.
  const gross = [n('inc'), sum('gross', 's3', 'l1', 'l2', 'l3', 'l4'), n('gross')].find(x => x > 0 && Math.abs(x - ds - net) <= 1) || n('inc') || n('gross');
  return { sap: 1, line, di: t('di'), po: t('po'), agr: '', vendor: t('vendor'), firm: t('firm'), no: t('no'), date: v('date'), type: '', value: v('value'), gross, paid: n('paid'), tds: v('tds'), gtds: sum('g1', 'g2', 'g3'), cess: v('cess'), sd: sum('s1', 's2', 's3'), ld: sum('l1', 'l2', 'l3', 'l4'), other: v('adv'), from: '', to: '', ws: '', je: '', ref: t('miro') ? 'MIRO ' + t('miro') : t('fi'), status: paid ? 'Paid' : 'Passed', utr: t('pdoc'), pdate: paid ? v('pdate') : '' };
}
async function readBulk(f) {
  const X = await lib('XLSX', 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'); let w; try { w = X.read(await f.arrayBuffer(), { cellDates: true, raw: /\.csv$/i.test(f.name) }); } catch { bad('This file cannot be opened. Save it as Excel and try again.'); }
  const U = UPC(); let rows, at, H;
  for (const n of w.SheetNames) {
    rows = X.utils.sheet_to_json(w.Sheets[n], { header: 1, defval: '' }); at = rows.slice(0, 15).findIndex(r => r.some(c => L.clean(c) === SAP.no) && r.some(c => L.clean(c) === SAP.di)); if (at < 0) continue;
    const h = rows[at].map(c => L.clean(c)); H = {}; for (const k in SAP) { const i = h.indexOf(SAP[k]); if (i >= 0) H[k] = i; } const no = ['value', 'gross', 'date', 'po', 'paid', 'pdate'].filter(k => H[k] == null); if (no.length) bad(`This SAP export has no column: ${no.map(k => SAP[k]).join(', ')}. Add it to the SAP layout and export again.`);
    return rows.slice(at + 1).map((r, i) => sapRow(r, H, at + i + 2)).filter(o => o.no || o.di || o.po);
  }
  for (const n of w.SheetNames) { rows = X.utils.sheet_to_json(w.Sheets[n], { header: 1, defval: '' }); at = rows.slice(0, 12).findIndex(r => r.some(c => /^bill (no|number)/i.test(L.clean(c)))); if (at >= 0) { H = {}; rows[at].forEach((c, i) => { const t = L.clean(c), u = U.find(z => L.clean(z[1]) === t) || U.find(z => z[3].test(t)); if (u && H[u[0]] == null) H[u[0]] = i; }); break; } }
  if (!H || H.value == null || (H.di == null && H.po == null && H.agr == null)) bad('The headings are not found. Use the downloaded format and do not change its headings.');
  return rows.slice(at + 1).map((r, i) => { const o = { line: at + i + 2 }; for (const [k, j] of Object.entries(H)) o[k] = r[j]; return o; }).filter(o => L.clean(o.no) || L.clean(o.value));
}
const missAgr = m => [...new Map((m || []).filter(x => x.miss).map(x => [x.miss.di + '|' + x.miss.po, x.miss])).values()];
// Checks every line. st: new, pay (payment update), same (already there), bad.
function checkBulk(list) {
  const ts = oldRun(), all = mineT().filter(t => t.agr), bill9 = s => s.toLowerCase().replace(/[^a-z0-9]/g, ''), short = s => L.agrNo(s).replace(/\s*\(\s*GEMC.*/i, '').toLowerCase().replace(/[^a-z0-9]/g, ''), seen = new Set(), run = {}, div9 = S.me.role === 'division', day = v => typeof v === 'number' && v > 20000 && v < 80000 ? new Date(Date.UTC(1899, 11, 30) + v * 864e5).toISOString().slice(0, 10) : L.iso(v), rank = { Submitted: 1, Passed: 2, Paid: 3 };
  return list.map(o => {
    const er = [], T9 = k => L.clean(o[k]), N9 = (k, l) => { const s = T9(k); if (!s || s === '-') return 0; const n = L.num(s); if (isNaN(n) || n < 0) { er.push(`${l} is not a number`); return 0; } return Math.round(n * 100) / 100; }, D9 = (k, l) => { if (!T9(k)) return ''; const d = day(o[k]); if (!d) er.push(`${l} is not a date`); return d; };
    let c = null; const hit9 = (k, l, fn) => { if (!T9(k)) return; const z = all.filter(fn); if (!z.length) er.push(`${l} ${T9(k)} is not in the app`); else { const m = c ? c.filter(t => z.includes(t)) : z; if (!m.length && !er.length) er.push('DI, PO and agreement number are of different agreements'); c = m; } };
    const id9 = k => T9(k).replace(/\.0+$/, ''); hit9('di', colName('sap2'), t => t.agr.sap2 === id9('di')); hit9('po', colName('sap1'), t => t.agr.sap1 === id9('po')); hit9('agr', 'Agreement', t => L.key(t.agr.no) === L.key(T9('agr')) || short(t.agr.no) === short(T9('agr')));
    if (o.sap && er.length && !c?.length) er.splice(0, er.length, 'this agreement is not in the app'); const miss = o.sap && er[0] === 'this agreement is not in the app'; if (!c && !er.length) er.push('DI, PO or agreement number is missing'); const t = c?.length === 1 ? c[0] : null; if (!er.length && c.length > 1) er.push(`matches ${c.length} agreements, write the agreement number`);
    if (t && !er.length) { if (!t.old) er.push('this is a new tender, enter its bill in Bills'); else if (!ts.includes(t)) er.push('this agreement is closed'); else if (o.sap && o.vendor && t.agr.vendor && o.vendor !== t.agr.vendor) er.push(`vendor code ${o.vendor} is different from the agreement (${t.agr.vendor})`); }
    const no = T9('no').replace(/\.0+$/, ''), date = D9('date', 'Bill date'), base = N9('value', 'Work value'), g = T9('gst') ? N9('gst', 'GST') : t?.agr.gst ?? 18; if (!no) er.push('bill number is missing'); if (!T9('date')) er.push('bill date is missing'); if (!(base > 0)) er.push('work value is missing'); if (g > 50) er.push('GST % is not correct');
    let st = T9('status').toLowerCase(); st = /^paid|payment done/.test(st) || (!st && T9('pdate')) ? 'Paid' : /^pass/.test(st) ? 'Passed' : !st || /^submit|^pend/.test(st) ? 'Submitted' : ''; if (!st) er.push('status must be Submitted, Passed or Paid'); const pay = { ref: T9('utr').slice(0, 80), date: D9('pdate', 'Payment date') }; if (!div9 && st === 'Paid' && !pay.date && !er.some(e => /Payment date/.test(e))) er.push('payment date is missing'); if (div9) st = 'Submitted';
    const inc = !!t?.agr.incl, gst = o.sap ? Math.round((o.gross - base) * 100) / 100 : Math.round(base * g / 100), total = Math.round((base + gst) * 100) / 100, rate = o.sap ? (base ? Math.round(gst / base * 1000) / 10 : 0) : g; if (o.sap && gst < 0) er.push('the invoice total is less than the base amount'); const ded = { tds: N9('tds', 'Income tax TDS'), gtds: N9('gtds', 'GST TDS'), cess: N9('cess', 'Labour cess'), sd: N9('sd', 'Security deposit'), ld: N9('ld', 'Late work deduction'), other: N9('other', 'Other recovery') }, deds = Math.round(Object.values(ded).reduce((s, v) => s + v, 0) * 100) / 100, net = Math.round((total - deds) * 100) / 100, value = inc ? total : base; if (net < 0) er.push('deductions are more than the bill'); if (o.sap && o.paid && !er.length && Math.abs(net - o.paid) > 1) er.push(`payment ${inr(o.paid)} does not match the net amount ${inr(net)}`);
    const x = { line: o.line, t, no, er, st: 'bad', to: st, value, net, firm: L.clean(o.firm), miss: miss ? { di: o.di, po: o.po, vendor: o.vendor, firm: o.firm } : null }; if (er.length) return x; const k = t.id + '|' + bill9(no); if (seen.has(k)) { er.push('this bill number is twice in the file'); return x; } seen.add(k);
    const old = S.bills.find(b => b.tid === t.id && bill9(b.no) === bill9(no));
    x.b = { id: old?.id || uid('v') + o.line, tid: t.id, no: old?.no || no, date, type: /final/i.test(T9('type')) ? 'Final bill' : 'Running bill', value, ref: T9('ref').slice(0, 80) || 'Old record', workFrom: D9('from', 'Period from'), workTo: D9('to', 'Period to'), je: T9('je').slice(0, 80) || t.agr.je || '', ws: T9('ws').slice(0, 40) || wsGroup(t), gstRate: rate, rates: { tds: 0, gtds: 0, cess: 0, sd: 0 }, base, gst, total, ded, deds, net, status: st, ...(st === 'Paid' ? { pay } : {}) }; if (er.length) return x;
    if (old) { x.net = old.net; if (!div9 && ['Submitted', 'Passed'].includes(old.status) && rank[st] > rank[old.status]) { if (Math.abs(old.value - value) > 1) er.push(`already entered with work value ${inr(old.value)}`); else x.st = 'pay'; } else x.st = 'same'; return x; }
    const dv = div9 ? S.me.div : t.divs[0], left9 = (t.agr.alloc[dv] || 0) - L.used(S.bills, t.id, dv) - (run[t.id] || 0); if (value > left9 + 1) { er.push(`more than the balance of ${inr(Math.max(0, left9))}`); return x; } run[t.id] = (run[t.id] || 0) + value; if (t.agr.di && Object.keys(t.agr.alloc).length === 1) { const all9 = L.used(S.bills, t.id) + run[t.id]; if (all9 > t.agr.di + 1) x.nt = `total billing becomes ${inr(all9)}, more than the ${colName('di')} of ${inr(t.agr.di)}`; } x.st = 'new'; return x;
  });
}
let onHome = 0; const dueNote = d => d?.on && d.due >= today() ? `<div class="box stack-y" style="border-color:var(--red)"><h2 class="bad">Google Drive is ${full(d).toFixed(0)}% full</h2><p>Completed agreement copies of <b>${d.fy}-${String(d.fy + 1).slice(2)}</b> will move to the Drive trash on <b>${dt(d.due)}</b>. Google keeps them there for 30 days, then deletes them. Download this year’s folders from Google Drive before that. Running agreements and those with unpaid bills stay.</p><div class="row">${btn('drvhold', 'Do not delete agreements', 'd')}</div></div>` : '';
const driveBox = () => { const d = drv(), p = full(d); return !d?.on ? `<section class="box stack-y"><div class="row sp"><h2>Google Drive</h2>${btn('drive', 'Connect Google Drive', 'p')}</div><p class="soft">Save agreements and bidder papers in the office Google Drive. A free account gives 15 GB.</p></section>` : `${dueNote(d)}<section class="box stack-y"><div class="row sp"><h2>Google Drive</h2><div class="row">${btn('drvcheck', 'Check now')}${btn('drvset', 'Settings')}</div></div>
    <p><b>${mb(d.used || 0)}</b> used of ${d.lim > 0 ? mb(d.lim) : 'an unlimited plan'}${d.lim > 0 ? ` (${p < 1 ? 'less than 1' : p.toFixed(0)}%)` : ''}. Tender Babu has ${pl(d.n, 'paper')} there, ${mb(d.size || 1)}.</p><div class="bar" style="height:18px"><i style="width:${Math.min(100, p)}%;${p >= 80 ? 'background:var(--red)' : ''}"></i></div>
    <p class="soft">Bidder papers ${d.mode === 'trash' ? 'move to the Drive trash' : 'move to the Archive folder'} ${pl(d.months, 'month')} after the award. ${d.arch ? `${pl(d.arch, 'paper')} in the archive. ` : ''}${d.trash ? `${pl(d.trash, 'paper')} removed so far. ` : ''}${d.hold ? 'Agreements are never deleted.' : 'If Drive is 90% full, archived bidder papers go first, then the oldest year of completed agreements after 30 days’ notice.'}</p>
    ${d.sup ? `<div class="row sp"><p>${pl(d.sup, 'paper')} still in Supabase.</p>${btn('drvfind', 'Move to Google Drive', 's')}</div>` : ''}</section>`; };

// Workshops and firms of a division, for giving rights.
const divAgr = d => S.tenders.filter(t => t.agr && !t.cancel && t.divs.includes(d));
// Posts a division can give an ID to. Office posts normally see the whole division; the first two see their workshops.
const POSTS = ['Junior Engineer', 'Assistant Engineer', 'Executive Engineer', 'Divisional Accountant', 'Accounts Clerk', 'Office Assistant', 'Computer Operator', 'Store Keeper', 'Technician'];
const wsNames = sc => sc.ws.includes('*') ? 'Whole division' : sc.ws.join(', ');
const wsUsers = () => { const us = S.users.filter(u => u.div === S.me.div && u.scope?.ws?.length); return `<div class="row sp"><h1>Division user IDs</h1><div class="row">${btn('wuser', 'Create user ID', 'p')}</div></div><p class="soft">For AE, JE, accountant, office staff and others. Each ID sees the whole division, or only the workshops and firms you choose. Bills entered by them come to you first, and you send them to accounts.</p>
  ${us.length ? `<table class="stack"><thead><tr><th>Name</th><th>User ID</th><th>Can see</th><th>Firms</th><th>Rights</th><th>Status</th><th></th></tr></thead><tbody>${us.map(u => { const nm = new Map(divAgr(u.div).map(t => [L.firm(win(t)), win(t)])); return `<tr><td><b>${esc(u.name)}</b><br><span class="soft sm">${esc(u.desig)}</span></td><td>${esc(u.login)}</td><td>${esc(wsNames(u.scope))}${u.scope.all && !u.scope.ws.includes('*') ? '<br><span class="soft sm">and All workshops</span>' : ''}</td><td>${u.scope.firms?.length ? esc(u.scope.firms.map(f => nm.get(f) || f).join(', ')) : 'All firms'}</td><td>${u.scope.bill ? 'See and enter bills' : 'Only see'}</td><td><span class="tag ${u.active ? 'ok' : 'bad'}">${u.active ? 'Active' : 'Stopped'}</span></td><td>${btn('wuser', 'Edit', 's', `data-id="${esc(u.id)}"`)}</td></tr>`; }).join('')}</tbody></table>` : empty('No user ID yet', 'Create one for each person of your division.')}`; };
// Keeps each agreement's workshop and firm in the database, so that the server can limit AE/JE users.
async function syncWs() {
  if (SV && S.me?.role === 'division' && can() && !syncWs.on) for (const u of S.users.filter(x => x.div === S.me.div && x.scope?.ws?.includes('*'))) { const k = knownIn(u.div).filter(w => !u.scope.ws.includes(w)); if (k.length) try { await put('users', u.id, x => { x.scope = { ...x.scope, ws: [...x.scope.ws, ...k] }; }); } catch { } }
  if (!SV || !can() || syncWs.off || syncWs.on) return; const o = {}; for (const t of S.tenders) if (t.agr && !t.cancel) { const g = wsGroup(t), w = g === ALLW ? ['*'] : [...shopRaw(t)].sort(), f = L.firm(win(t)); if (JSON.stringify(t.agr.wsa) !== JSON.stringify(w) || t.agr.fk !== f) o[t.id] = { w, f }; }
  if (!Object.keys(o).length) return; syncWs.on = 1; try { await SV.wsSync(o); for (const k in o) { const a = S.tenders.find(t => t.id === k)?.agr; if (a) { a.wsa = o[k].w; a.fk = o[k].f; } } } catch (e) { syncWs.off = 1; syncWs.err = e.user ? e.message : 'The server could not be reached.'; } finally { syncWs.on = 0; }
}

const PAGES = {
  home() {
    if (SV && S.me.role === 'admin' && dueNote(drv()) && !onHome) { onHome = 1; try { return dueNote(drv()) + PAGES.home(); } finally { onHome = 0; } }
    const w = waiting(), d = dates(), ts = mineT(), now = today();
    const h = `<div class="row sp"><h1>${w.length ? `${pl(w.length, 'file')} waiting for you` : 'Nothing is waiting for you'}</h1>${is('tender') ? btn('tender', 'Add tender', 'p') : canBill() ? btn('pickbill', 'Enter bill', 'p') : ''}</div>`;
    if (!ts.length) return h + empty('No tenders yet', is('tender') ? 'Upload the tenders you have already awarded, or add a new tender after you float it on GeM or the e-Tender portal.' : 'Tenders will appear here once the tender cell adds them' + (is('division') ? ' for your division.' : '.'), S.tenders.length || SV ? (can() ? btn('imp', 'Upload previous list', 'p') : '') + (is('admin') ? '<a class="btn" href="#users">Add divisions and user IDs</a>' : '') : btn('sample', 'Load sample tenders'));
    const pipe = `<div class="skpi" aria-label="Tenders by stage">${L.STAGES.map(([k, l], i) => { const x = ts.filter(t => L.stage(t) === k); return `<a class="k${i}" href="#tenders" data-stage="${k}"><b>${l}</b><strong>${x.length}</strong><span>${x.length ? big(x.reduce((s, t) => s + (t.agr?.amount || t.award?.amount || t.estimate), 0)) : 'None'}</span></a>`; }).join('')}</div>`;
    const next = `<div class="two"><section class="stack-y"><h2>Do next</h2>${w.length ? `<div class="list">${w.map(x => tItem(x.t, x.tab, '', `${esc(x.what)}. ${esc(x.t.no)}`)).join('')}</div>` : '<p class="soft">Nothing is waiting for you. Use Tenders to look up any file.</p>'}</section>
    <section class="stack-y"><h2>Dates to watch</h2>${d.length ? `<div class="list">${d.slice(0, 8).map(x => { const n = L.days(now, x.d); return tItem(x.t, x.tab, `<b class="${n < 0 ? 'bad' : n < 15 ? 'wn' : ''}">${n < 0 ? pl(-n, 'day') + ' over' : n ? 'in ' + pl(n, 'day') : 'today'}</b>`, `${x.what} ${dt(x.d)}`); }).join('')}</div>` : '<p class="soft">Nothing falls due in the next 60 days.</p>'}</section></div>`;
    const dash = dashboard(), st = `<section class="stack-y dsec"><h2>Tenders by stage</h2>${pipe}</section>`; return S.me.role === 'admin' || is('division') ? h + dash + next + st : h + next + dash + st;
  },

  tenders() {
    const x = tList();
    const tabs = `<div class="row sp"><h1>Tenders</h1><div class="row">${can() ? btn('imp', 'Upload previous list', S.tt === 'run' || !is('tender') ? 'p' : '') + btn('old', 'Add previous tender', '', 'data-m="award"') : ''}${is('tender') ? btn('tender', 'Add new tender', S.tt === 'run' ? '' : 'p') : ''}${S.tt === 'run' ? (is('tender') ? btn('cols', 'Column names') : '') + (dl ? btn('xl', 'Download Excel', '', 'data-k="agr"') : '') : ''}</div></div>
    <div class="tabs" role="tablist"><button type="button" role="tab" aria-selected="${S.tt === 'all'}" data-act="ttab" data-k="all">All tenders</button><button type="button" role="tab" aria-selected="${S.tt === 'run'}" data-act="ttab" data-k="run">Awarded tenders</button></div>`;
    if (S.tt === 'run') return tabs + runs(1);
    if (!mineT().length) return tabs + empty('No tenders yet', can() ? 'Upload your list of tenders already awarded (PDF or Excel), or add one at a time.' : 'Tenders will appear here once the tender cell adds them.');
    return `${tabs}
    ${bar(mineT(), t => t.published, { f: ['fs', 'fy', 'ff', 'fd', 'ft'], st: ['Stage', 'All stages', [...L.STAGES, ['cancel', 'Cancelled']]] }, 'Number, work, firm')}
    ${x.length ? `<table class="stack"><thead><tr><th>Tender</th><th>Portal</th><th>Division</th><th>Stage</th><th class="r">Estimate or contract</th></tr></thead><tbody>${x.map(t => `<tr><td><a href="${link(t, tabFor(t))}"><b>${esc(t.title)}</b></a><br><span class="soft sm">${esc(t.no)}</span>${t.agr ? '<br>' + wsLine(t) : ''}</td><td>${esc(t.portal)}</td><td>${t.divs.map(d => esc(divName(d))).join('<br>')}</td><td><span class="tag">${stName(t)}</span></td><td class="r num">${big(t.estimate || t.agr?.amount)}</td></tr>`).join('')}</tbody></table>` : '<p class="soft">No tender matches. Clear the search or choose another stage.</p>'}`;
  },

  bills() {
    const adm = S.me.role === 'admin', run = !adm && (S.bt || (is('accounts') ? 'reg' : 'run')) === 'run', add = can();
    return `<div class="row sp"><h1>Bills</h1><div class="row">${run ? (add ? btn('imp', 'Upload previous list', 'p') + btn('old', 'Add previous tender') : '') : canBill() ? btn('pickbill', 'Enter bill', 'p') : ''}${dl ? btn('xl', 'Download Excel', '', `data-k="${run ? 'agr' : 'bill'}"`) : ''}</div></div>
    ${adm ? '' : `<div class="tabs" role="tablist"><button type="button" role="tab" aria-selected="${run}" data-act="btab" data-k="run">Running tenders</button><button type="button" role="tab" aria-selected="${!run}" data-act="btab" data-k="reg">Bill register</button></div>`}${run ? runs() : reg()}`;
  },

  upload() {
    if (!can() && !is('accounts')) return empty('Nothing to upload', 'Your user ID does not upload records.');
    const card = (t, p, b) => `<section class="dsec stack-y upc"><h2>${t}</h2><p>${p}</p><div class="row">${b}</div></section>`, n = oldRun().length, bt = [...S.bills.filter(b => b.batch).reduce((m, b) => { (m.get(b.batch) || m.set(b.batch, []).get(b.batch)).push(b); return m; }, new Map())].map(([k, z]) => ({ k, z, l: z[0].log?.[0] || {} })).sort((a, b) => (b.l.at || '').localeCompare(a.l.at || '')).slice(0, 10), noCopy = agrs().filter(t => canCopy(t) && !(t.agr.files || []).some(f => f.id)).length;
    return `<div class="row sp"><h1>Upload</h1></div><div class="upg">${canBulk() ? card('Old bills and payments', `Upload the SAP payment export (EXPORT_….xlsx) just as it is. Bills are matched by DI and PO number. ${S.me.role === 'division' ? 'Bills go to accounts for checking.' : 'Bills and payment status show everywhere at once.'}${n ? ' No SAP file? Use the app’s own format.' : ' First upload the previous tenders.'}`, btn('upbills', 'Upload SAP or filled Excel', 'p') + (dl ? btn('upfmt', 'Download app format') : '')) : ''}
    ${can() ? card('Previous tenders', 'Your list of tenders already awarded, as PDF or Excel. Or add one at a time.', btn('imp', 'Upload list', 'p') + btn('old', 'Add one tender', '', 'data-m="award"')) + card('Agreement copies', `Many signed agreements together. The app finds the agreement from the file name, such as 22.pdf.${noCopy ? ` ${pl(noCopy, 'agreement')} ${noCopy > 1 ? 'have' : 'has'} no copy yet.` : ''}`, btn('upcopy', 'Choose files', 'p')) : ''}
    ${is('tender') ? card('New tender papers', 'Add a new tender from its document. Bidder papers are uploaded inside that tender, under Technical.', btn('tender', 'Add new tender', 'p')) : ''}</div>
    ${bt.length ? `<section class="dsec stack-y"><h2>Recent bill uploads</h2><div class="list">${bt.map(({ k, z, l }) => `<div class="item"><span><b>${pl(z.length, 'bill')}, work value ${big(z.reduce((s, b) => s + b.value, 0))}</b><br><span class="soft sm">${l.at ? when(l.at) : ''} ${esc(l.by || '')}. ${pl(z.filter(b => b.status === 'Paid').length, 'bill')} paid</span></span>${S.me.role === 'admin' ? btn('upundo', 'Take back', 's d', `data-k="${esc(k)}"`) : ''}</div>`).join('')}</div></section>` : ''}`;
  },

  reports() {
    if (!rTabs().some(([k]) => k === S.rp)) S.rp = 'agr';
    const k = S.rp, b = RB(k), R = report(k), F = { ...RF[b], st: b === 'bill' ? ['Status', 'All bills', Object.keys(STC).map(x => [x, x])] : ['Stage', 'All stages', [...L.STAGES, ['cancel', 'Cancelled']]] };
    const list = b === 'bill' ? mineB() : b === 'ten' ? mineT() : agrs(), top = R.chart ? [...R.rows].sort((x, y) => y[2] - x[2]).slice(0, 10) : [], mx = Math.max(...top.map(r => r[2]), 1);
    return `<div class="row sp"><h1>Reports</h1><div class="row">${repBtns(k)}</div></div>
    <div class="tabs rt" role="tablist" aria-label="Reports">${rTabs().map(([x, l]) => `<button type="button" role="tab" aria-selected="${x === k}" data-act="rtab" data-k="${x}">${l}</button>`).join('')}</div>
    ${bar(list, b === 'bill' ? x => x.date : b === 'ten' ? t => t.published : t => t.agr.date, F, 'Tender, firm, JE, PO or DI')}
    <section class="stack-y"><div class="row sp"><h2>${repName(k)}</h2><span class="soft">${pl(R.rows.length, 'record')}. Year and month are by ${{ bill: 'bill', ten: 'published', agr: 'agreement' }[b]} date.</span></div>
    ${top.length ? `<div>${top.map(r => `<div class="cb"><span>${esc(r[0])}</span><span class="bar"><i style="width:${r[2] / mx * 100}%;background:#d9c7ab"></i><i class="ov" style="width:${r[3] / mx * 100}%"></i></span><b class="num">${lak(r[3])} of ${lak(r[2])}</b></div>`).join('')}<p class="lg"><span><i style="background:#c2410c"></i>Billed</span><span><i style="background:#d9c7ab"></i>Agreement value</span></p></div>` : ''}
    ${R.rows.length ? `<div class="scroll rep gridwrap">${tableHTML(R)}</div>` : '<p class="soft">Nothing matches these filters. Clear them to see all.</p>'}</section>`;
  },

  users() {
    if (S.me.role === 'division' && can()) return wsUsers();
    if (S.me.role !== 'admin') return empty('Administrator only', 'Switch to the administrator to create user IDs.');
    return `<div class="row sp"><h1>Users and divisions</h1><div class="row">${btn('user', 'Create user ID', 'p')}${btn('div', 'Add division')}</div></div>
    <table class="stack"><thead><tr><th>Name</th><th>User ID</th><th>Works as</th><th>Division</th><th>Status</th><th></th></tr></thead><tbody>${S.users.map(u => `<tr><td><b>${esc(u.name)}</b><br><span class="soft sm">${esc(u.desig)}</span></td><td>${esc(u.login)}</td><td>${u.scope?.ws?.length ? 'Division staff' : L.ROLES[u.role]}</td><td>${u.div ? esc(divName(u.div)) : 'All'}${u.scope?.ws?.length ? `<br><span class="soft sm">${esc(wsNames(u.scope))}</span>` : ''}</td><td><span class="tag ${u.active ? 'ok' : 'bad'}">${u.active ? 'Active' : 'Stopped'}</span></td><td>${btn(u.scope?.ws?.length ? 'wuser' : 'user', 'Edit', 's', `data-id="${esc(u.id)}"`)}</td></tr>`).join('')}</tbody></table>
    ${SV ? driveBox() : ''}
    ${SV ? `<section class="box stack-y"><div class="row sp"><h2>${drv()?.on ? 'Papers still in Supabase' : 'Space used by papers'}</h2>${btn('space', S.use ? 'Check again' : 'Check space')}</div>${S.use ? `<p><b>${mb(S.use.size)}</b> used by ${pl(S.use.n, 'file')}. The free Supabase plan gives 1 GB.</p><div class="bar" style="height:18px"><i style="width:${Math.min(100, S.use.size / 10737418.24)}%;${S.use.size > 858993459 ? 'background:var(--red)' : ''}"></i></div><p class="soft">${S.use.size < 1073741824 ? `About ${mb(1073741824 - S.use.size)} left.${S.use.n ? ` That is room for about ${Math.floor((1073741824 - S.use.size) / (S.use.size / S.use.n)).toLocaleString('en-IN')} more files of the same average size.` : ''}` : 'The free limit is crossed. Upgrade the plan or remove old papers in Supabase.'}</p>` : '<p class="soft">Agreements, bills and tender papers are kept in your own Supabase project, under Storage, in the private bucket tender-papers.</p>'}</section>` : ''}
    <section class="box stack-y"><h2>${SV ? 'Clear the register' : 'Start your own trial'}</h2><p>${S.tenders.some(isSample) ? 'Remove only the made-up tenders, or clear the whole register for everyone.' : 'This deletes every tender and bill for everyone.'} Users and divisions stay.</p><div class="row">${S.tenders.some(isSample) ? btn('clearsample', 'Remove sample tenders only') : ''}${btn('clear', 'Remove all tenders and bills', 'd')}</div></section>`;
  },

  file(r) {
    const t = S.tenders.find(x => x.id === r.id);
    if (!t || (is('division') && !t.divs.includes(S.me.div))) return empty('File not available', 'This tender is not on your register.', '<a class="btn" href="#tenders">Back to tenders</a>');
    const s = L.stage(t), order = ['tender', 'cond', 'tech', 'fin', 'award', 'agr', 'run'], at = s === 'closed' ? 9 : s === 'cancel' ? -1 : order.indexOf(s);
    const sub = { tender: dt(t.published), cond: pl((t.conds || []).length, 'condition'), tech: at > 2 ? `${L.qualified(t).length} of ${L.bidders(t).length} qualified` : pl(L.bidders(t).length, 'bidder'), fin: at > 3 ? 'Approved' : 'Prices', award: t.award ? dt(t.award.date) : 'Letter', agr: t.agr ? dt(t.agr.date) : t.portal === 'GeM' ? 'GeM contract' : 'Agreement', run: pl(S.bills.filter(b => b.tid === t.id && (!is('division') || b.div === S.me.div)).length, 'bill') };
    if (t.old) for (const k of ['cond', 'tech', 'fin', 'award']) sub[k] = 'Earlier';
    const hide = is('division') ? ['cond', 'tech', 'fin', 'award'] : [];
    const tab = [...order, 'papers', 'log'].includes(r.tab) ? r.tab : 'tender', nm = { tender: 'Tender', cond: 'Conditions', tech: 'Technical', fin: 'Financial', award: 'Award', agr: 'Agreement', run: 'Bills' };
    return `<div class="row sp"><div><h1 style="font-size:clamp(24px,2.8vw,32px)">${esc(t.title)}</h1><p class="soft">${esc(t.portal)}, ${esc(t.no)}</p></div>${stamp(t)}</div>
    <div class="rib" role="tablist">${order.map((k, i) => `<a role="tab" href="${link(t, k)}" aria-selected="${tab === k}" class="${i < at ? 'done' : i === at ? 'now' : ''}"><u></u><b>${nm[k]}</b><span>${hide.includes(k) ? 'Not shown' : sub[k]}</span></a>`).join('')}</div>
    ${hide.includes(tab) ? empty('Evaluation is kept with the tender cell', 'Your division sees the tender, the agreement and its bills. Bidder evaluation is open to the tender cell and committee.') : t.old && ['cond', 'tech', 'fin', 'award', 'papers'].includes(tab) ? empty('Completed before this app', 'This is a previous tender. Its evaluation and award papers are on the old file.') : TABS[tab](t, s)}
    ${is('division') ? '' : `<div class="row sm"><a href="${link(t, 'papers')}">Evaluation papers and award letter</a><a href="${link(t, 'log')}">File history</a>${is('tender') && !t.agr && s !== 'cancel' ? btn('cancel', 'Cancel tender', 'd s', `data-id="${esc(t.id)}"`) : ''}</div>`}`;
  }
};
const FL = ['fs', 'fd', 'fy', 'fm', 'ff', 'fw', 'ft', 'fp', 'fb'];
const left = t => share(t) - doneOf(t) > .5;
const clearF = () => { S.q = ''; for (const k of FL) S[k] = ''; };
const firmsOf = t => is('division') || L.stage(t) === 'run' || L.stage(t) === 'closed' ? [win(t)].filter(Boolean) : L.bidders(t).map(b => b.name);
// Workshop of an agreement: what the office has set, or else what the work title says. No workshop named, or every workshop of the division named, means All workshops.
const ALLW = 'All workshops'; let known = null;
const shopSet = t => t.agr?.ws?.length ? t.agr.ws : null, shopRaw = t => (shopSet(t) || L.shops(t.title)).filter(w => w !== '*');
const knownIn = d => { if (!known) { known = {}; for (const x of S.tenders) if (x.agr && !x.cancel) for (const k of x.divs) for (const w of shopRaw(x)) (known[k] ||= new Set()).add(w); } return [...(known[d] || [])].sort(); };
const wsGroup = t => { if (subU() && t.agr?.wsa && !shopSet(t)) return t.agr.wsa.includes('*') ? ALLW : [...t.agr.wsa].sort().join(' + '); const r = shopRaw(t), d = t.divs.flatMap(knownIn); return shopSet(t)?.includes('*') || !r.length || (r.length > 1 && d.every(k => r.includes(k))) ? ALLW : [...r].sort().join(' + '); };
const wsAsk = t => !shopSet(t) && !shopRaw(t).length;
const wtOf = t => t.agr?.wt || L.wtype(t.title), wtName = k => k === 'car' ? 'Carriage (all)' : L.WT.find(x => x[0] === k)?.[1] || 'Other', CAR = ['ct', 'cm', 'co'];
const wtIs = t => !S.ft || (S.ft === 'car' ? CAR.includes(wtOf(t)) : wtOf(t) === S.ft);
const canWs = t => t.agr && L.stage(t) === 'run' && can();
const wsLine = t => `<span class="wsl"><span class="soft sm">${wtName(wtOf(t))}. Workshop: ${esc(wsGroup(t))}</span>${canWs(t) ? `<button type="button" class="lnk sm" data-act="setws" data-id="${esc(t.id)}">Change</button>` : ''}</span>`;
const shopsOf = t => { const g = t.agr ? wsGroup(t) : ''; return [...new Set([...(g === ALLW ? [ALLW] : shopRaw(t)), ...S.bills.filter(b => b.tid === t.id && b.ws).map(b => b.ws)])]; };
const pcOf = t => share(t) ? doneOf(t) / share(t) * 100 : 0;
const hit = (t, d) => wtIs(t) && (!S.fm || d.slice(0, 7) === S.fm) && (!S.fb || (t.agr && left(t) === (S.fb === 'y'))) && (!S.fd || is('division') || t.divs.includes(S.fd)) && (!S.fy || L.fy(d) === S.fy) && (!S.ff || firmsOf(t).some(n => L.firm(n) === S.ff)) && (!S.fp || (t.agr && L.band(pcOf(t)) === S.fp));
const running = () => mineT().filter(t => L.stage(t) === 'run');
const aFilter = list => { const q = S.q.toLowerCase(); return list.filter(t => hit(t, t.agr.date) && (!S.fw || wsGroup(t) === S.fw) && (!q || [t.no, t.title, t.agr.no, win(t), t.agr.vendor, t.agr.sap1, t.agr.sap2, t.agr.je].join(' ').toLowerCase().includes(q))).sort((a, b) => a.agr.date.localeCompare(b.agr.date) || (parseInt(a.agr.no) || 0) - (parseInt(b.agr.no) || 0) || a.id.localeCompare(b.id)); };
const tList = () => { const q = S.q.toLowerCase(); return mineT().filter(t => (!S.fs || L.stage(t) === S.fs) && hit(t, t.published) && (!q || [t.title, t.no, t.agr?.no, t.agr?.je, t.agr?.vendor, t.agr?.sap1, t.agr?.sap2, t.portal, ...firmsOf(t)].join(' ').toLowerCase().includes(q))); };
const regList = () => { const q = S.q.toLowerCase(); return mineB().filter(b => { const t = S.tenders.find(x => x.id === b.tid); return t && (!S.fd || is('division') || b.div === S.fd) && (!S.fy || L.fy(b.date) === S.fy) && (!S.fm || b.date.slice(0, 7) === S.fm) && (!S.fb || left(t) === (S.fb === 'y')) && (!S.ff || L.firm(win(t)) === S.ff) && (!S.fw || b.ws === S.fw) && wtIs(t) && (!S.fp || L.band(pcOf(t)) === S.fp) && (!S.fs || b.status === S.fs) && (!q || [b.no, b.je, b.ws, b.ref, t.title, t.no, t.agr?.no, win(t), t.agr?.sap1, t.agr?.sap2].join(' ').toLowerCase().includes(q)); }); };
/* ---------- agreement card ---------- */
const lak = n => Math.abs(n) >= 1e5 ? big(n) : inr(n);
const mb = n => n >= 1073741824 ? (n / 1073741824).toFixed(2) + ' GB' : n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const canCopy = t => L.stage(t) === 'run' && (is('tender') || (is('division') && t.old && can()));
// Agreement copy in the lists: a PDF sign that opens the paper, with a download button. Without a copy, an upload button.
const copyCell = t => { const f = (t.agr.files || []).filter(x => x.id), d = x => `data-id="${esc(x.id)}" data-n="${esc(x.name)}"`; return f.length ? f.map(x => `<span class="pdf"><button type="button" class="pdfi" data-act="openfile" ${d(x)} title="Open ${esc(x.name)}" aria-label="Open ${esc(x.name)}"><svg viewBox="0 0 40 48" width="34" height="41" aria-hidden="true"><path d="M5 1h21l11 11v32a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V4a3 3 0 0 1 3-3z" fill="#fff" stroke="#b42318" stroke-width="2"/><path d="M26 1v11h11" fill="none" stroke="#b42318" stroke-width="2"/><rect x="0" y="22" width="40" height="16" rx="2" fill="#b42318"/><text x="20" y="34" text-anchor="middle" font-size="12" font-weight="800" fill="#fff" font-family="Arial,sans-serif">${/\.(png|jpe?g|webp)$/i.test(x.name) ? 'IMG' : /\.pdf$/i.test(x.name) ? 'PDF' : 'FILE'}</text></svg></button>${btn('dlfile', 'Download', 's', d(x))}</span>`).join('') : canCopy(t) && assets ? btn('addcopy', 'Upload', 's p', `data-id="${esc(t.id)}" data-l="1"`) : '<span class="soft">Not uploaded</span>'; };
const copies = t => { const f = (t.agr.files || []).filter(x => x.id); return `<section class="cpy"><div class="row sp"><h3>Agreement copy</h3>${canCopy(t) && assets ? btn('addcopy', f.length ? 'Add another copy' : 'Upload copy', 's', `data-id="${esc(t.id)}"`) : ''}</div>${f.length ? f.map(x => `<div class="item"><span>${esc(x.name)}${x.size ? ` <span class="soft sm">${mb(x.size)}</span>` : ''}</span><span class="row">${SV ? btn('openfile', 'View', 's', `data-id="${esc(x.id)}" data-n="${esc(x.name)}"`) : ''}${btn('dlfile', 'Download', 's p', `data-id="${esc(x.id)}" data-n="${esc(x.name)}"`)}</span></div>`).join('') : '<p class="soft">No copy is uploaded for this agreement yet.</p>'}</section>`; };
function cardHTML(t, print) {
  const a = t.agr, v = share(t), bs = mineB().filter(b => b.tid === t.id).sort((x, y) => x.date.localeCompare(y.date)), ok = bs.filter(b => b.status !== 'Returned'), u = ok.reduce((s, b) => s + b.value, 0), paid = ok.filter(b => b.status === 'Paid').reduce((s, b) => s + b.value, 0), pend = u - paid, p = v ? Math.min(100, u / v * 100) : 0, pp = v ? Math.min(100, paid / v * 100) : 0, C = 2 * Math.PI * 52;
  const ring = (pc, col) => pc > 0 ? `<circle cx="70" cy="70" r="52" fill="none" stroke="${col}" stroke-width="20" stroke-dasharray="${(C * pc / 100).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 70 70)"/>` : '';
  const max = Math.max(v, a.di || 0, u, 1), line = (l, n, col) => `<div class="cb"><span>${l}</span><span class="bar"><i style="width:${Math.min(100, n / max * 100)}%;background:${col}"></i></span><b class="num">${inr(n)}</b></div>`;
  const top = Math.max(...bs.map(b => b.value), 1), sc = { Submitted: '#d99a1c', Returned: '#c0392b', Passed: '#3b5bdb', Paid: '#15803d' };
  const F2 = [[colName('no'), t.no], ['Date', dt(a.date)], ['Division', t.divs.map(divName).join(', ')], ['Workshop', shopsOf(t).join(', ') || 'Not entered'], [colName('vendor'), a.vendor || 'Not given'], [colName('sap1'), a.sap1 || 'Not given'], [colName('sap2'), a.sap2 || 'Not given'], ['JE', a.je || [...new Set(bs.map(b => b.je).filter(Boolean))].join(', ') || 'Not entered']];
  if (!t.old && L.endDate(a)) F2.push(['Complete by', dt(L.endDate(a))]);
  return `<p class="ct"><b>${esc(win(t))}</b><br>${esc(t.title)}</p>
  <div class="cg"><div class="dn"><svg viewBox="0 0 140 140" role="img" aria-label="${p.toFixed(0)} percent of the agreement value is billed"><circle cx="70" cy="70" r="52" fill="none" stroke="#e6d9c5" stroke-width="20"/>${ring(p, '#d96a10')}${ring(pp, '#15803d')}<text x="70" y="70" text-anchor="middle" font-size="27" font-weight="800" fill="#2a2118">${p > 0 && p < 1 ? p.toFixed(1) : p.toFixed(0)}%</text><text x="70" y="88" text-anchor="middle" font-size="12.500" font-weight="700" fill="#6b5a48">completed</text></svg></div>
  <div class="cbs">${line('Agreement', v, '#8b7a63')}${a.di ? line('DI amount', a.di, '#3b5bdb') : ''}${line('Billed', u, '#d96a10')}${line('Paid', paid, '#15803d')}${line('Balance', Math.max(0, v - u), '#bfae95')}</div></div>
  <p class="lg"><span><i style="background:#15803d"></i>Paid ${lak(paid)}</span><span><i style="background:#d96a10"></i>Billed, not paid ${lak(pend)}</span><span><i style="background:#e6d9c5"></i>Remaining ${lak(Math.max(0, v - u))}</span></p>
  <dl class="box">${F2.map(([k, x]) => `<div><dt>${esc(k)}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl>
  ${print ? '' : copies(t)}<h3>Bill-wise progress</h3>${bs.length ? `<div>${bs.map(b => `<div class="cb cw"><span><b>${esc(b.no)}</b><br><span class="soft sm">${b.workFrom ? period(b.workFrom, b.workTo) : dt(b.date)}</span></span><span class="bar"><i style="width:${b.value / top * 100}%;background:${sc[b.status]}"></i></span><span class="r"><b class="num">${inr(b.value)}</b><br><span class="sm" style="color:${sc[b.status] === '#d99a1c' ? '#805000' : sc[b.status]};font-weight:700">${b.status}</span></span></div>`).join('')}</div>` : '<p class="soft">No bill is entered yet, so work progress is 0%.</p>'}`;
}

/* ---------- reports ---------- */
const agrs = () => mineT().filter(t => t.agr && !t.cancel);
const RT = [['agr', 'Agreements'], ['bill', 'Bills'], ['firm', 'Firm-wise'], ['div', 'Division-wise'], ['ws', 'Workshop-wise'], ['je', 'JE-wise'], ['fy', 'Year-wise'], ['wt', 'Work type'], ['ded', 'Deductions'], ['pend', 'Pending bills'], ['ten', 'Tender status'], ['bid', 'Bidder history']];
const rTabs = () => RT.filter(([k]) => !(is('division') && ['div', 'bid'].includes(k)));
// Every report is one set of columns and rows. Screen, Excel and print are all made from it, so they always match.
// Column types: t text, d date, m rupees, n count, p percent.
function report(k) {
  const T1 = b => TT(b.tid), sum = (a, f) => a.reduce((s, x) => s + f(x), 0), A = () => aFilter(agrs()), B = () => regList();
  const by = (list, key) => { const m = new Map(); for (const x of list) for (const g of [].concat(key(x))) { if (!m.has(g)) m.set(g, []); m.get(g).push(x); } return [...m].sort((a, b) => String(a[0]).localeCompare(String(b[0]))); };
  const G = ts => { const v = sum(ts, share), u = sum(ts, doneOf); return [ts.length, v, u, v - u, v ? u / v * 100 : 0]; }, GC = [['Agreements', 'n'], ['Agreement value', 'm'], ['Billed', 'm'], ['Balance', 'm'], ['Work completed', 'p', [3, 2]]];
  const H = bs => { const x = bs.filter(b => b.status !== 'Returned'); return [bs.length, sum(x, b => b.value), sum(x, b => b.net), sum(x.filter(b => b.status === 'Paid'), b => b.net), sum(x.filter(b => b.status !== 'Paid'), b => b.net)]; }, HC = [['Bills', 'n'], ['Work value', 'm'], ['Net payable', 'm'], ['Paid', 'm'], ['Payment pending', 'm']];
  const firmName = {}; for (const t of S.tenders) for (const b of L.bidders(t)) firmName[L.firm(b.name)] ||= b.name;
  switch (k) {
    case 'agr': return { cols: [['Tender no.', 't', 16], ['Agreement / GeM contract', 't', 26], ['Date', 'd'], ['Firm', 't', 24], ['Vendor code', 't', 13], [colName('sap1'), 't', 13], [colName('sap2'), 't', 13], ['Name of work', 't', 46], ['Division', 't', 16], ['Workshop', 't', 14], ['Work type', 't', 18], ['Agreement value', 'm'], ['DI amount', 'm'], ['Billed', 'm'], ['Balance', 'm'], ['Work completed', 'p', [13, 11]]], rows: A().map(t => [t.no, t.agr.no, t.agr.date, win(t), t.agr.vendor || '', t.agr.sap1 || '', t.agr.sap2 || '', t.title, t.divs.map(divName).join(', '), shopsOf(t).join(', '), wtName(wtOf(t)), share(t), t.agr.di || 0, doneOf(t), share(t) - doneOf(t), pcOf(t)]) };
    case 'bill': return { cols: [['Bill no.', 't', 12], ['Bill date', 'd'], ['Type', 't', 13], ['Firm', 't', 24], ['Agreement / GeM contract', 't', 26], [colName('sap1'), 't', 13], [colName('sap2'), 't', 13], ['Division', 't', 16], ['Workshop', 't', 13], ['JE', 't', 18], ['Period from', 'd'], ['Period to', 'd'], ['Work value', 'm'], ['GST', 'm'], ['Deductions', 'm'], ['Net payable', 'm'], ['Status', 't', 11], ['Payment reference', 't', 18]], rows: B().map(b => { const t = T1(b); return [b.no, b.date, b.type, win(t), t.agr?.no || '', t.agr?.sap1 || '', t.agr?.sap2 || '', divName(b.div), b.ws || '', b.je || '', b.workFrom || '', b.workTo || '', b.value, b.gst, b.deds, b.net, b.status, b.pay ? `${b.pay.ref}, ${dt(b.pay.date)}` : '']; }) };
    case 'firm': return { cols: [['Firm', 't', 34], ...GC], rows: by(A(), t => L.firm(win(t))).map(([f, x]) => [firmName[f] || f, ...G(x)]), chart: 1 };
    case 'div': return { cols: [['Division', 't', 28], ...GC], rows: S.divs.filter(d => !S.fd || d.id === S.fd).map(d => { const x = A().filter(t => d.id in t.agr.alloc), v = sum(x, t => t.agr.alloc[d.id]), u = sum(x, t => L.used(S.bills, t.id, d.id)); return [d.name, x.length, v, u, v - u, v ? u / v * 100 : 0]; }), chart: 1 };
    case 'fy': return { cols: [['Financial year', 't', 18], ...GC], rows: by(A(), t => L.fy(t.agr.date)).map(([y, x]) => [y, ...G(x)]), chart: 1 };
    case 'wt': { const rows = [], add = (d, l, x, sub) => { const q = dSum(x), r = [d, l, q.n, q.v, q.u, q.b, q.pc]; if (sub) r.sub = 1; rows.push(r); }, all = dashRows(A()).filter(r => !S.fd || r.d === S.fd);
      for (const [d, x] of dBy(all, 'd').sort((a, b) => divName(a[0]).localeCompare(divName(b[0])))) for (const [l, z, c] of typeRows(x)) if (z.length) add(divName(d), l, z, c === 'grp');
      return { cols: [['Division', 't', 22], ['Work type', 't', 26], ['Agreements', 'n'], ['Agreement value', 'm'], ['Billed', 'm'], ['Balance', 'm'], ['Work completed', 'p', [4, 3]]], rows, count: [2, dSum(all).n] }; }
    case 'ws': return { cols: [['Workshop', 't', 24], ...HC], rows: by(B(), b => b.ws || 'Not entered').map(([w, x]) => [w, ...H(x)]) };
    case 'je': return { cols: [['JE name', 't', 26], ...HC], rows: by(B(), b => b.je || 'Not entered').map(([w, x]) => [w, ...H(x)]) };
    case 'ded': return { cols: [['Bill no.', 't', 12], ['Bill date', 'd'], ['Firm', 't', 26], ['Division', 't', 16], ['Workshop', 't', 13], ['Value before GST', 'm'], ['Income tax TDS', 'm'], ['GST TDS', 'm'], ['Labour cess', 'm'], ['Security deposit', 'm'], ['Late work', 'm'], ['Other', 'm'], ['Total deductions', 'm'], ['Status', 't', 11]], rows: B().filter(b => b.status !== 'Returned').map(b => [b.no, b.date, win(T1(b)), divName(b.div), b.ws || '', b.base, b.ded.tds, b.ded.gtds, b.ded.cess, b.ded.sd, b.ded.ld, b.ded.other, b.deds, b.status]) };
    case 'pend': return { cols: [['Bill no.', 't', 12], ['Bill date', 'd'], ['Firm', 't', 26], ['Division', 't', 16], ['Workshop', 't', 13], ['JE', 't', 18], ['Net payable', 'm'], ['With', 't', 24], ['Days since bill date', 'x', 12]], rows: B().filter(b => b.status !== 'Paid').map(b => [b.no, b.date, win(T1(b)), divName(b.div), b.ws || '', b.je || '', b.net, { Prepared: 'Division, for checking', Submitted: 'Accounts, for checking', Returned: 'Division, for correction', Passed: 'Accounts, for payment' }[b.status], Math.max(0, L.days(b.date, today()))]).sort((a, b) => b[8] - a[8]) };
    case 'ten': return { cols: [['Tender no.', 't', 20], ['Portal', 't', 11], ['Name of work', 't', 50], ['Division', 't', 18], ['Published', 'd'], ['Stage', 't', 16], ['Contractor', 't', 26], ['Estimate', 'm'], ['Contract price', 'm']], rows: tList().map(t => [t.no, t.portal, t.title, t.divs.map(divName).join(', '), t.published, stName(t), t.agr || !is('division') ? win(t) : '', t.estimate || 0, t.agr?.amount || t.award?.amount || 0]) };
    case 'bid': { const m = {}; for (const t of tList()) for (const b of L.bidders(t)) { const f = m[L.firm(b.name)] ||= [firmName[L.firm(b.name)], 0, 0, 0, 0]; if (S.ff && L.firm(b.name) !== S.ff) continue; f[1]++; if (t.tech?.final && L.verdict(t, b).state === 'out') f[2]++; if (t.award?.bid === b.id) { f[3]++; f[4] += t.award.amount; } } return { cols: [['Firm', 't', 34], ['Bids', 'n'], ['Not qualified', 'n'], ['Awards', 'n'], ['Awarded value', 'm']], rows: Object.values(m).filter(f => f[1]).sort((a, b) => b[4] - a[4]) }; }
  }
}
const RB = k => ['bill', 'ws', 'je', 'ded', 'pend'].includes(k) ? 'bill' : ['ten', 'bid'].includes(k) ? 'ten' : 'agr';
const RF = { agr: { f: ['fy', 'fm', 'ff', 'fd', 'fw', 'ft', 'fp', 'fb'] }, bill: { f: ['fs', 'fy', 'fm', 'ff', 'fd', 'fw', 'ft', 'fp', 'fb'] }, ten: { f: ['fs', 'fy', 'fm', 'ff', 'fd', 'ft'] } };
const total = R => { const a = R.cols.map((c, i) => 'mn'.includes(c[1]) ? R.rows.reduce((s, r) => s + (r.sub ? 0 : r[i] || 0), 0) : null); if (R.count) a[R.count[0]] = R.count[1]; return a.map((x, i) => { const c = R.cols[i]; return c[1] === 'p' ? (a[c[2][1]] ? a[c[2][0]] / a[c[2][1]] * 100 : 0) : x; }); };   // a percent column names its two amount columns
const cellTx = (x, y) => y === 'm' ? inr(x) : y === 'p' ? x.toFixed(1) + '%' : y === 'd' ? (x ? dt(x) : '') : String(x ?? '');
const num9 = y => 'mnpx'.includes(y);
function tableHTML(R, print) {
  const t = total(R);
  return `<table class="${print ? '' : 'stack'}"><thead><tr><th class="r">S. no.</th>${R.cols.map(c => `<th class="${num9(c[1]) ? 'r' : ''}">${esc(c[0])}</th>`).join('')}</tr></thead><tbody>${R.rows.map((r, i) => `<tr${r.sub ? ' class="subt"' : ''}><td class="r">${i + 1}</td>${r.map((x, j) => { const y = R.cols[j][1]; return `<td class="${num9(y) ? 'r num' : y === 'd' ? 'num' : ''}">${y === 'p' && !print ? `<b>${cellTx(x, y)}</b><span class="bar"><i style="width:${Math.min(100, x)}%"></i></span>` : R.ids && j === 1 && !print ? `<button type="button" class="lnk" data-act="card" data-id="${esc(R.ids[i])}" data-l="1"><b>${esc(x)}</b></button>` : esc(cellTx(x, y))}</td>`; }).join('')}</tr>`).join('')}</tbody><tfoot><tr><td></td>${t.map((x, i) => `<td class="${num9(R.cols[i][1]) ? 'r num' : ''}">${i ? x == null ? '' : esc(cellTx(x, R.cols[i][1])) : 'Total'}</td>`).join('')}</tr></tfoot></table>`;
}
function filterText() {
  const o = []; if (S.q) o.push('Search: ' + S.q);
  document.querySelectorAll('.flt select').forEach(e => { if (e.value) o.push(`${e.labels[0].textContent}: ${e.selectedOptions[0].textContent}`); });
  if (is('division')) o.unshift('Division: ' + divName(S.me.div)); return o.join('; ') || 'All records';
}
const now9 = () => when(new Date().toISOString());
const repName = k => ({ agr: 'Agreement register', bill: 'Bill register', firm: 'Firm-wise report', div: 'Division-wise report', ws: 'Workshop-wise bills', je: 'JE-wise bills', fy: 'Year-wise report', wt: 'Work type-wise report', ded: 'Deductions report', pend: 'Pending bills', ten: 'Tender status report', bid: 'Bidder history' })[k];
const repBtns = k => (dl ? btn('xl', 'Download Excel', 'p', `data-k="${k}"`) : '') + (SV ? btn('prn', 'Print or PDF', '', `data-k="${k}"`) : '');
async function excel(k, R = report(k), name = repName(k), sub = filterText()) {
  const X = await lib('ExcelJS', 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js'), wb = new X.Workbook(), n = R.cols.length + 1;
  const ws = wb.addWorksheet(name.replace(/[\\/:*?"<>|[\]]+/g, '-').slice(0, 31).replace(/^'|'$/g, ''), { views: [{ state: 'frozen', ySplit: 4 }], pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '4:4', margins: { left: .3, right: .3, top: .4, bottom: .4, header: .2, footer: .2 } } });
  const INR = '[>=10000000]##\\,##\\,##\\,##0.00;[>=100000]##\\,##\\,##0.00;##,##0.00', E = { style: 'thin', color: { argb: 'FF8A8A8A' } }, bd = { top: E, left: E, bottom: E, right: E }, fill = c => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: c } });
  [[name, 16], [sub, 11], [`Tender Babu, prepared on ${now9()}`, 10]].forEach(([v, s], i) => { ws.mergeCells(i + 1, 1, i + 1, n); const c = ws.getCell(i + 1, 1); c.value = v; c.font = { bold: !i, size: s }; });
  ws.columns = [{ width: 7 }, ...R.cols.map(c => ({ width: { m: 17, n: 13, p: 12, d: 13 }[c[1]] || c[2] || 16 }))];
  const wrap = i => i && R.cols[i - 1][1] === 't';
  const put9 = (vals, row, st) => vals.forEach((v, i) => { const c = ws.getCell(row, i + 1), y = i ? R.cols[i - 1][1] : 'n'; if (y === 'd' && v && row > 4) { const [a, b, d] = L.ymd(v); c.value = new Date(Date.UTC(a, b, d)); c.numFmt = 'dd.mm.yyyy'; } else if (y === 'p' && typeof v === 'number') { c.value = v / 100; c.numFmt = '0.0%'; } else { c.value = v === '' || v == null ? null : v; if (y === 'm') c.numFmt = INR; } c.border = bd; c.alignment = { vertical: 'top', wrapText: !!wrap(i) || row === 4, horizontal: row === 4 ? 'center' : num9(y) ? 'right' : 'left' }; st?.(c); });
  put9(['S. no.', ...R.cols.map(c => c[0])], 4, c => { c.font = { bold: true }; c.fill = fill('FFE4EAF9'); });
  R.rows.forEach((r, i) => put9([i + 1, ...r], i + 5, r.sub && (c => { c.font = { bold: true }; c.fill = fill('FFE8F6EE'); })));
  if (R.cols.some(c => 'mn'.includes(c[1]))) put9(['', ...total(R).map((x, i) => i ? x : 'Total')], R.rows.length + 5, c => { c.font = { bold: true }; c.fill = fill('FFD9E2FB'); });
  if (R.rows.length) ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + R.rows.length, column: n } };
  await dl.save({ filename: `${name.replace(/[^\p{L}\p{M}\d.]+/gu, '-').replace(/^-|-$/g, '').slice(0, 90)}-${today().split('-').reverse().join('-')}.xlsx`, data: await wb.xlsx.writeBuffer() });
}
function printOut(html, cls, name) {
  let e = $('#pr'); if (!e) { e = document.createElement('div'); e.id = 'pr'; document.body.append(e); }
  e.className = cls; e.innerHTML = html; const t = document.title; document.title = `Tender-Babu-${name || (cls === 'card' ? 'agreement' : repName(S.rp)).replace(/ /g, '-')}`; window.print(); document.title = t;
}
function bar(list, date, keys, ph) {
  const uniq = a => [...new Set(a)].sort((x, y) => String(x).localeCompare(String(y)));
  const sel = (k, l, all, o) => `<div class="f"><label for="${k}">${l}</label><select id="${k}"><option value="">${all}</option>${o.map(([v, n]) => `<option value="${esc(v)}" ${S[k] === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>`;
  const names = {}; for (const t of list) for (const n of firmsOf(t.tid ? S.tenders.find(x => x.id === t.tid) || t : t)) names[L.firm(n)] ||= n;
  const O = {
    fs: () => keys.st ? sel('fs', keys.st[0], keys.st[1], keys.st[2]) : '',
    fy: () => sel('fy', 'Financial year', 'All years', uniq(list.map(date).filter(Boolean).map(L.fy)).reverse().map(y => [y, y])),
    fm: () => sel('fm', 'Month', 'All months', uniq(list.map(date).filter(Boolean).map(d => d.slice(0, 7))).reverse().map(m => [m, new Date(m + '-15').toLocaleString('en-IN', { month: 'short', year: 'numeric' })])),
    fb: () => sel('fb', 'Value remaining', 'All agreements', [['y', 'Running (value remaining)'], ['n', 'Completed (fully billed)']]),
    ff: () => sel('ff', 'Firm', 'All firms', Object.entries(names).sort((a, b) => L.firm(a[1]).localeCompare(L.firm(b[1])))),
    fd: () => is('division') ? '' : sel('fd', 'Division', 'All divisions', S.divs.map(d => [d.id, d.name])),
    fw: () => sel('fw', 'Workshop', 'Any workshop', uniq(list.flatMap(t => t.tid ? [t.ws].filter(Boolean) : [wsGroup(t)])).map(w => [w, w])),
    ft: () => sel('ft', 'Work type', 'All work types', [...L.WT.slice(0, 5), ['car', 'Carriage (all)'], ...L.WT.slice(5)]),
    fp: () => sel('fp', 'Work completed', 'Any percentage', L.BANDS),
  };
  return `<div class="flt"><div class="f"><label for="q">Search</label><input id="q" type="search" value="${esc(S.q)}" placeholder="${ph}"></div>${keys.f.map(k => O[k]()).join('')}${S.q || FL.some(k => S[k]) ? btn('clearf', 'Clear filters') : ''}</div>`;
}
const share = t => is('division') ? t.agr.alloc[S.me.div] || 0 : t.agr.amount;
const doneOf = t => L.used(S.bills, t.id, is('division') ? S.me.div : null);
function runs(award) {
  const x = aFilter(award ? agrs() : running()), by = {}; for (const t of x) (by[L.fy(t.agr.date)] ||= []).push(t);
  const sum = f => x.reduce((s, t) => s + f(t), 0), C = k => esc(colName(k));
  return `${bar(award ? agrs() : running(), t => t.agr.date, { f: ['fy', 'ff', 'fd', 'fw', 'ft', 'fb', 'fp'] }, 'Tender, GeM contract, firm, JE, code')}
  ${x.length ? `<div class="scroll runs gridwrap"><table class="stack"><thead><tr><th>${C('no')}</th><th>${C('agr')}</th><th>Agreement copy</th><th>${C('date')}</th><th class="r">${C('amount')}</th><th class="r">${C('di')}</th><th>${C('firm')}</th><th>${C('vendor')}</th><th>${C('sap1')}</th><th>${C('sap2')}</th><th>${C('work')}</th>${award ? '' : '<th>JE name</th>'}<th>Work completed</th><th class="r">Billed</th><th class="r">Balance</th></tr></thead><tbody>
  ${Object.keys(by).sort().reverse().map(y => `<tr class="fy"><td colspan="${award ? 14 : 15}">${y}</td></tr>` + by[y].map(t => { const a = t.agr, u = doneOf(t); return `<tr><td>${esc(t.no)}</td><td class="ag"><button type="button" class="lnk" data-act="card" data-id="${esc(t.id)}"><b>${esc(a.no)}</b></button><span class="row" style="margin-top:6px">${canBill() && !award ? btn('bill', 'Enter bill', 's p', `data-tid="${esc(t.id)}"`) : ''}${can() && L.stage(t) === 'run' ? btn('old', 'Edit', 's', `data-id="${esc(t.id)}"${award ? ' data-m="award"' : ''}`) : ''}</span></td><td class="cp">${copyCell(t)}</td><td class="num">${dt(a.date)}</td><td class="r num"><b>${inr(a.amount)}</b></td><td class="r num">${a.di ? inr(a.di) : '<span class="soft">Not given</span>'}</td><td>${esc(win(t))}</td><td>${esc(a.vendor || '')}</td><td>${esc(a.sap1 || '')}</td><td>${esc(a.sap2 || '')}</td><td class="wk">${esc(t.title)}<br>${wsLine(t)}</td>${award ? '' : `<td class="pd">${a.je ? esc(a.je) : '<span class="wn">Not entered</span>'}</td>`}<td class="pc"><b class="num">${pcOf(t).toFixed(0)}%</b><span class="bar"><i style="width:${Math.min(100, pcOf(t))}%"></i></span></td><td class="r num">${inr(u)}</td><td class="r num"><b>${inr(share(t) - u)}</b></td></tr>`; }).join('')).join('')}</tbody>
  <tfoot><tr><td colspan="4">Total, ${pl(x.length, 'agreement')}</td><td class="r num">${inr(sum(t => t.agr.amount))}</td><td class="r num">${inr(sum(t => t.agr.di || 0))}</td><td colspan="${award ? 6 : 7}"></td><td class="r num">${inr(sum(doneOf))}</td><td class="r num">${inr(sum(t => share(t) - doneOf(t)))}</td></tr></tfoot></table></div>` : empty('No running tender here', S.q || FL.some(k => S[k]) ? 'Nothing matches these filters. Clear them to see all.' : 'Upload your previous list as PDF or Excel, or add one agreement at a time.')}`;
}
function reg() {
  const x = regList(), sum = s => x.filter(b => s.includes(b.status)).reduce((a, b) => a + b.net, 0);
  return `${bar(mineB(), b => b.date, { f: ['fs', 'fy', 'fm', 'ff', 'fd', 'fw', 'ft', 'fp'], st: ['Status', 'All bills', Object.keys(STC).map(k => [k, k])] }, 'Bill, firm, JE, PO or DI number')}<dl class="box">${sum(['Prepared']) ? `<div><dt>With division for checking</dt><dd style="font-size:26px">${big(sum(['Prepared']))}</dd></div>` : ''}<div><dt>With accounts for checking</dt><dd style="font-size:26px">${big(sum(['Submitted']))}</dd></div><div><dt>Passed, payment due</dt><dd style="font-size:26px">${big(sum(['Passed']))}</dd></div><div><dt>Paid</dt><dd style="font-size:26px">${big(sum(['Paid']))}</dd></div></dl>${x.length ? billTable(x, true) : `<p class="soft">${mineB().length ? 'No bill matches these filters.' : 'No bills entered yet.'}</p>`}`;
}
const tabFor = t => { const s = L.stage(t); return is('division') ? (t.agr ? 'run' : 'tender') : s === 'closed' ? 'run' : s === 'cancel' ? 'tender' : s; };
const stamp = t => { const s = L.stage(t); return `<span class="stamp ${s === 'cancel' ? 'bad' : ['run', 'closed'].includes(s) ? 'ok' : ''}" style="${['run', 'closed', 'cancel'].includes(s) ? '' : 'color:#2b44ad'}">${{ cond: t.conds?.length ? 'Conditions open' : 'New tender', tech: t.tech?.sent ? 'With committee' : 'Under evaluation', fin: t.fin?.sent ? 'With committee' : 'Price bid stage', award: 'Approved for award', agr: 'Awarded', run: 'Agreement in force', closed: 'Closed', cancel: 'Cancelled' }[s]}</span>`; };
const desk = (who, what) => SV ? `<div class="box"><b>With ${L.ROLES[who].toLowerCase()}.</b> ${what}</div>` : `<div class="box row sp"><p><b>With ${L.ROLES[who].toLowerCase()}.</b> ${what}</p>${btn('as', `Continue as ${L.ROLES[who].toLowerCase()}`, 's', `data-role="${who}"`)}</div>`;
const idd = t => `data-id="${esc(t.id)}"`;

const win = t => t.bidders?.[t.award?.bid]?.name || '';
// The division can delete its own bill until accounts passes it. After that only the administrator can.
const canDel = b => S.me.role === 'admin' || (canBill() && b.div === S.me.div && ['Prepared', 'Returned', ...(subU() ? [] : ['Submitted'])].includes(b.status));
const STC = { Prepared: 'wn', Submitted: 'wn', Returned: 'bad', Passed: '', Paid: 'ok' };
function billTable(x, all) {
  return `<table class="stack"><thead><tr><th>Bill</th>${all ? '<th>Work</th>' : ''}<th>Division</th><th>Period, JE and workshop</th><th class="r">Work value</th><th class="r">Net payable</th><th>Status</th><th></th></tr></thead><tbody>${x.map(b => { const t = S.tenders.find(y => y.id === b.tid); return `<tr><td><b>${esc(b.no)}</b><br><span class="soft sm">${esc(b.type)}, ${dt(b.date)}</span></td>${all ? `<td>${t ? `<a href="${link(t, 'run')}">${esc(t.title)}</a>` : ''}</td>` : ''}<td>${esc(divName(b.div))}</td><td>${period(b.workFrom, b.workTo)}<br><span class="soft sm">${b.je ? 'JE: ' + esc(b.je) : 'JE not entered'}<br>${b.ws ? 'Workshop: ' + esc(b.ws) : 'Workshop not entered'}</span></td><td class="r num">${inr(b.value)}</td><td class="r num"><b>${inr(b.net)}</b></td><td><span class="tag ${STC[b.status]}">${b.status}</span></td><td><span class="row">${btn('viewbill', 'Open', 's', `data-id="${esc(b.id)}"`)}${canDel(b) ? btn('delbill', 'Delete', 's d', `data-id="${esc(b.id)}"`) : ''}</span></td></tr>`; }).join('')}</tbody></table>`;
}

/* ---------- one tender file ---------- */
const TABS = {
  tender: (t, s) => t.old ? `<dl class="box">${[[colName('no'), t.no], [colName('work'), t.title], [colName('firm'), win(t)], ['Division', t.divs.map(divName).join(', ')], ['Added as', 'Previous tender']].map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>` : `<dl class="box">${[['Estimated cost', inr(t.estimate)], ['Category', t.cat], ['Earnest money', inr(t.emd)], ['Tender fee', inr(t.fee)], ['Published', dt(t.published)], ['Bids close', dt(t.close)], ['Technical opening', dt(t.open)], ['Completion period', pl(t.period, 'day')], ['Price quoted as', t.quote === 'pct' ? 'Percentage above or below estimate' : 'Amount'], ['Divisions', t.divs.map(divName).join(', ')]].map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}<div><dt>Tender document</dt><dd>${files(t.files)}</dd></div></dl>
    ${t.cancel ? `<div class="box"><b class="bad">Cancelled on ${dt(t.cancel.at)}.</b> ${esc(t.cancel.why)}</div>` : ''}
    ${t.corr?.length ? `<section class="stack-y"><h2>Corrigenda</h2><div class="list">${t.corr.map(c => `<div class="item"><span><b>${esc(c.no)}</b><br><span class="soft sm">${esc(c.what)}</span></span><span>${files(c.files)}</span></div>`).join('')}</div></section>` : ''}
    ${is('tender') && ['cond', 'tech'].includes(s) ? `<div class="row">${s === 'cond' ? btn('tender', 'Edit details', '', idd(t)) : ''}${btn('corr', 'Add corrigendum', '', idd(t))}${s === 'cond' ? `<a class="btn p" href="${link(t, 'cond')}">Go to conditions</a>` : ''}</div>` : ''}`,

  cond(t, s) {
    const e = is('tender') && s === 'cond', c = t.conds || [];
    return `<div class="stack-y"><h2>${t.locked ? 'Conditions locked on ' + when(t.locked) : 'Conditions every bidder must meet'}</h2><p class="soft">${t.locked ? 'The same list is applied to every bidder. A bidder can be excluded only for failing a mandatory condition here.' : 'Enter them exactly as published in the tender. Once locked, they cannot be changed, so no condition can be added after bids are seen.'}</p>
    ${c.length ? `<table class="stack"><thead><tr><th>Condition</th><th>Clause</th><th>How it is checked</th><th>If not met</th><th></th></tr></thead><tbody>${c.map(x => `<tr><td><b>${esc(x.text)}</b>${x.src ? `<br><span class="soft sm">${esc(x.src)}</span>` : ''}</td><td>${esc(x.clause || 'Not given')}</td><td>${x.kind === 'min' ? `At least ${esc(num(x))}` : 'Valid document submitted'}</td><td>${x.must ? '<b class="bad">Bidder excluded</b>' : 'Noted only'}</td><td>${e ? `<span class="row">${btn('cond', 'Edit', 's', `${idd(t)} data-c="${esc(x.id)}"`)}${btn('delcond', 'Remove', 's d', `${idd(t)} data-c="${esc(x.id)}"`)}</span>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p>No conditions yet. Start from the common list, then match the figures to your tender.</p>'}
    ${e ? `<div class="row">${btn('rdconds', 'Read from tender document', c.length ? '' : 'p', idd(t))}${btn('lib', 'Add from common list', '', idd(t))}${btn('cond', 'Write a condition', '', idd(t))}${c.length ? btn('lock', 'Lock conditions', 'p', idd(t)) : ''}</div>` : s === 'cond' ? desk('tender', 'Conditions are being entered.') : ''}</div>`;
  },

  tech(t, s) {
    if (!t.locked) return empty('Lock the conditions first', 'Bidders are marked only after the conditions are fixed.', `<a class="btn" href="${link(t, 'cond')}">Open conditions</a>`);
    const bs = L.bidders(t), e = is('tender') && s === 'tech' && !t.tech?.sent, vs = bs.map(b => L.verdict(t, b)), open = vs.reduce((a, v) => a + v.open, 0);
    const word = { pass: 'Met', fail: 'Not met', clar: 'Clarification' };
    let h = `<div class="stack-y"><div class="row sp"><h2>${t.tech?.final ? `${vs.filter(v => v.state === 'in').length} of ${bs.length} bidders qualified` : open ? `${pl(open, 'check')} left` : bs.length ? 'All checks marked' : 'No bidders yet'}</h2>${e ? `<div class="row">${btn('autodocs', 'Upload bidder documents', 'p', idd(t))}${btn('bidder', 'Add bidder', '', idd(t))}${btn('bulk', 'Paste bidder list', '', idd(t))}</div>` : ''}</div>`;
    const fn = e ? bs.reduce((a, b) => a + foundOf(t, b).length, 0) : 0;
    if (t.tech?.back && !t.tech.sent) h += `<div class="box"><b class="bad">Sent back by committee.</b> ${esc(t.tech.back)}</div>`;
    if (bs.length) h += `<table class="stack"><thead><tr><th>Bidder</th><th class="r">Documents</th><th class="r">Met</th><th class="r">Not met</th><th class="r">To settle</th><th>Result</th></tr></thead><tbody>${bs.map((b, i) => { const r = t.conds.map(c => L.mark(c, b)); return `<tr><td><b>${esc(b.name)}</b></td><td class="r num">${(b.files || []).length}</td><td class="r num">${r.filter(x => x === 'pass').length} of ${r.length}</td><td class="r num">${r.filter(x => x === 'fail').length}</td><td class="r num">${vs[i].open}</td><td><span class="tag ${{ in: 'ok', out: 'bad', open: 'wn' }[vs[i].state]}">${{ in: 'Qualified', out: 'Not qualified', open: 'Not decided yet' }[vs[i].state]}</span></td></tr>`; }).join('')}</tbody></table>
    <div class="row sp"><h3>Checklist of all bidders</h3><div class="row">${fn ? btn('accall', `Accept all found (${fn})`, 'p', idd(t)) : ''}${dl ? btn('xlsheet', 'Download Excel', '', idd(t)) : ''}${SV ? btn('prnsheet', 'Print or PDF', '', idd(t)) : ''}</div></div>`;
    if (bs.length) h += `${e ? '<p class="soft">Open a box to mark it, note the reason and attach the bidder’s document.</p>' : ''}<div class="scroll gridwrap"><table class="grid"><thead><tr><th class="name">Condition</th>${bs.map(b => `<th class="b">${esc(b.name)}<br><button type="button" class="btn s" data-act="${e ? 'bidder' : 'seebidder'}" ${idd(t)} data-b="${esc(b.id)}">Details</button></th>`).join('')}</tr></thead><tbody>
      ${t.conds.map(c => `<tr><td class="name"><b>${esc(c.text)}</b><br><span class="soft sm">${c.kind === 'min' ? 'At least ' + esc(num(c)) : 'Document'}${c.must ? '' : ', noted only'}</span></td>${bs.map(b => { const r = L.mark(c, b), m = b.marks?.[c.id]; const a = !r && e ? b.auto?.[c.id] : null; return `<td class="c"><button type="button" class="cell ${r || (a ? 'au-' + a.r : '')}" data-act="mark" ${idd(t)} data-b="${esc(b.id)}" data-c="${esc(c.id)}" aria-label="${esc(b.name)}, ${esc(c.text)}: ${word[r] || 'not marked'}">${word[r] || (a ? { found: 'Found, confirm', look: 'Check this', none: 'Not found' }[a.r] : e ? 'Mark' : 'Not marked')}${a && (a.f || a.n) ? `<small>${esc(a.n || '')}${a.n && a.f ? '. ' : ''}${a.f ? `${esc(a.f)}, page ${esc(a.p)}` : ''}</small>` : ''}${m && c.kind === 'min' && m.val !== '' && m.val != null ? `<small>${esc(num(c, m.val))}</small>` : ''}${m?.note ? `<small>${esc(m.note)}</small>` : ''}</button></td>`; }).join('')}</tr>`).join('')}
      <tr><td class="name"><b>Result</b></td>${vs.map(v => `<td><b class="${v.state === 'in' ? 'ok' : v.state === 'out' ? 'bad' : ''}">${{ in: 'Qualified', out: 'Not qualified', open: `${v.open} left` }[v.state]}</b></td>`).join('')}</tr></tbody></table></div>`;
    const out = bs.filter((b, i) => vs[i].state === 'out');
    if (out.length) h += `<h3>Grounds for exclusion</h3><div class="list">${out.map(b => `<div class="item" style="grid-template-columns:1fr"><b>${esc(b.name)}</b>${L.verdict(t, b).fails.map(c => `<span>${esc(ground(c, b))}</span>`).join('')}</div>`).join('')}</div>`;
    if (e && bs.length) h += `<div class="row">${btn('sendtech', 'Send to committee', 'p', idd(t) + (open ? ' disabled' : ''))}${open ? '<span class="soft">Mark every box first. Clarifications must be settled.</span>' : ''}</div>`;
    if (s === 'tech' && t.tech?.sent) h += is('committee') ? `<div class="row">${btn('oktech', 'Approve technical result', 'p', idd(t))}${btn('backtech', 'Send back', '', idd(t))}</div>` : desk('committee', 'Marking is complete and waiting for approval.');
    if (s === 'tech' && !t.tech?.sent && !e) h += desk('tender', 'Marking is in progress.');
    if (t.tech?.final) h += `<p class="soft">Approved by ${esc(t.tech.by)} on ${when(t.tech.final)}.</p>${is('committee') && s === 'fin' && !bs.some(b => b.price != null) ? `<div>${btn('reopen', 'Reopen technical evaluation', 'd s', idd(t))}</div>` : ''}`;
    return h + '</div>';
  },

  fin(t, s) {
    if (!t.tech?.final) return empty('Price bids stay closed', 'Prices can be entered only after the committee approves the technical result.', `<a class="btn" href="${link(t, 'tech')}">Open technical evaluation</a>`);
    const q = L.qualified(t), r = L.ranking(t), e = is('tender') && s === 'fin' && !t.fin?.sent, max = Math.max(t.estimate, ...r.map(x => x.amt)) * 1.02 || 1;
    if (!q.length) return empty('No bidder qualified', 'Cancel this tender with the reason and float it again.');
    let h = `<div class="stack-y"><h2>${r.length === q.length ? (r[0].tie ? 'Two or more bidders tie at L1' : `${esc(r[0].b.name)} is L1 at ${big(r[0].amt)}`) : 'Enter the opened prices'}</h2>`;
    if (t.fin?.back && !t.fin.sent) h += `<div class="box"><b class="bad">Sent back by committee.</b> ${esc(t.fin.back)}</div>`;
    if (r.length) h += `<div>${r.map(x => `<div class="price"><b class="${x.rank === 1 ? 'bad' : ''}">L${x.rank}</b><span>${esc(x.b.name)}</span><span class="bar"><i style="width:${x.amt / max * 100}%"></i><em style="left:${t.estimate / max * 100}%"></em></span><span class="r num"><b>${inr(x.amt)}</b><br><span class="soft sm">${pct(x.diff)} on estimate</span></span></div>`).join('')}<p class="soft sm" style="padding-top:8px">Dark line: estimated cost ${inr(t.estimate)}</p></div>`;
    const f = flags(t, r, q); if (f.length && r.length === q.length) h += `<div class="box"><b>Check before recommending</b><ul style="margin:6px 0 0;padding-left:20px">${f.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`;
    if (t.fin?.rec) h += `<div class="box"><b>Recommended: ${esc(t.bidders[t.fin.rec].name)} at ${inr(t.fin.amount)}.</b> ${esc(t.fin.note || '')}</div>`;
    if (e) h += `<div class="row">${btn('prices', r.length ? 'Change prices' : 'Enter prices', r.length === q.length ? '' : 'p', idd(t))}${r.length === q.length ? btn('rec', 'Recommend and send to committee', 'p', idd(t)) : ''}</div>`;
    if (s === 'fin' && t.fin?.sent) h += is('committee') ? `<div class="row">${btn('okfin', 'Approve recommendation', 'p', idd(t))}${btn('backfin', 'Send back', '', idd(t))}</div>` : desk('committee', 'Recommendation is waiting for approval.');
    if (s === 'fin' && !t.fin?.sent && !e) h += desk('tender', 'Prices are being entered.');
    if (t.fin?.final) h += `<p class="soft">Approved by ${esc(t.fin.by)} on ${when(t.fin.final)}.</p>`;
    return h + '</div>';
  },

  award(t, s) {
    if (!t.fin?.final) return empty('Not ready for award', 'The committee has to approve the financial recommendation first.', `<a class="btn" href="${link(t, 'fin')}">Open financial evaluation</a>`);
    if (!t.award) return empty(`Approved: ${esc(t.bidders[t.fin.rec].name)}`, `Contract price ${inr(t.fin.amount)}. Issue the letter of award to continue.`, is('tender') ? btn('award', 'Issue letter of award', 'p', idd(t)) : '') + (is('tender') ? '' : desk('tender', 'Letter of award is to be issued.'));
    const a = t.award, lose = L.bidders(t).filter(b => b.id !== a.bid && b.emd === 'Paid');
    return `<div class="stack-y"><h2>Awarded to ${esc(win(t))}</h2><dl class="box">${[['Contract price', inr(a.amount)], ['Letter number', a.no], ['Letter date', dt(a.date)], ['Sign agreement by', dt(a.signBy)], ['Performance guarantee', `${a.pbgPct}% = ${inr(Math.round(a.amount * a.pbgPct / 100))}`]].map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}<div><dt>Signed letter</dt><dd>${files(a.files)}</dd></div></dl>
    ${lose.length ? `<h3>Return earnest money to other bidders</h3><div class="list">${lose.map(b => `<div class="item"><span><b>${esc(b.name)}</b><br><span class="soft sm">${inr(t.emd)}${b.emdRef ? ', ' + esc(b.emdRef) : ''}</span></span>${b.emdBack ? `<span class="tag ok">Returned ${dt(b.emdBack)}</span>` : is('tender') ? btn('emd', 'Mark returned', 's', `${idd(t)} data-b="${esc(b.id)}"`) : '<span class="tag wn">Pending</span>'}</div>`).join('')}</div>` : ''}
    <div class="row"><a class="btn" href="${link(t, 'papers')}">Open award letter draft</a>${s === 'agr' ? `<a class="btn p" href="${link(t, 'agr')}">Go to agreement</a>` : ''}</div></div>`;
  },

  agr(t, s) {
    const g = t.portal === 'GeM' ? 'GeM contract' : 'agreement';
    if (!t.award) return empty('No agreement yet', 'It is uploaded after the award. This page will then show its value, dates and guarantee.');
    if (!t.agr) return empty(`Upload the ${g}`, `Awarded to ${esc(win(t))} for ${inr(t.award.amount)}. Once uploaded, ${t.divs.map(d => esc(divName(d))).join(' and ')} can enter bills.`, is('tender') ? btn('agr', `Upload ${g}`, 'p', idd(t)) : '') + (can() ? '' : desk('tender', `The ${g} is to be uploaded.`));
    const a = t.agr, end = L.endDate(a), left = end ? L.days(today(), end) : null, ex = a.pbg?.exp ? L.days(today(), a.pbg.exp) : null, dv = Object.keys(a.alloc).filter(d => !is('division') || d === S.me.div);
    return `<div class="stack-y"><h2>${esc(win(t))}, ${big(a.amount)}</h2><dl class="box">${[[t.portal === 'GeM' ? 'GeM contract number' : 'Agreement number', a.no], ['Date', dt(a.date)], ['Value', `${inr(a.amount)} ${a.incl ? 'including' : 'plus'} ${a.gst}% GST`], ['JE', a.je || 'Not entered'], [colName('di'), a.di ? inr(a.di) : 'Not given'], [colName('vendor'), a.vendor || 'Not given'], [colName('sap1'), a.sap1 || 'Not given'], [colName('sap2'), a.sap2 || 'Not given'], ...(t.old ? [] : [['Start', dt(a.start)], ['Completion', dt(end) + (a.ext?.length ? ' (extended)' : '')]]), ['Guarantee', a.pbg?.no ? `${a.pbg.no}, ${inr(a.pbg.amt)}` : 'Not entered'], ['Guarantee expires', dt(a.pbg?.exp)], ...(t.old ? [] : [['Late work deduction', a.ldRate ? `${a.ldRate}% a week, up to ${a.ldMax}%` : 'Not entered'], ['Defect liability', a.dlp ? pl(a.dlp, 'month') : 'Not entered']])].map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}<div><dt>Signed copy</dt><dd>${files(a.files)}</dd></div></dl>
    ${s === 'run' && !t.old ? `<p><b class="${left == null ? 'wn' : left < 0 ? 'bad' : ''}">${left == null ? 'Period of work is not entered.' : left < 0 ? `Completion date passed ${pl(-left, 'day')} ago.` : `${pl(left, 'day')} left to complete.`}</b> ${ex != null && ex < 60 ? `<b class="wn">Guarantee ${ex < 0 ? 'has expired' : `expires in ${pl(ex, 'day')}`}.</b>` : ''}</p>` : ''}
    <h3>Division share and billing</h3><div class="list">${dv.map(d => { const u = L.used(S.bills, t.id, d), p = a.alloc[d] ? u / a.alloc[d] * 100 : 0; return `<div class="item" style="grid-template-columns:1fr"><span class="row sp"><b>${esc(divName(d))}</b><span class="num">${inr(u)} of ${inr(a.alloc[d])}</span></span><span class="bar"><i style="width:${p}%"></i></span></div>`; }).join('')}</div>
    ${a.ext?.length ? `<h3>Extensions</h3><div class="list">${a.ext.map(x => `<div class="item"><span><b>${esc(x.ref)}</b><br><span class="soft sm">${esc(x.why)}</span></span><span>to ${dt(x.end)}</span></div>`).join('')}</div>` : ''}
    <div class="row">${is('tender') && s === 'run' ? (t.old ? '' : btn('ext', 'Extend date or guarantee', '', idd(t))) + btn('close', 'Close file', '', idd(t)) : ''}${can() && s === 'run' ? btn('old', 'Edit JE and codes', '', idd(t)) : ''}<a class="btn" href="${link(t, 'run')}">Open bills</a></div></div>`;
  },

  run(t, s) {
    if (!t.agr) return empty('Bills start after the agreement', 'As soon as the tender cell uploads it, the division can enter bills here.');
    const x = mineB().filter(b => b.tid === t.id), v = is('division') ? t.agr.alloc[S.me.div] || 0 : t.agr.amount, u = L.used(S.bills, t.id, is('division') ? S.me.div : null);
    return `<div class="stack-y"><div class="row sp"><h2>${big(v - u)} left to bill</h2>${canBill() && s === 'run' ? btn('bill', 'Enter bill', 'p', `data-tid="${esc(t.id)}"`) : ''}</div><div class="bar" style="height:22px"><i style="width:${v ? u / v * 100 : 0}%"></i></div><p class="soft">${inr(u)} billed of ${inr(v)}. ${esc(win(t))}, ${esc(t.agr.no)}</p>
    ${x.length ? billTable(x) : '<p>No bills entered yet.</p>'}${!is('division') && s === 'run' && !x.length ? desk('division', 'The division enters bills against this agreement.') : ''}</div>`;
  },

  papers: t => `<div class="stack-y"><h2>Papers prepared from this file</h2><p class="soft">Drafts for you to check, sign and place on the official file.</p><div class="list">${[['techp', 'Technical evaluation statement', t.locked && L.bidders(t).length], ['finp', 'Comparative statement of prices', t.fin?.rec || (t.tech?.final && L.ranking(t).length)], ['loap', 'Letter of award', t.award]].map(([k, n, ok]) => `<div class="item"><b>${n}</b>${ok ? btn('paper', 'Open', 's', `${idd(t)} data-k="${k}"`) : '<span class="soft">Not ready yet</span>'}</div>`).join('')}</div></div>`,
  log: t => `<div class="stack-y"><h2>File history</h2><div class="list">${[...(t.log || [])].reverse().map(l => `<div class="item"><span><b>${esc(l.what)}</b><br><span class="soft sm">${esc(l.by)}</span></span><span class="num sm">${when(l.at)}</span></div>`).join('')}</div></div>`,
};
const num = (c, v = c.min) => c.unit === '₹' ? inr(v) : `${Number(v).toLocaleString('en-IN')} ${c.unit || ''}`.trim();
const ground = (c, b) => { const m = b.marks[c.id]; return `${c.text}${c.clause ? ` (${c.clause})` : ''}: ${c.kind === 'min' ? `has ${num(c, m.val)}, needs ${num(c)}` : 'not met'}${m.note ? '. ' + m.note : ''}`; };
function flags(t, r, q) {
  const f = []; if (!r.length) return f;
  if (q.length === 1) f.push('Only one bidder qualified. Record why the price is reasonable.');
  if (r[0].tie) f.push('L1 price is tied. Follow the tie-break rule in the tender.');
  if (r[0].amt > t.estimate) f.push(`L1 is ${pct(r[0].diff)} above the estimate. Justification is needed.`);
  if (r[0].diff < -15) f.push(`L1 is ${Math.abs(r[0].diff).toFixed(1)}% below the estimate. Check that the rate is workable.`);
  return f;
}

/* ---------- forms ---------- */
const F = (id, label, o = {}) => {
  const v = o.v ?? '', a = `id="${id}" ${o.req ? 'required' : ''}`, h = o.h ? `<small>${o.h}</small>` : '';
  const c = o.opts ? `<select ${a}>${o.opts.map(([k, l]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>` : o.t === 'area' ? `<textarea ${a} rows="${o.rows || 3}">${esc(v)}</textarea>` : o.t === 'file' ? `<input ${a} type="file" ${o.many ? 'multiple' : ''} accept="${id === 'ub_file' ? '.xlsx,.xls,.csv' : id === 'uc_file' ? '.pdf,image/*' : id === 'i_file' ? '.pdf,.xlsx,.xls,.csv' : id === 'bd_files' ? '.zip,.pdf,image/*' : '.pdf,image/*,.csv,.txt'}">` : `<input ${a} type="${o.t || 'text'}" ${o.t === 'number' ? `step="any" inputmode="decimal" ${o.neg ? '' : 'min="0"'}` : ''} value="${esc(v)}" ${o.list ? `list="${id}l" autocomplete="off"` : ''}>${o.list ? `<datalist id="${id}l">${o.list.map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}`;
  return `<div class="f ${o.w ? 'w' : ''}"><label for="${id}">${label}</label>${c}${h}</div>`;
};
const V = id => { const e = $('#' + id); return e ? e.type === 'checkbox' ? e.checked : e.value.trim() : ''; };
const N = id => Number(V(id)) || 0;
const bad = m => { throw Object.assign(new Error(m), { user: 1 }); };
const TT = id => S.tenders.find(t => t.id === id);

// The list behind a number: one line for each agreement, with search, Excel and print.
function listOf([x, label, p]) {
  const m = new Map(); for (const r of x) { const o = m.get(r.t.id) || { t: r.t, v: 0, u: 0, p: 0, d: [] }; o.v += r.v; o.u += r.u; o.p += r.p; o.d.push(r.d); m.set(r.t.id, o); }
  const name = new DOMParser().parseFromString(String(label).replace(/<span class="soft.*$/, '').replace(/<i .*?<\/i>/g, ''), 'text/html').body.textContent.trim(), ds = [...new Set(x.map(r => r.d))], dn = ds.length === 1 && !name.includes(divName(ds[0])) ? divName(ds[0]) + ', ' : '';
  const rows = [...m.values()].filter(PART[p][1]).sort((a, b) => a.t.agr.date.localeCompare(b.t.agr.date) || (parseInt(a.t.agr.no) || 0) - (parseInt(b.t.agr.no) || 0));
  return { title: dn + name + (PART[p][0] ? ' - ' + PART[p][0] : ''), ids: rows.map(o => o.t.id), cols: [['Tender no.', 't', 16], ['Agreement / GeM contract', 't', 26], ['Date', 'd'], ['Firm', 't', 24], ['Workshop', 't', 14], ['Work type', 't', 16], ['Agreement value', 'm'], ['Billed', 'm'], ['Paid', 'm'], ['Balance', 'm'], ['Work completed', 'p', [7, 6]], ['Division', 't', 16], ['Name of work', 't', 44], [colName('sap1'), 't', 13], [colName('sap2'), 't', 13]],
    rows: rows.map(({ t, v, u, p, d }) => [t.no, t.agr.no, t.agr.date, win(t), wsGroup(t), wtName(wtOf(t)), v, u, p, v - u, v ? u / v * 100 : 0, d.map(divName).join(', '), t.title, t.agr.sap1 || '', t.agr.sap2 || '']) };
}
const listNow = () => { const q = ($('#dlq')?.value || '').toLowerCase().trim(), R = S.dl, on = R.rows.map(r => !q || r.join(' ').toLowerCase().includes(q)); return { ...R, rows: R.rows.filter((r, i) => on[i]), ids: R.ids.filter((r, i) => on[i]), q }; };
function open(name, a = {}, vals) {
  const f = FORMS[name](a); if (!f) return;
  form = { name, a, f }; $('#dlg').classList.toggle('wide', !!f.wide); $('#dlg').classList.toggle('xl', f.wide === 2);
  $('#dlg').innerHTML = `<form novalidate><h2 id="dt">${f.title}</h2>${f.note ? `<p class="soft">${f.note}</p>` : ''}${f.body || ''}${SV && f.ask ? '<div class="f" id="pwb"><label for="pwc">Your login password</label><input id="pwc" type="password" autocomplete="current-password"><small>Asked so that nobody else can do this from your open login.</small></div>' : ''}<div id="err" role="alert"></div><div class="acts">${f.extra || ''}<button type="button" class="btn" data-act="${f.must ? 'logout' : 'shut'}">${f.must ? 'Logout' : f.ok ? 'Cancel' : 'Close'}</button>${f.ok ? `<button class="btn ${f.danger ? 'd' : 'p'}" id="go">${f.ok}</button>` : ''}</div></form>`;
  if (vals) for (const [k, v] of vals) { const e = document.getElementById(k); if (e && e.type !== 'file' && k !== 'pwc') typeof v === 'boolean' ? e.checked = v : e.value = v; }
  if (!$('#dlg').open) $('#dlg').showModal(); $('#dlg').scrollTop = 0;
  f.live?.(); askPw();
}
// Delete, remove, disconnect and similar steps need the user's own login password again. Some forms need it only for certain choices.
const needPw = f => !!(SV && f?.ask && (f.ask === 1 || f.ask()));
const askPw = () => { const e = $('#pwb'); if (e && form) e.hidden = !needPw(form.f); };
const shut = () => { form = null; if ($('#dlg').open) $('#dlg').close(); };
$('#dlg').addEventListener('close', () => { if (!$('#dlg').open) form = null; });
$('#dlg').addEventListener('cancel', e => { if (form?.f.must) e.preventDefault(); });
$('#dlg').addEventListener('input', e => { if (form) (form.touch ||= new Set()).add(e.target.id); e.target.classList?.remove('af'); form?.f.live?.(); askPw(); });
$('#dlg').addEventListener('submit', async e => {
  e.preventDefault(); const cur = form; if (!cur?.f.save) return;
  const go = $('#go'), miss = [...e.target.querySelectorAll('[required]')].find(x => !x.value.trim());
  if (miss) { $('#err').textContent = `Fill in: ${miss.labels[0].textContent}`; miss.focus(); return; }
  const neg = [...e.target.querySelectorAll('input[min="0"]')].find(x => Number(x.value) < 0 || x.validity.badInput);
  if (neg) { $('#err').textContent = `Enter a valid number: ${neg.labels[0].textContent}`; neg.focus(); return; }
  go.disabled = true; $('#err').textContent = '';
  try { if (needPw(cur.f)) { const p = $('#pwc').value; if (!p) { $('#pwc').focus(); bad('Enter your login password.'); } try { await SV.verify(p); } catch (x) { if (form === cur) { $('#pwc').value = ''; $('#pwc').focus(); } throw x; } if (form !== cur) return; }
    const r = await cur.f.save(); if (form === cur && !r?.next) shut(); if (r?.next) { if (form === cur) open(...r.next); } else if (r?.say) say(r.say); if (r?.go) location.hash = r.go; }
  catch (x) { if (!x.user) console.error(x); const m = x.user || x.code === 'unsupported_type' ? x.message : x.code === 'invalid_argument' ? 'Not saved. You may have view-only access. Ask the owner to make you a contributor.' : 'Not saved. Check your connection and try again.'; if (form === cur) { $('#err').textContent = m; go.disabled = false; } else say(m); }
});
const oldId = r => 'r' + L.key(r.agr);
const putOld = (id, r, dv, g, up, what) => T(id, what, t => {
  Object.assign(t, { old: true, portal: /GEMC/i.test(r.agr) ? 'GeM' : 'e-Tender', no: r.no, title: r.work, cat: t.cat || 'Services', estimate: 0, emd: 0, fee: 0, published: r.date, divs: [dv], quote: 'amt', conds: [], bidders: { b1: { id: 'b1', n: 1, name: r.firm, emd: '', marks: {} } }, award: { bid: 'b1', amount: r.amount } });
  t.agr = { ...(t.agr || {}), ...g, no: r.agr, date: r.date, amount: r.amount, di: r.di, vendor: r.vendor, sap1: r.sap1, sap2: r.sap2, je: r.je, start: r.start, end: r.end, alloc: { [dv]: r.amount }, files: [...(t.agr?.files || []), ...up] }; delete t.agr.ext;
});
const libs = {}, lib = (n, u) => libs[n] ||= new Promise((ok, no) => { const e = document.createElement('script'); e.src = u; e.onload = () => ok(window[n]); e.onerror = () => { delete libs[n]; no(Object.assign(new Error('The file reader could not load. Check your connection, or paste the rows.'), { user: 1 })); }; document.head.append(e); });
const pdfjs = async () => { const P = await lib('pdfjsLib', 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'); P.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'; return P; };
let ocrW = null;
const ocr = async img => { ocrW ||= (async () => (await lib('Tesseract', 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js')).createWorker('eng'))(); try { return (await Promise.race([(async () => (await ocrW).recognize(img))(), new Promise((_, no) => setTimeout(() => no(new Error('slow page')), 90000))])).data.text; } catch (e) { ocrEnd(); throw e; } };
const ocrEnd = async () => { const w = ocrW; ocrW = null; try { await (await w)?.terminate(); } catch { } };
// Text of every page. A scanned page has no text, so it is read as a picture (slower, and only the first pages).
async function readDoc(f, tell = () => { }, maxOcr = 12) {
  const o = { name: f.name, pages: [], ocr: false, unread: 0 };
  if (/^image\//.test(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name)) { tell('reading the picture'); try { o.pages.push(Reader.clean(await ocr(f))); o.ocr = true; } catch { o.pages.push(''); o.unread = 1; } return o; }
  if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { o.unread = 1; return o; }
  let d; try { d = await (await pdfjs()).getDocument({ data: new Uint8Array(await f.arrayBuffer()), verbosity: 0 }).promise; } catch (e) { if (e.user) throw e; o.unread = 1; return o; }
  let n = 0;
  for (let i = 1; i <= Math.min(d.numPages, 200); i++) {
    const pg = await d.getPage(i); let t = Reader.clean((await pg.getTextContent()).items.map(x => x.str + (x.hasEOL ? ' ' : '')).join(''));
    if (t.length < 40) {
      if (n++ < maxOcr) { tell(`reading scanned page ${i} of ${d.numPages}`); try { const v = pg.getViewport({ scale: 2 }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; await pg.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; t = Reader.clean(await ocr(c)); o.ocr = true; } catch { o.unread++; } } else o.unread++;
    }
    o.pages.push(t); pg.cleanup();
  }
  d.destroy(); return o;
}
const stored = async f => new File([SV ? await SV.blob(f.id) : await (await fetch('/_blob/' + encodeURIComponent(f.id))).blob()], f.name);
const upOne = async (f, at) => { if (!assets) return { name: f.name }; f = await small(f); return { id: (await assets.upload(f, at)).id, name: f.name, size: f.size }; };
// Reads tender papers and returns fields and conditions together, whichever file they are in.
async function readTender(list, tell) {
  const pages = []; let unread = 0;
  for (const f of list) { tell(`Reading ${f.name}…`); const d = await readDoc(f, m => tell(`${f.name}: ${m}…`), 25); pages.push(...d.pages); unread += d.unread; }
  await ocrEnd(); return { ...Reader.tender(pages, S.divs), unread, empty: !pages.join('').trim() };
}
const condList = (c, id) => c.map((x, i) => `<label class="chk"><input type="checkbox" id="${id}${i}" checked><span><b>${esc(x.text)}</b>${x.kind === 'min' ? `, at least ${esc(num(x))}` : ''}${x.clause ? ` (${esc(x.clause)})` : ''}${x.src ? `<br><small class="soft">${esc(x.src)}</small>` : ''}</span></label>`).join('');
const pickConds = (c, id) => c.filter((x, i) => V(id + i) === true).map((x, i) => ({ ...x, id: uid('c') + i, src: (x.src || '').slice(0, 220) }));
async function readList(f) {
  const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/';
  if (/\.pdf$/i.test(f.name)) {
    const P = await pdfjs();
    let d, t = ''; try { d = await P.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise; } catch { bad('This PDF cannot be opened. It may be locked or damaged.'); }
    for (let i = 1; i <= d.numPages; i++) t += ' ' + (await (await d.getPage(i)).getTextContent()).items.map(x => x.str + (x.hasEOL ? ' ' : '')).join('');
    return L.parseText(t);
  }
  const X = await lib('XLSX', CDN + 'xlsx/0.18.5/xlsx.full.min.js');
  let w; try { w = X.read(await f.arrayBuffer(), { cellDates: true, raw: /\.(csv|txt)$/i.test(f.name) }); } catch { bad('This file cannot be opened. Save it as Excel or CSV and try again.'); }
  return w.SheetNames.flatMap(n => L.parseRows(X.utils.sheet_to_json(w.Sheets[n], { header: 1, defval: '' })));
}
async function readInto(auto, id) {
  const fs = [...($('#tu')?.files || [])], key = fs.map(f => f.name + f.size).join(); if (!key || key === auto.key) return; auto.key = key; auto.busy = 1; const cur = form;
  const tell = m => { if (form === cur) $('#rdst').textContent = m; };
  try {
    const r = await readTender(fs, tell); if (form !== cur || auto.key !== key) return;
    if (r.empty) { tell('Nothing could be read from this file. Please fill the boxes yourself.'); return; }
    const M = { portal: ['tp', 'Portal'], no: ['tn', 'Tender number'], title: ['tt', 'Name of work'], cat: ['tc', 'Category'], estimate: ['te', 'Estimated cost'], emd: ['tm', 'Earnest money'], fee: ['tf', 'Tender fee'], published: ['td', 'Published date'], close: ['tl', 'Bid closing date'], open: ['to', 'Technical opening date'], period: ['tr', 'Completion period'], quote: ['tq', 'Price type'] }, no = []; let n = 0;
    for (const [k, [e, l]] of Object.entries(M)) { const el = $('#' + e); if (r.f[k] == null) { if (!['quote', 'cat', 'portal'].includes(k) && !(k === 'fee' && r.f.portal === 'GeM')) no.push(l); continue; } if (form.touch?.has(e) && el.value) continue; el.value = r.f[k]; el.classList.add('af'); n++; }
    if (r.f.divs) { for (const d of r.f.divs) { const el = document.getElementById('dv_' + d); if (el && !form.touch?.has(el.id)) { el.checked = true; n++; } } } else no.push('Division');
    auto.conds = id && TT(id).conds?.length ? [] : r.conds;
    $('#rdst').innerHTML = `<b class="ok">${pl(n, 'box')} filled.</b> Green boxes came from the document. Please check each one.${no.length ? ` <b class="wn">Not found: ${esc(no.join(', '))}.</b>` : ''}${r.unread ? ` ${pl(r.unread, 'page')} could not be read.` : ''}`.replace('boxs', 'boxes');
    $('#rdc').innerHTML = auto.conds.length ? `<details open><summary><b>${pl(auto.conds.length, 'condition')} found in the document</b></summary>${condList(auto.conds, 'rc_')}<p class="soft sm">Untick any that is not a condition. You can correct or add conditions on the next page.</p></details>` : '';
  } catch (e) { console.error(e); tell(e.user ? e.message : 'The document could not be read. Please fill the boxes yourself.'); }
  finally { auto.busy = 0; }
}
const reason = (title, note, ok, fn, danger, ask = danger) => ({ title, note, ok, danger, ask, body: F('why', 'Reason', { t: 'area', req: 1 }), save: () => fn(V('why')) });
const confirmF = (title, note, ok, fn, danger, ask = danger) => ({ title, note, ok, danger, ask, save: fn });

const LIB = t => [
  ['Earnest money deposited, or valid exemption', 'doc'], ['Tender fee paid, or valid exemption', 'doc'], ['GST registration certificate', 'doc'], ['PAN card', 'doc'],
  ['EPF and ESI registration', 'doc'], ['Valid electrical contractor licence', 'doc'], ['Affidavit: not blacklisted or debarred', 'doc'], ['Signed acceptance of tender conditions', 'doc'],
  ['Average annual turnover, last 3 years', 'min', '₹', Math.round(t.estimate * .3)], ['Largest similar work completed in last 7 years', 'min', '₹', Math.round(t.estimate * .8)], ['Experience in similar work', 'min', 'years', 3],
  ['Bank solvency certificate', 'min', '₹', Math.round(t.estimate * .4)], ['Manufacturer authorisation', 'doc'], ['Type test reports as per specification', 'doc']];

const FORMS = {
  tender({ id }) {
    const t = id ? TT(id) : {}, auto = { key: '', conds: [] };
    return { title: id ? 'Edit tender' : 'Add tender', ok: 'Save tender', note: id ? '' : 'Choose the tender document first. The boxes below fill by themselves, then you check them and save.',
      body: `<div class="box stack-y">${F('tu', 'Tender documents', { t: 'file', many: 1, h: 'PDF or image, up to 32 MB each' })}<p id="rdst" role="status"></p><div id="rdc"></div></div><div class="fs">${F('tp', 'Portal', { v: t.portal, opts: [['GeM', 'GeM'], ['e-Tender', 'UP e-Tender']] })}${F('tn', 'Tender or bid number', { v: t.no, req: 1 })}${F('tt', 'Name of work or item', { v: t.title, req: 1, w: 1 })}${F('tc', 'Category', { v: t.cat, opts: [['Works', 'Works'], ['Goods', 'Goods'], ['Services', 'Services']] })}${F('te', 'Estimated cost (₹)', { t: 'number', v: t.estimate, req: 1 })}${F('tm', 'Earnest money (₹)', { t: 'number', v: t.emd })}${F('tf', 'Tender fee (₹)', { t: 'number', v: t.fee })}${F('td', 'Published on', { t: 'date', v: t.published || today(), req: 1 })}${F('tl', 'Bids close on', { t: 'date', v: t.close, req: 1 })}${F('to', 'Technical opening on', { t: 'date', v: t.open, req: 1 })}${F('tr', 'Completion period (days)', { t: 'number', v: t.period, req: 1 })}${F('tq', 'Price is quoted as', { v: t.quote, w: 1, opts: [['amt', 'Amount in rupees'], ['pct', 'Percentage above or below estimate']] })}
        <div class="f w"><b>Divisions this tender is for</b><small>They see it on their own login.</small>${S.divs.map(d => `<label class="chk"><input type="checkbox" id="dv_${esc(d.id)}" ${t.divs?.includes(d.id) ? 'checked' : ''}>${esc(d.name)}</label>`).join('')}</div></div>`,
      live() { readInto(auto, id); },
      async save() {
        if (auto.busy) bad('The document is still being read. Wait a moment.');
        const divs = S.divs.filter(d => V('dv_' + d.id)).map(d => d.id);
        if (!divs.length) bad('Choose at least one division.'); if (N('te') <= 0) bad('Estimated cost must be more than zero.');
        if (V('tl') < V('td')) bad('Closing date is before the published date.'); if (V('to') < V('tl')) bad('Technical opening is before bids close.');
        if (S.tenders.some(x => x.id !== id && x.no.toLowerCase() === V('tn').toLowerCase())) bad('This tender number is already on the register.');
        const d = { portal: V('tp'), no: V('tn'), title: V('tt'), cat: V('tc'), estimate: N('te'), emd: N('tm'), fee: N('tf'), published: V('td'), close: V('tl'), open: V('to'), period: N('tr'), quote: V('tq'), divs }, cs = pickConds(auto.conds, 'rc_'), up = await upload($('#tu'), place('Tender papers', d, { date: d.published })), k = id || uid('t');
        await T(k, id ? 'Tender details edited' : 'Tender added to register', x => { if (x.locked) bad('Conditions are locked. Use a corrigendum.'); Object.assign(x, d); x.files = [...(x.files || []), ...up]; if (cs.length && !x.conds?.length) x.conds = cs; });
        return { say: cs.length ? `Tender saved with ${pl(cs.length, 'condition')}` : 'Tender saved', go: `t-${k}-${id ? 'tender' : 'cond'}` };
      } };
  },
  corr: ({ id }) => ({ title: 'Add corrigendum', ok: 'Save corrigendum', body: `<div class="fs">${F('cn', 'Corrigendum number', { req: 1 })}${F('cl', 'Bids now close on', { t: 'date', v: TT(id).close, req: 1 })}${F('co', 'Technical opening on', { t: 'date', v: TT(id).open, req: 1 })}${F('cw', 'What changed', { t: 'area', req: 1, w: 1 })}${F('cu', 'Corrigendum file', { t: 'file', w: 1 })}</div>`,
    async save() { if (V('co') < V('cl')) bad('Technical opening is before bids close.'); const up = await upload($('#cu'), place('Tender papers', TT(id))), c = { no: V('cn'), what: V('cw'), files: up, at: today() }, cl = V('cl'), co = V('co'); await T(id, `Corrigendum ${c.no}`, t => { (t.corr ||= []).push(c); t.close = cl; t.open = co; }); return { say: 'Corrigendum saved' }; } }),
  rdconds({ id }) {
    const f = (TT(id).files || []).filter(x => x.id && /\.(pdf|png|jpe?g|webp)$/i.test(x.name));
    return { title: 'Read conditions from tender document', ok: 'Read conditions', note: f.length ? `Uploaded papers: ${esc(f.map(x => x.name).join(', '))}` : 'No readable paper is uploaded with this tender. Choose the tender document.', body: `${F('rf', f.length ? 'Or choose another file' : 'Tender document', { t: 'file', many: 1 })}<p id="prog" role="status"></p>`,
      async save() { const pick = [...$('#rf').files]; if (!pick.length && !f.length) bad('Choose the tender document.'); const tell = m => { const e = $('#prog'); if (e) e.textContent = m; }; tell('Opening the document…'); const list = pick.length ? pick : await Promise.all(f.map(stored)), r = await readTender(list, tell), have = new Set((TT(id).conds || []).map(Reader.kind)); S.rd = r.conds.filter(c => !have.has(Reader.kind(c))); if (!S.rd.length) bad(r.conds.length ? 'All conditions found in the document are already added.' : 'No condition could be read. Add them from the common list.'); return { next: ['addconds', { id }] }; } };
  },
  addconds: ({ id }) => ({ title: `${pl(S.rd.length, 'condition')} found`, ok: 'Add selected', note: 'Untick any that is not a condition. Check every figure with the tender.', body: `<div>${condList(S.rd, 'rx_')}</div>`, async save() { const a = pickConds(S.rd, 'rx_'); if (!a.length) bad('Select at least one condition.'); await T(id, `${pl(a.length, 'condition')} read from tender document`, t => { if (t.locked) bad('Conditions are locked.'); t.conds = [...(t.conds || []), ...a]; }); return { say: 'Conditions added' }; } }),
  autodocs({ id }) {
    return { title: 'Upload bidder documents', ok: 'Upload and check', note: 'The app reads the papers and matches them with the tender conditions. It only suggests. You confirm every result.', body: `<div class="f"><label for="bd_dir">Folder with one sub-folder for each bidder</label><input id="bd_dir" type="file" webkitdirectory multiple><small>The sub-folder name is taken as the bidder’s name</small></div>${F('bd_files', 'Or one ZIP for each bidder', { t: 'file', many: 1, h: 'The ZIP name is taken as the bidder’s name. You can also choose PDFs and images of one bidder.' })}<div id="bd_nb">${F('bd_name', 'Bidder name for these files', { list: L.bidders(TT(id)).map(b => b.name) })}</div><p id="prog" role="status"></p>`,
      live() { $('#bd_nb').style.display = [...$('#bd_files').files].some(f => !/\.zip$/i.test(f.name)) ? '' : 'none'; },
      save: () => checkBidders(id) };
  },
  accall({ id }) {
    const t = TT(id), x = L.bidders(t).map(b => [b, foundOf(t, b)]).filter(v => v[1].length);
    return { title: 'Accept all found documents?', ok: `Mark ${pl(x.reduce((s, v) => s + v[1].length, 0), 'box')} as met`.replace('boxs', 'boxes'), note: 'These papers were found by the app. Boxes marked Check or Not found stay open for you.', body: `<div class="pv"><table><thead><tr><th>Bidder</th><th>Condition</th><th>Found in</th></tr></thead><tbody>${x.flatMap(([b, cs]) => cs.map(c => `<tr><td>${esc(b.name)}</td><td>${esc(c.text)}</td><td>${esc(b.auto[c.id].f)}, page ${esc(b.auto[c.id].p)}</td></tr>`)).join('')}</tbody></table></div>`,
      async save() { await T(id, 'Found documents accepted as met', t => { if (t.tech?.sent) bad('Evaluation is already with the committee.'); for (const b of L.bidders(t)) for (const c of foundOf(t, b)) { const a = b.auto[c.id]; (b.marks ||= {})[c.id] = { v: 'pass', val: null, note: `${a.f}, page ${a.p}${a.n ? '. ' + a.n : ''}`, files: [] }; } }); return { say: 'Marked. Now settle the remaining boxes.' }; } };
  },
  lib({ id }) {
    const t = TT(id), has = new Set((t.conds || []).map(c => c.text)), x = LIB(t).filter(c => !has.has(c[0]));
    return { title: 'Add from common list', note: 'Figures are starting points worked out from your estimate. Edit each one to match your published tender.', ok: 'Add selected', body: `<div>${x.map((c, i) => `<label class="chk"><input type="checkbox" id="lb${i}" ${i < 8 && !has.size ? 'checked' : ''}><span>${esc(c[0])}${c[1] === 'min' ? `<br><small class="soft">At least ${esc(num({ unit: c[2], min: c[3] }))}</small>` : ''}</span></label>`).join('') || '<p>All common conditions are already added.</p>'}</div>`,
      async save() { const add = x.filter((c, i) => V('lb' + i)).map(c => ({ id: uid('c'), text: c[0], kind: c[1], unit: c[2] || '', min: c[3] || 0, must: true, clause: '' })); if (!add.length) bad('Select at least one condition.'); await T(id, `${pl(add.length, 'condition')} added`, t => { if (t.locked) bad('Conditions are locked.'); t.conds = [...(t.conds || []), ...add]; }); return { say: 'Conditions added' }; } };
  },
  cond({ id, c }) {
    const x = c ? TT(id).conds.find(y => y.id === c) : { must: true };
    return { title: c ? 'Edit condition' : 'Write a condition', ok: 'Save condition', body: `<div class="fs">${F('kt', 'Condition, as published', { v: x.text, req: 1, w: 1 })}${F('kl', 'Clause number', { v: x.clause })}${F('kk', 'How it is checked', { v: x.kind, opts: [['doc', 'Valid document submitted'], ['min', 'Minimum figure']] })}<div class="w fs" id="kmin">${F('km', 'Minimum figure', { t: 'number', v: x.min || '' })}${F('ku', 'Unit', { v: x.unit || '₹', h: '₹, years, works' })}</div>${F('kx', 'If a bidder does not meet it', { v: x.must ? 'y' : 'n', w: 1, opts: [['y', 'Exclude the bidder'], ['n', 'Note it only']] })}</div>`,
      live() { $('#kmin').style.display = V('kk') === 'min' ? '' : 'none'; },
      async save() { const o = { id: c || uid('c'), text: V('kt'), clause: V('kl'), kind: V('kk'), min: V('kk') === 'min' ? N('km') : 0, unit: V('kk') === 'min' ? V('ku') : '', must: V('kx') === 'y' }; if (o.kind === 'min' && o.min <= 0) bad('Enter the minimum figure.'); await T(id, `Condition ${c ? 'edited' : 'added'}: ${o.text}`, t => { if (t.locked) bad('Conditions are locked.'); t.conds ||= []; const i = t.conds.findIndex(y => y.id === c); i < 0 ? t.conds.push(o) : t.conds[i] = o; }); return { say: 'Condition saved' }; } };
  },
  delcond: ({ id, c }) => confirmF('Remove this condition?', esc(TT(id).conds.find(x => x.id === c).text), 'Remove condition', async () => { await T(id, 'Condition removed', t => { if (t.locked) bad('Conditions are locked.'); t.conds = t.conds.filter(x => x.id !== c); }); }, 1),
  lock: ({ id }) => confirmF('Lock conditions?', `${pl(TT(id).conds.length, 'condition')} will apply equally to every bidder. They cannot be changed after this.`, 'Lock conditions', async () => { await T(id, 'Conditions locked', t => { t.locked = new Date().toISOString(); }); return { say: 'Conditions locked', go: `t-${id}-tech` }; }),
  bidder({ id, b }) {
    const x = b ? TT(id).bidders[b] : {};
    return { title: b ? 'Bidder details' : 'Add bidder', ok: 'Save bidder', extra: b ? `<button type="button" class="btn d" data-act="delbidder" data-id="${esc(id)}" data-b="${esc(b)}">Remove</button>` : '', body: `<div class="fs">${F('bn', 'Firm name', { v: x.name, req: 1, w: 1 })}${F('bg', 'GST number', { v: x.gst })}${F('bp', 'Contact', { v: x.ph })}${F('be', 'Earnest money', { v: x.emd, opts: [['Paid', 'Paid'], ['Exempt', 'Exempted'], ['Not paid', 'Not paid']] })}${F('br', 'Payment or exemption reference', { v: x.emdRef })}${F('bu', 'Bid documents', { t: 'file', many: 1, w: 1 })}</div><p>${files(x.files)}</p>`,
      async save() { const o = { name: V('bn'), gst: V('bg'), ph: V('bp'), emd: V('be'), emdRef: V('br') }; if (L.bidders(TT(id)).some(y => y.id !== b && y.name.toLowerCase() === o.name.toLowerCase())) bad('This firm is already added.'); const up = await upload($('#bu'), place('Bidder papers', TT(id), { firm: o.name })), k = b || uid('b'); await T(id, `Bidder ${b ? 'edited' : 'added'}: ${o.name}`, t => { if (t.tech?.sent) bad('Evaluation is already with the committee.'); t.bidders ||= {}; const y = t.bidders[k] ||= { id: k, n: Date.now(), marks: {} }; Object.assign(y, o); y.files = [...(y.files || []), ...up]; }); return { say: 'Bidder saved' }; } };
  },
  delbidder: ({ id, b }) => reason('Remove this bidder?', 'Use this only for a firm entered by mistake. To exclude a real bidder, mark the condition it does not meet.', 'Remove bidder', async w => { await T(id, `Bidder removed (${TT(id).bidders[b].name}): ${w}`, t => { if (t.tech?.sent) bad('Evaluation is already with the committee.'); delete t.bidders[b]; }); }, 1),
  seebidder({ id, b }) { const x = TT(id).bidders[b]; return { title: esc(x.name), body: `<dl>${[['GST number', x.gst || 'Not given'], ['Contact', x.ph || 'Not given'], ['Earnest money', x.emd], ['Reference', x.emdRef || 'Not given']].map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><p>${files(x.files)}</p>` }; },
  bulk: ({ id }) => ({ title: 'Paste bidder list', note: 'One firm on each line. Copy the list from the portal’s bid opening summary.', ok: 'Add bidders', body: F('bl', 'Firm names', { t: 'area', rows: 7, req: 1 }), async save() { const has = new Set(L.bidders(TT(id)).map(b => b.name.toLowerCase())), x = [...new Set(V('bl').split('\n').map(s => s.trim()).filter(Boolean))].filter(s => !has.has(s.toLowerCase())); if (!x.length) bad('These firms are already added.'); await T(id, `${pl(x.length, 'bidder')} added`, t => { if (t.tech?.sent) bad('Evaluation is already with the committee.'); t.bidders ||= {}; x.forEach((n, i) => { const k = uid('b') + i; t.bidders[k] = { id: k, n: Date.now() + i, name: n, emd: 'Paid', marks: {}, files: [] }; }); }); return { say: `${pl(x.length, 'bidder')} added` }; } }),
  mark({ id, b, c }) {
    const t = TT(id), B = t.bidders[b], C = t.conds.find(x => x.id === c), m = B.marks?.[c] || {}, e = is('tender') && L.stage(t) === 'tech' && !t.tech?.sent, r = L.mark(C, B);
    const need = `${C.clause ? `Clause ${esc(C.clause)}. ` : ''}${C.kind === 'min' ? `Needs at least ${esc(num(C))}.` : 'Needs a valid document.'} ${C.must ? 'If not met, the bidder is excluded.' : 'Noted only.'}`;
    if (!e) return { title: esc(C.text), note: `${esc(B.name)}. ${need}`, body: `<dl><div><dt>Result</dt><dd>${{ pass: 'Met', fail: 'Not met', clar: 'Clarification' }[r] || 'Not marked'}</dd></div>${m.val != null && C.kind === 'min' ? `<div><dt>Figure submitted</dt><dd>${esc(num(C, m.val))}</dd></div>` : ''}<div><dt>Note</dt><dd>${esc(m.note || 'None')}</dd></div><div><dt>Document</dt><dd>${files(m.files)}</dd></div></dl>` };
    const a = m.v ? null : B.auto?.[c], af = a?.f && [...(B.files || [])].reverse().find(x => x.name === a.f && x.id), pre = m.v || (a?.r === 'found' ? 'pass' : ''), nt = m.note || (a?.f ? `${/^(Valid|Only|Firm|Udyam)/.test(a.n || '') ? a.n.replace(/\. Check.*$/, '') + '. ' : ''}${a.f}, page ${a.p}` : '');
    const rad = (v, l) => `<label><input type="radio" name="mv" id="mv_${v}" value="${v}" ${pre === v ? 'checked' : ''}>${l}</label>`;
    const sug = a ? `<div class="box"><div class="row sp"><b class="${{ found: 'ok', look: 'wn', none: 'bad' }[a.r]}">${{ found: 'The app found this paper', look: 'The app found something. Please check', none: 'The app did not find this paper' }[a.r]}</b>${af ? btn('openfile', 'View page', 's', `data-id="${esc(af.id)}" data-n="${esc(af.name)}" data-p="${esc(a.p)}"`) : ''}</div>${a.n ? `<p>${esc(a.n)}</p>` : ''}${a.f ? `<p class="soft sm">${esc(a.f)}, page ${esc(a.p)}: ${esc(a.s || '')}</p>` : ''}</div>` : '';
    return { title: esc(C.text), note: `<b>${esc(B.name)}.</b> ${need}`, ok: 'Save and next', body: `${sug}${C.kind === 'min' ? F('mval', `Figure submitted (${esc(C.unit)})`, { t: 'number', v: m.val ?? a?.val }) + '<p id="mres"></p><div class="seg">' + `<label><input type="checkbox" id="mclar" ${m.v === 'clar' ? 'checked' : ''}>Ask for clarification</label></div>` : `<div class="seg" role="radiogroup" aria-label="Result">${rad('pass', 'Met')}${rad('fail', 'Not met')}${rad('clar', 'Ask for clarification')}</div>`}${F('mn', 'Reason or note', { t: 'area', v: nt, h: 'Required when not met or when asking for clarification' })}${F('mu', 'Bidder’s document', { t: 'file', many: 1 })}<p>${files(m.files)}</p>`,
      live() { if (C.kind !== 'min') return; const v = V('mval'); $('#mres').innerHTML = v === '' ? '' : Number(v) >= C.min ? '<b class="ok">Meets the condition</b>' : `<b class="bad">Short by ${esc(num(C, C.min - v))}</b>`; },
      async save() {
        let v, val = null;
        if (C.kind === 'min') { val = V('mval') === '' ? null : N('mval'); v = V('mclar') ? 'clar' : val == null ? bad('Enter the figure submitted.') : val >= C.min ? 'pass' : 'fail'; } else v = $('[name=mv]:checked')?.value || bad('Choose a result.');
        const note = V('mn'); if (v !== 'pass' && !note) bad(v === 'fail' ? 'Write why it is not met.' : 'Write what clarification is needed.');
        const up = await upload($('#mu'), place('Bidder papers', TT(id), { firm: B.name }));
        await T(id, `${B.name}, ${C.text}: ${{ pass: 'met', fail: 'not met', clar: 'clarification asked' }[v]}`, t => { if (t.tech?.sent) bad('Evaluation is already with the committee.'); const M = t.bidders[b].marks ||= {}; M[c] = { v, val, note, files: [...(M[c]?.files || []), ...up] }; });
        const t2 = TT(id), order = [t2.bidders[b], ...L.bidders(t2).filter(x => x.id !== b)];
        for (const y of order) { const n = t2.conds.find(k => !y.marks?.[k.id]); if (n) return { next: ['mark', { id, b: y.id, c: n.id }] }; }
        return { say: 'Saved. All boxes are marked.' };
      } };
  },
  sendtech: ({ id }) => confirmF('Send to committee?', `${L.qualified(TT(id)).length} of ${L.bidders(TT(id)).length} bidders qualify on your marking. You cannot edit it while the committee has it.`, 'Send to committee', async () => { await T(id, 'Technical evaluation sent to committee', t => { if (L.bidders(t).some(b => L.verdict(t, b).open)) bad('Some boxes are not marked.'); t.tech = { sent: new Date().toISOString() }; }); return { say: 'Sent to committee' }; }),
  oktech: ({ id }) => confirmF('Approve technical result?', `${L.qualified(TT(id)).map(b => esc(b.name)).join(', ') || 'No bidder'} will go to price opening.`, 'Approve result', async () => { await T(id, 'Technical evaluation approved', t => { t.tech = { ...t.tech, final: new Date().toISOString(), by: S.me.name }; }); return { say: 'Technical result approved', go: `t-${id}-fin` }; }),
  backtech: ({ id }) => reason('Send back technical evaluation', '', 'Send back', async w => { await T(id, 'Technical evaluation sent back: ' + w, t => { t.tech = { back: w }; }); return { say: 'Sent back to tender cell' }; }),
  reopen: ({ id }) => reason('Reopen technical evaluation', 'Possible only until a price is entered.', 'Reopen', async w => { await T(id, 'Technical evaluation reopened: ' + w, t => { if (L.bidders(t).some(b => b.price != null)) bad('A price has already been entered.'); t.tech = { back: w }; }); }, 1, 0),
  prices({ id }) {
    const t = TT(id), q = L.qualified(t), p = t.quote === 'pct';
    return { title: 'Enter opened prices', ok: 'Save prices', note: p ? 'Percentage on the estimate. Use minus for below, such as -4.5.' : 'Total price in rupees, on the same GST basis for every bidder.', body: `<div class="fs">${q.map((b, i) => F('pr' + i, esc(b.name) + (p ? ' (%)' : ' (₹)'), { t: 'number', neg: p, v: b.price })).join('')}</div>`,
      async save() { const v = q.map((b, i) => V('pr' + i)); if (v.some(x => x === '')) bad('Enter the price of every qualified bidder.'); if (v.some(x => p ? Number(x) <= -100 : Number(x) <= 0)) bad('A price is not valid.'); await T(id, 'Prices entered', t => { if (t.fin?.sent) bad('Already with the committee.'); q.forEach((b, i) => t.bidders[b.id].price = Number(v[i])); if (t.fin) delete t.fin.rec; }); return { say: 'Prices saved and ranked' }; } };
  },
  rec({ id }) {
    const t = TT(id), r = L.ranking(t), f = flags(t, r, L.qualified(t));
    return { title: 'Recommend for award', ok: 'Send to committee', note: f.map(esc).join(' '), body: `<div class="fs">${F('rb', 'Bidder', { opts: r.map(x => [x.b.id, `L${x.rank} ${x.b.name}`]), v: r[0].b.id })}${F('ra', 'Contract price (₹)', { t: 'number', v: r[0].amt, h: 'Lower it only if negotiated with L1' })}${F('rn', 'Justification', { t: 'area', w: 1, h: f.length ? 'Required because of the points above' : 'Required if the bidder is not L1 or the price is negotiated' })}</div>`,
      live() { const k = V('rb'); if (k !== form.k) { if (form.k) $('#ra').value = r.find(x => x.b.id === k).amt; form.k = k; } },
      async save() { const x = r.find(y => y.b.id === V('rb')), a = N('ra'), n = V('rn'); if (a <= 0 || a > x.amt) bad('Contract price cannot be more than the quoted price.'); if ((f.length || x.rank > 1 || a !== x.amt) && !n) bad('Write the justification.'); await T(id, `Recommended ${x.b.name} at ${inr(a)}`, t => { t.fin = { rec: x.b.id, amount: a, note: n, sent: new Date().toISOString() }; }); return { say: 'Sent to committee' }; } };
  },
  okfin: ({ id }) => confirmF('Approve recommendation?', `${esc(TT(id).bidders[TT(id).fin.rec].name)} at ${inr(TT(id).fin.amount)}.`, 'Approve recommendation', async () => { await T(id, 'Financial recommendation approved', t => { t.fin.final = new Date().toISOString(); t.fin.by = S.me.name; }); return { say: 'Recommendation approved' }; }),
  backfin: ({ id }) => reason('Send back recommendation', '', 'Send back', async w => { await T(id, 'Recommendation sent back: ' + w, t => { t.fin = { back: w }; }); return { say: 'Sent back to tender cell' }; }),
  award({ id }) {
    const t = TT(id); return { title: 'Issue letter of award', ok: 'Save award', note: `${esc(t.bidders[t.fin.rec].name)}, ${inr(t.fin.amount)}`, body: `<div class="fs">${F('an', 'Letter number', { req: 1 })}${F('ad', 'Letter date', { t: 'date', v: today(), req: 1 })}${F('ap', 'Performance guarantee (%)', { t: 'number', v: 5, h: 'As per your tender' })}${F('as', 'Sign agreement by', { t: 'date', v: plus(15), req: 1 })}${F('au', 'Signed letter', { t: 'file', w: 1, h: 'You can print the draft from this file’s papers after saving' })}</div>`,
      async save() { if (V('as') < V('ad')) bad('Signing date is before the letter date.'); const up = await upload($('#au'), place('Award letters', TT(id), { date: V('ad') })), a = { no: V('an'), date: V('ad'), pbgPct: N('ap'), signBy: V('as'), files: up }; await T(id, `Letter of award ${a.no} issued`, t => { t.award = { ...a, bid: t.fin.rec, amount: t.fin.amount }; }); return { say: 'Award saved' }; } };
  },
  emd: ({ id, b }) => ({ title: 'Mark earnest money returned', note: esc(TT(id).bidders[b].name), ok: 'Save', body: F('ed', 'Returned on', { t: 'date', v: today(), req: 1 }), async save() { const d = V('ed'); await T(id, `Earnest money returned to ${TT(id).bidders[b].name}`, t => { t.bidders[b].emdBack = d; }); } }),
  agr({ id }) {
    const t = TT(id), a = t.award, gem = t.portal === 'GeM';
    return { title: gem ? 'Upload GeM contract' : 'Upload agreement', ok: 'Save and open to division', note: `${esc(win(t))}, contract price ${inr(a.amount)}`, body: `<div class="fs">${F('gn', gem ? 'GeM contract number' : 'Agreement number', { req: 1 })}${F('gd', 'Date', { t: 'date', v: today(), req: 1 })}${F('gs', 'Work starts', { t: 'date', v: today(), req: 1 })}${F('ge', 'Complete by', { t: 'date', v: plus(t.period), req: 1 })}${F('gg', 'GST rate (%)', { t: 'number', v: 18 })}${F('gi', 'Contract price is', { v: gem ? 'y' : 'n', opts: [['y', 'Including GST'], ['n', 'Without GST']] })}${F('gb', 'Performance guarantee number', {})}${F('ga', 'Guarantee amount (₹)', { t: 'number', v: Math.round(a.amount * a.pbgPct / 100) })}${F('gx', 'Guarantee expires on', { t: 'date' })}${F('gl', 'Defect liability (months)', { t: 'number', v: 12 })}${F('gr', 'Late work deduction (% a week)', { t: 'number', v: .5 })}${F('gm', 'Maximum deduction (%)', { t: 'number', v: 10 })}
      <div class="w f"><b>Share of each division (₹)</b><small>Total must equal ${inr(a.amount)}. Each division can bill only up to its share.</small></div>${t.divs.map((d, i) => F('al' + i, esc(divName(d)), { t: 'number', v: t.divs.length === 1 ? a.amount : '' })).join('')}${F('gu', gem ? 'GeM contract PDF' : 'Signed agreement', { t: 'file', many: 1, w: 1 })}</div>`,
      async save() { const al = {}; t.divs.forEach((d, i) => al[d] = N('al' + i)); const sum = Object.values(al).reduce((x, y) => x + y, 0); if (Math.abs(sum - a.amount) > .5) bad(`Division shares add up to ${inr(sum)}. They must equal ${inr(a.amount)}.`); if (V('ge') < V('gs')) bad('Completion is before the start date.');
        const o = { no: V('gn'), date: V('gd'), amount: a.amount, start: V('gs'), end: V('ge'), gst: N('gg'), incl: V('gi') === 'y', pbg: { no: V('gb'), amt: N('ga'), exp: V('gx') }, dlp: N('gl'), ldRate: N('gr'), ldMax: N('gm'), alloc: al }; o.files = await upload($('#gu'), place('Agreements', TT(id), o)); await T(id, `${gem ? 'GeM contract' : 'Agreement'} ${o.no} uploaded`, t => { t.agr = o; }); return { say: 'Saved. The division can now enter bills.' }; } };
  },
  ext({ id }) { const a = TT(id).agr; return { title: 'Extend date or guarantee', ok: 'Save extension', body: `<div class="fs">${F('xe', 'Complete by', { t: 'date', v: L.endDate(a), req: 1 })}${F('xg', 'Guarantee expires on', { t: 'date', v: a.pbg?.exp })}${F('xr', 'Order number', { req: 1, w: 1 })}${F('xw', 'Reason', { t: 'area', req: 1, w: 1 })}</div>`, async save() { const e = V('xe'), g = V('xg'), x = { end: e, ref: V('xr'), why: V('xw') }; if (e < a.start) bad('Completion is before the start date.'); await T(id, `Extension ${x.ref}`, t => { (t.agr.ext ||= []).push(x); t.agr.pbg = { ...t.agr.pbg, exp: g }; }); return { say: 'Extension saved' }; } }; },
  close: ({ id }) => reason('Close this file', `${S.bills.some(b => b.tid === id && b.status !== 'Paid') ? '<b class="bad">Some bills are not paid yet.</b> ' : ''}No more bills can be entered after this. Note the release of the performance guarantee.`, 'Close file', async w => { await T(id, 'File closed: ' + w, t => { t.closed = today(); }); return { say: 'File closed' }; }, 0, 1),
  cancel: ({ id }) => reason('Cancel this tender?', 'The file stays on the register, marked cancelled.', 'Cancel tender', async w => { await T(id, 'Tender cancelled: ' + w, t => { t.cancel = { at: today(), why: w }; }); return { say: 'Tender cancelled' }; }, 1),
  pickbill() { const x = mineT().filter(t => L.stage(t) === 'run'); return x.length ? { title: 'Enter bill', body: `<p>Choose the agreement.</p><div class="list">${x.map(t => `<div class="item"><span><b>${esc(t.title)}</b><br><span class="soft sm">${esc(t.agr.no)}</span></span>${btn('bill', 'Choose', 's', `data-tid="${esc(t.id)}"`)}</div>`).join('')}</div>` } : { title: 'No agreement to bill', note: 'You can enter bills once the tender cell uploads an agreement for your division.' }; },
  bill({ tid, id }) {
    const b = id ? S.bills.find(x => x.id === id) : {}, t = TT(tid || b.tid), a = t.agr, dv = S.me.div, left = a.alloc[dv] - L.used(S.bills, t.id, dv, id), R = b.rates || { tds: 2, gtds: 2, cess: t.cat === 'Works' ? 1 : 0, sd: 0 };
    const guess = shopRaw(t), WS = [...new Set([...guess, ...mineT().flatMap(shopsOf), ...S.bills.map(x => x.ws)].filter(Boolean))].sort(), w0 = b.ws || (shopRaw(t).length === 1 ? shopRaw(t)[0] : '');
    const val = () => ({ value: N('ev'), tds: N('r1'), gtds: N('r2'), cess: N('r3'), sd: N('r4'), ld: N('ld'), other: N('ot') }), A = () => ({ ...a, gst: N('eg') });
    return { title: id ? 'Correct bill' : 'Enter bill', ok: subU() ? 'Send to division' : 'Submit to accounts', note: `${esc(win(t))}, ${esc(a.no)}. ${inr(left)} left to bill, ${a.incl ? 'including' : 'without'} GST.`, body: `<dl class="box">${t.old ? '' : `<div><dt>Period of agreement</dt><dd>${period(a.start, L.endDate(a))}</dd></div>`}<div><dt>${esc(colName('sap1'))}</dt><dd>${esc(a.sap1 || 'Not given')}</dd></div><div><dt>${esc(colName('sap2'))}</dt><dd>${esc(a.sap2 || 'Not given')}</dd></div><div><dt>${esc(colName('di'))}</dt><dd>${a.di ? inr(a.di) : 'Not given'}</dd></div></dl><div class="fs">${F('en', 'Bill number', { v: b.no, req: 1 })}${F('ed2', 'Bill date', { t: 'date', v: b.date || today(), req: 1 })}${F('et', 'Bill type', { v: b.type, opts: [['Running bill', 'Running bill'], ['Final bill', 'Final bill']] })}${F('ev', `Work value ${a.incl ? 'including' : 'without'} GST (₹)`, { t: 'number', v: b.value, req: 1 })}${F('ef', 'Period of work, from', { t: 'date', v: b.workFrom || (t.old ? '' : a.start), req: 1 })}${F('ew', 'Period of work, to', { t: 'date', v: b.workTo || today(), req: 1 })}${F('es', 'Workshop name', { req: 1, v: w0, opts: [['', 'Choose workshop'], ...WS.map(w => [w, w]), ['new', 'Other workshop']] })}<div id="esb">${F('esn', 'Other workshop name', {})}</div>${F('ej', 'JE name', { v: b.je || a.je || (subU() ? S.me.name : ''), req: 1, list: jes() })}${F('em', 'CRAC or measurement book no.', { v: b.ref, req: 1 })}${F('eg', 'GST rate (%)', { t: 'number', v: b.gstRate ?? a.gst })}
      <div class="w f"><b>Deductions</b><small>Rates are starting values. Confirm each with your accounts office.</small></div>${F('r1', 'Income tax TDS (%)', { t: 'number', v: R.tds })}${F('r2', 'GST TDS (%)', { t: 'number', v: R.gtds })}${F('r3', 'Labour cess (%)', { t: 'number', v: R.cess })}${F('r4', 'Security deposit (%)', { t: 'number', v: R.sd })}${F('ld', 'Late work deduction (₹)', { t: 'number', v: b.ded?.ld || 0, h: '<span id="ldh"></span>' })}${F('ot', 'Other recovery (₹)', { t: 'number', v: b.ded?.other || 0 })}${F('eu', 'Bill and supporting papers', { t: 'file', many: 1, w: 1 })}</div><div class="box" id="calc"></div>`,
      live() { $('#esb').style.display = V('es') === 'new' ? '' : 'none'; const v = val(), c = L.bill(A(), v), l = t.old ? { late: 0 } : L.ld(a, v.value, V('ew')); $('#ldh').textContent = l.late ? `${pl(l.late, 'day')} late: ${l.pct}% = ${inr(l.amt)}` : L.endDate(a) && !t.old ? 'Within the completion date' : 'Enter if any'; $('#calc').innerHTML = `<div class="row sp"><span>Value before GST</span><b class="num">${inr(c.base)}</b></div><div class="row sp"><span>GST</span><b class="num">${inr(c.gst)}</b></div><div class="row sp"><span>Deductions</span><b class="num">−${inr(c.deds)}</b></div><div class="row sp" style="font-size:22px"><b>Net payable</b><b class="num">${inr(c.net)}</b></div>${v.value > left ? `<b class="bad">Over the balance by ${inr(v.value - left)}</b>` : ''}`; },
      async save() { const v = val(), c = L.bill(A(), v), no = V('en'), l = t.old ? {} : L.ld(a, v.value, V('ew')); if (v.value <= 0) bad('Work value must be more than zero.'); if (v.value > left) bad(`Only ${inr(left)} is left to bill for your division.`); if (c.net < 0) bad('Deductions are more than the bill.'); if (S.bills.some(x => x.id !== id && x.tid === t.id && x.no.toLowerCase() === no.toLowerCase())) bad('This bill number is already entered for this agreement.');
        const ws = V('es') === 'new' ? V('esn') : V('es'); if (!ws) bad('Type the workshop name.');
        if (V('ew') < V('ef')) bad('Period of work ends before it starts.');
        const tot = a.di && Object.keys(a.alloc).length === 1 ? L.used(S.bills, t.id, dv, id) + v.value : 0;
        if (tot > a.di + .5 && !cfm(`Total billing becomes ${inr(tot)}, more than the ${colName('di')} of ${inr(a.di)}. Press Submit again to continue.`)) return bad(cfm.m);
        if (l.amt && v.ld < l.amt && !cfm(`Late work deduction is less than the ${inr(l.amt)} worked out from the agreement. Press Submit again to continue.`)) return bad(cfm.m);
        const o = { tid: t.id, div: dv, no, date: V('ed2'), type: V('et'), value: v.value, ref: V('em'), workFrom: V('ef'), workTo: V('ew'), je: V('ej'), ws, gstRate: N('eg'), rates: { tds: v.tds, gtds: v.gtds, cess: v.cess, sd: v.sd }, ...c, status: subU() ? 'Prepared' : 'Submitted' }, up = await upload($('#eu'), place('Bills', t, { no, date: V('ed2') })); await put('bills', id || uid('v'), x => { if (x.status && !['Returned', 'Prepared'].includes(x.status)) bad('This bill has already been submitted.'); Object.assign(x, o); x.files = [...(x.files || []), ...up]; log(x, subU() ? (id ? 'Corrected and sent to division' : 'Prepared and sent to division') : id ? 'Corrected and submitted' : 'Submitted to accounts'); }); return { say: subU() ? 'Bill sent to division' : 'Bill sent to accounts', go: `t-${t.id}-run` }; } };
  },
  viewbill({ id }) {
    const b = S.bills.find(x => x.id === id), t = TT(b.tid), n = { tds: 'Income tax TDS', gtds: 'GST TDS', cess: 'Labour cess', sd: 'Security deposit', ld: 'Late work deduction', other: 'Other recovery' }, D = `data-id="${esc(id)}"`;
    return { title: `Bill ${esc(b.no)}`, note: `${esc(t ? win(t) : '')}, ${esc(divName(b.div))}`, extra: (canDel(b) ? btn('delbill', 'Delete', 'd', D) : '') + (is('accounts') && b.status === 'Submitted' ? btn('backbill', 'Return to division', 'd', D) + btn('passbill', 'Pass bill', 'p', D) : is('accounts') && b.status === 'Passed' ? btn('paybill', 'Enter payment', 'p', D) : S.me.role === 'division' && !subU() && b.status === 'Prepared' ? btn('backbill', 'Return for correction', 'd', D) + btn('bill', 'Correct', '', D) + btn('fwdbill', 'Send to accounts', 'p', D) : canBill() && (b.status === 'Returned' || (subU() && b.status === 'Prepared')) ? btn('bill', 'Correct bill', 'p', D) : ''),
      body: `<dl><div><dt>Status</dt><dd class="${STC[b.status]}">${b.status}</dd></div><div><dt>Bill date</dt><dd>${dt(b.date)}</dd></div><div><dt>${esc(colName('sap1'))}</dt><dd>${esc(t?.agr?.sap1 || 'Not given')}</dd></div><div><dt>${esc(colName('sap2'))}</dt><dd>${esc(t?.agr?.sap2 || 'Not given')}</dd></div><div><dt>Reference</dt><dd>${esc(b.ref)}</dd></div><div><dt>Period of work</dt><dd>${period(b.workFrom, b.workTo)}</dd></div><div><dt>JE</dt><dd>${esc(b.je || 'Not entered')}</dd></div><div><dt>Workshop</dt><dd>${esc(b.ws || 'Not entered')}</dd></div>${b.pay ? `<div><dt>Payment</dt><dd>${esc(b.pay.ref)}, ${dt(b.pay.date)}</dd></div>` : ''}<div><dt>Papers</dt><dd>${files(b.files)}</dd></div></dl>${b.status === 'Returned' ? `<div class="box"><b class="bad">Returned.</b> ${esc(b.back)}</div>` : ''}<table><tbody><tr><td>Value before GST</td><td class="r num">${inr(b.base)}</td></tr><tr><td>GST</td><td class="r num">${inr(b.gst)}</td></tr>${Object.entries(b.ded).filter(x => x[1]).map(([k, v]) => `<tr><td>${n[k]}${b.rates[k] ? ` (${esc(b.rates[k])}%)` : ''}</td><td class="r num">−${inr(v)}</td></tr>`).join('')}<tr><td><b>Net payable</b></td><td class="r num"><b>${inr(b.net)}</b></td></tr></tbody></table><p class="soft sm">${(b.log || []).map(l => `${esc(l.what)}, ${esc(l.by)}, ${when(l.at)}`).join('<br>')}</p>` };
  },
  chart() {
    const x = dashRows(), o = (k, l, all, a) => F(k, l, { opts: [['', all], ...a] }), dv = is('division');
    return { title: `<span>Charts and one pager</span>${btn('shut', 'Close ✕', 's')}`, wide: 2, body: `<div class="chf">${F('ch_by', 'Chart', { opts: Object.entries(CH).filter(([k]) => !dv || k !== 'div'), v: S.chBy || (dv ? 'ws' : 'div') })}${F('ch_m', 'Show', { opts: [['v', 'Value: paid, billed, balance'], ['n', 'Number of agreements']] })}${dv ? '' : o('ch_d', 'Division', 'All divisions', S.divs.map(d => [d.id, d.name]))}${o('ch_y', 'Financial year', 'All years', years(x).map(([y]) => [y, y]))}${o('ch_t', 'Work type', 'All work types', [...L.WT.slice(0, 5), ['car', 'Carriage (all)'], ...L.WT.slice(5)])}${o('ch_w', 'Workshop', 'Any workshop', shopsBy(x).map(([w]) => [w, w]))}</div><div class="row">${SV ? btn('chone', 'One pager (PDF)', 'p') + btn('chpr', 'Print chart / PDF') : ''}${dl ? btn('chxl', 'Excel') : ''}</div><div id="cho"></div>`,
      live() { const C = chNow(); S.chBy = C.f.by; $('#cho').innerHTML = C.x.length ? `<div class="chh"><h3>${esc(C.title)}</h3><p class="soft sm">${esc(C.sub)}</p></div>${chBody(C, 400)}<div class="scroll rep">${tableHTML(chTable(C))}</div>` : '<p class="soft">Nothing matches these choices.</p>'; } };
  },
  upbills: () => ({ title: 'Upload old bills and payments', ok: 'Check the file', note: 'Choose the SAP export as it is, or the filled app format. Nothing is saved until you see the result and confirm.', extra: dl ? btn('upfmt', 'Download format') : '', body: F('ub_file', 'SAP export or filled Excel', { t: 'file', req: 1 }),
    async save() { const f = $('#ub_file').files[0]; if (!f) bad('Choose the Excel file.'); const l = await readBulk(f); if (!l.length) bad('No bill is filled in this file. Fill the bill number and work value.'); if (l.length > 2000) bad('Upload up to 2,000 bills at a time.'); S.ub = checkBulk(l); return { next: ['upok', {}] }; } }),
  upok() {
    const m = S.ub; if (!m) return null; const g = k => m.filter(x => x.st === k), go = [...g('new'), ...g('pay')], N = { new: ['ok', 'New bill'], pay: ['ok', 'Payment update'], same: ['', 'Already there'], bad: ['bad', 'Not saved'] }, vis = [...go, ...g('bad'), ...g('same')].slice(0, 400), ms = missAgr(m);
    return { title: `${pl(m.length, 'bill')} read`, wide: 1, ok: go.length ? `Save ${pl(go.length, 'bill')}` : '', note: `<b class="ok">${g('new').length} new</b>, work value ${inr(g('new').reduce((s, x) => s + x.value, 0))}. ${pl(g('pay').length, 'payment update')}. ${g('same').length} already there.${g('bad').length ? ` <b class="bad">${pl(g('bad').length, 'line')} cannot be saved.</b> Correct them and upload the same file again. Saved bills are not added twice.` : ''}${ms.length ? `<br><b>${pl(ms.length, 'agreement')} not in the app.</b> Download the list, fill the tender number, agreement number, date, amounts and name of work, then add it under Upload, Previous tenders. After that upload this same file again.` : ''}`, extra: (ms.length && dl && can() ? btn('upmiss', 'Agreements to add', '') : '') + (g('bad').length && dl ? btn('upbad', 'Download mistakes', '') : ''),
      body: `<div class="pv"><table><thead><tr><th>Excel line</th><th>Result</th><th>Bill</th><th>Agreement</th><th class="r">Work value</th><th class="r">Net payable</th><th>Status</th></tr></thead><tbody>${vis.map(x => `<tr><td class="num">${x.line}</td><td><span class="tag ${N[x.st][0]}">${N[x.st][1]}</span>${x.er.length ? `<br><span class="bad sm">${esc(x.er.join('; '))}</span>` : ''}${x.nt ? `<br><span class="wn sm">Please check: ${esc(x.nt)}</span>` : ''}</td><td>${esc(x.no || '')}</td><td>${x.t ? `${esc(x.t.agr.no)}<br><span class="soft">${esc(win(x.t))}</span>` : `<span class="soft">${esc(x.firm || '')}${x.miss ? `<br>DI ${esc(x.miss.di)}, PO ${esc(x.miss.po)}` : ''}</span>`}</td><td class="r num">${inr(x.value || 0)}</td><td class="r num">${inr(x.net || 0)}</td><td>${x.to || ''}</td></tr>`).join('')}</tbody></table></div>`,
      async save() { const rows = go.map(x => x.b), k = uid('u'); $('#go').textContent = 'Saving…'; let r; if (SV) { try { r = await SV.bulk(rows, k); } catch (e) { S.ub = null; throw e; } } else { for (const b of rows) await put('bills', b.id, y => { if (y.no) { y.status = b.status; if (b.pay) y.pay = b.pay; log(y, b.status + ', from Excel upload'); } else { Object.assign(y, b, { div: is('division') ? S.me.div : TT(b.tid).divs[0], batch: k, files: [] }); log(y, 'Added from Excel upload as ' + b.status); } }); r = { added: g('new').length, changed: g('pay').length }; } S.ub = null; render(); return { say: `${pl(r.added, 'bill')} added, ${pl(r.changed, 'payment')} updated` }; } };
  },
  upundo: ({ k }) => { const z = S.bills.filter(b => b.batch === k); return confirmF('Take back this upload?', `${pl(z.length, 'bill')} added by this upload will be deleted, work value ${inr(z.reduce((s, b) => s + b.value, 0))}. The tenders stay. This cannot be undone.`, 'Delete these bills', async () => { if (SV) await SV.unbulk(k); else for (const b of z) { if (db) await db.doc('bills/' + b.id).delete(); S.bills = S.bills.filter(x => x !== b); } render(); return { say: `${pl(z.length, 'bill')} deleted` }; }, 1); },
  upcopy() {
    const ts = agrs().filter(canCopy), has = t => (t.agr.files || []).some(f => f.id), st = { key: '', fs: [] };
    const guess = n => { const g = n.replace(/\.[^.]+$/, ''), d = (g.match(/\d{10,}/g) || []), a = ts.filter(t => d.some(x => L.key(t.agr.no).includes(x) || t.agr.sap1 === x || t.agr.sap2 === x)); if (a.length === 1) return a[0]; const k = parseInt(g.replace(/^[^\d]+/, '')), y = (g.match(/20\d\d-\d\d/) || [])[0], b = ts.filter(t => parseInt(t.agr.no) === k && (!y || t.agr.no.includes(y))), c = b.filter(t => !has(t)); return d.length ? null : b.length === 1 ? b[0] : c.length === 1 ? c[0] : null; };
    return { title: 'Upload agreement copies', wide: 1, ok: 'Upload', note: 'Choose many PDF files together. Check the agreement shown for each file before uploading.', body: `${F('uc_file', 'Signed agreements', { t: 'file', many: 1, req: 1, h: 'PDF or image, up to 32 MB each' })}<div id="uc_l"></div><p id="prog" role="status"></p>`,
      live() { const fs = [...$('#uc_file').files], key = fs.map(f => f.name + f.size).join(); if (key === st.key) return; st.key = key; st.fs = fs; const op = g => `<option value="">Do not upload</option>${ts.map(t => `<option value="${esc(t.id)}" ${g === t ? 'selected' : ''}>${esc(t.agr.no)}, ${esc(win(t))}${has(t) ? ' (has a copy)' : ''}</option>`).join('')}`; $('#uc_l').innerHTML = fs.length ? `<div class="list">${fs.map((f, i) => { const g = guess(f.name); return `<div class="item ucr"><span><b>${esc(f.name)}</b> <span class="soft sm">${mb(f.size)}</span>${f.size > 33554432 ? '<br><span class="bad sm">Over 32 MB</span>' : g ? '' : '<br><span class="wn sm">Agreement not found from the name. Please choose.</span>'}</span><select id="uc${i}" aria-label="Agreement for ${esc(f.name)}">${op(f.size > 33554432 ? null : g)}</select></div>`; }).join('')}</div>` : ''; },
      async save() { const go = st.fs.map((f, i) => [f, V('uc' + i)]).filter(x => x[1] && x[0].size <= 33554432); if (!go.length) bad('Choose the agreement for at least one file.'); let n = 0; for (const [f, id] of go) { const e = $('#prog'); if (!e) break; e.textContent = `Uploading ${n + 1} of ${go.length}: ${f.name}`; const t = TT(id), u = await upOne(f, place('Agreements', t)); await T(id, `Agreement copy uploaded: ${f.name}`, x => { x.agr.files = [...(x.agr.files || []), u]; }); n++; } return { say: `${pl(n, 'agreement copy').replace('copys', 'copies')} uploaded` }; } };
  },
  dlist({ i }) {
    if (i !== 'back') { if (!DL[i]) return null; S.dl = listOf(DL[i]); S.dlq = ''; }
    return { title: `<span>${esc(S.dl.title)}</span>${btn('shut', 'Close ✕', 's')}`, wide: 2, body: `<div class="dlb"><input id="dlq" type="search" value="${esc(S.dlq || '')}" placeholder="Search: tender, agreement, firm, work…" aria-label="Search this list" autocomplete="off"><span class="soft" id="dln" role="status"></span>${dl ? btn('dlxl', 'Excel', 's p') : ''}${SV ? btn('dlprn', 'Print', 's') : ''}</div><div class="scroll rep" id="dlt"></div>`,
      live() { const R = listNow(); S.dlq = $('#dlq').value; $('#dln').textContent = pl(R.rows.length, 'record'); $('#dlt').innerHTML = R.rows.length ? tableHTML(R) : '<p class="soft">Nothing matches this search.</p>'; } };
  },
  card({ id, l }) { const t = TT(id); return { title: esc(t.agr.no), wide: 1, body: cardHTML(t), extra: (l ? btn('dlist', 'Back to list', '', 'data-i="back"') : '') + (canWs(t) ? btn('setws', 'Work type, workshop', '', `data-id="${esc(id)}"`) : '') + (SV ? btn('prncard', 'Print or PDF', '', `data-id="${esc(id)}"`) : '') + `<a class="btn" href="${link(t, 'agr')}">Open full file</a>` + (canBill() && L.stage(t) === 'run' ? btn('bill', 'Enter bill', 'p', `data-tid="${esc(id)}"`) : '') }; },
  wuser({ id }) {
    const u = id ? S.users.find(x => x.id === id) : { active: true, desig: 'Junior Engineer', div: S.me.div }, sc = u.scope || { ws: [], all: true, firms: [], bill: true }, ag = divAgr(u.div), ks = [...new Set([...knownIn(u.div), ...sc.ws.filter(w => w !== '*')])].sort(), st = { key: null, d: u.desig }, own = u.desig && !POSTS.includes(u.desig);
    const whole = () => V('wsee') === 'd', pick = () => whole() ? ks : ks.filter((w, i) => V('wx' + i)), firmsFor = () => { const w = pick(), all = whole() || V('wall'), m = new Map(); for (const t of ag) { const g = wsGroup(t); if (g === ALLW ? all : shopRaw(t).some(x => w.includes(x))) m.set(L.firm(win(t)), win(t)); } return [...m].sort((a, b) => a[0].localeCompare(b[0])); };
    return { title: id ? 'Edit user ID' : 'Create user ID', ok: id ? 'Save' : 'Create ID', ask: id ? () => u.active && V('wua') === 'n' : 0, extra: SV && id ? btn('resetpw', 'Set new password', '', `data-id="${esc(id)}"`) : '', note: esc(divName(u.div)),
      body: `<div class="fs">${F('wun', 'Name', { v: u.name, req: 1 })}${F('wud', 'Designation', { v: own ? '*' : u.desig, opts: [...POSTS.map(x => [x, x]), ['*', 'Other, type it']] })}${F('wudo', 'Type the designation', { v: own ? u.desig : '' })}${F('wul', 'User ID', { v: u.login, req: 1, h: 'Small letters, digits, dot, dash. For example je.mau or clerk.azm' })}${SV && !id ? pwField() : ''}${F('wub', 'Rights', { v: sc.bill ? 'y' : 'n', opts: [['y', 'See agreements and enter bills'], ['n', 'Only see']] })}${id ? F('wua', 'Status', { v: u.active ? 'y' : 'n', opts: [['y', 'Active'], ['n', 'Stopped']] }) : ''}</div>
        ${F('wsee', 'Can see', { v: sc.ws.includes('*') ? 'd' : 'w', opts: [['w', 'Only chosen workshops'], ['d', 'Whole division, all workshops']] })}<div id="wsb"><b>Workshops</b>${ks.length ? ks.map((w, i) => `<label class="chk"><input type="checkbox" id="wx${i}" ${sc.ws.includes(w) ? 'checked' : ''}>${esc(w)}</label>`).join('') : '<p class="wn">No workshop is known yet. First set the workshop of the agreements, under Tenders.</p>'}<label class="chk"><input type="checkbox" id="wall" ${sc.all ? 'checked' : ''}><span>Also agreements of <b>All workshops</b><br><small class="soft">Such as oil and carriage work for the whole division</small></span></label></div>
        <div><b>Firms</b><label class="chk"><input type="checkbox" id="wfa" ${sc.firms?.length ? '' : 'checked'}><span><b>All firms</b><br><small class="soft">New firms are included by themselves. Untick to choose particular firms.</small></span></label><div id="wfl"></div></div>`,
      live() { const dg = V('wud'); if (dg !== st.d) { st.d = dg; if (!id) $('#wsee').value = POSTS.indexOf(dg) < 2 && dg !== '*' ? 'w' : 'd'; } $('#wudo').closest('.f').hidden = dg !== '*'; $('#wsb').hidden = whole(); const fs = firmsFor(), key = fs.map(f => f[0]).join('|'); $('#wfl').hidden = V('wfa'); if (key === st.key) return; const now = st.key == null ? new Set(sc.firms || []) : new Set([...document.querySelectorAll('[data-wf]')].filter(e => e.checked).map(e => e.dataset.wf)); st.key = key; $('#wfl').innerHTML = fs.map(([f, n], i) => `<label class="chk"><input type="checkbox" id="wf${i}" data-wf="${esc(f)}" ${now.has(f) ? 'checked' : ''}>${esc(n)}</label>`).join('') || '<p class="soft">Choose a workshop first.</p>'; },
      async save() {
        const ws = whole() ? ['*', ...ks] : pick(), desig = V('wud') === '*' ? V('wudo') : V('wud'), fa = V('wfa'), firms = fa ? [] : [...document.querySelectorAll('[data-wf]')].filter(e => e.checked).map(e => e.dataset.wf), login = V('wul').toLowerCase(); if (!desig) bad('Type the designation.'); if (!ws.length) bad('Choose at least one workshop.'); if (!fa && !firms.length) bad('Choose the firms, or tick All firms.'); if (!/^[a-z0-9._-]{3,30}$/.test(login)) bad('User ID must be 3 to 30 small letters, digits, dot, dash or underscore.'); if (id && login !== u.login) bad('A user ID cannot be renamed. Stop this one and create a new one.');
        const o = { name: V('wun'), desig, scope: { ws, all: whole() || V('wall'), firms, bill: V('wub') === 'y' } }; if (SV) { syncWs.off = 0; await syncWs(); if (syncWs.off) bad('Run workshop-users.sql in Supabase first. ' + syncWs.err); }
        if (SV && !id) { const p = V('up'); pwOk(p); await SV.admin({ action: 'create', ...o, login, role: 'division', div: u.div, password: p }); if (!S.users.find(x => x.login === login)?.scope?.ws?.length) bad('This ID has no limit set. Ask the administrator to stop it now, then deploy the new tb-admin function in Supabase.'); return { next: ['handover', { login, pw: p }] }; }
        await put('users', id || uid('u'), x => { Object.assign(x, o, { login, role: 'division', div: u.div, active: id ? V('wua') === 'y' : true }); }); render(); return { say: 'Saved' };
      } };
  },
  setws({ id, n }) {
    const t = TT(id), set = shopSet(t), cur = set || (wsGroup(t) === ALLW ? ['*'] : shopRaw(t)), ks = [...new Set([...t.divs.flatMap(knownIn), ...cur.filter(w => w !== '*')])].sort();
    return { title: 'Work type and workshop', ok: 'Save', note: `<b>${esc(t.agr.no)}</b><br>${esc(t.title)}`, body: `${F('wst', 'Work type', { v: wtOf(t), opts: L.WT })}<div><b>Workshop</b><label class="chk"><input type="checkbox" id="wsa" ${cur.includes('*') ? 'checked' : ''}><span><b>All workshops</b><br><small class="soft">Untick to choose particular workshops</small></span></label><div id="wsk">${ks.map((w, i) => `<label class="chk"><input type="checkbox" id="ws${i}" ${cur.includes(w) ? 'checked' : ''}>${esc(w)}</label>`).join('')}</div></div>${F('wsn', 'Another workshop name', { h: 'Only if it is not in the list' })}`,
      live() { const a = V('wsa'); $('#wsk').hidden = a; $('#wsn').closest('.f').hidden = a; },
      async save() { const x = V('wsn').replace(/\s+/g, ' ').trim().slice(0, 40), same = ks.find(k => k.toLowerCase() === x.toLowerCase()), w = V('wsa') ? ['*'] : [...new Set([...ks.filter((k, i) => V('ws' + i)), ...(x ? [same || x[0].toUpperCase() + x.slice(1)] : [])])]; if (!w.length) bad('Choose a workshop, or All workshops.');
        const k = V('wst'), wt = t.agr.wt || k !== wtOf(t) ? k : ''; await T(id, `Workshop set: ${w[0] === '*' ? ALLW : w.join(', ')}${wt ? '. Work type: ' + wtName(wt) : ''}`, y => { y.agr.ws = w; if (wt) y.agr.wt = wt; }); known = null; render(); if ((TT(id).agr.ws || []).join() !== w.join() || wtOf(TT(id)) !== k) bad('Not saved. Run workshop-name.sql in Supabase.'); if (n && agrs().some(wsAsk)) { say('Saved'); return { next: ['wsask', {}] }; } return { say: 'Saved' }; } };
  },
  wsask() { const x = agrs().filter(t => wsAsk(t) && canWs(t)); return { title: 'Agreements without a workshop name', note: 'The name of work does not say which workshop. Until you choose, they are counted under All workshops.', body: `<div class="list">${x.map(t => `<div class="item"><span><b>${esc(t.agr.no)}</b><br><span class="soft sm">${esc(t.title)}</span></span>${btn('setws', 'Choose', 's p', `data-id="${esc(t.id)}" data-n="1"`)}</div>`).join('') || '<p>Every agreement has its workshop.</p>'}</div>` }; },
  addcopy({ id, l }) { const t = TT(id); return { title: 'Upload agreement copy', note: esc(t.agr.no), ok: 'Upload', body: F('cp', 'Signed agreement or GeM contract', { t: 'file', many: 1, req: 1, h: 'PDF or image, up to 32 MB each' }),
    async save() { const up = await upload($('#cp'), place('Agreements', t)); await T(id, `Agreement copy uploaded: ${up.map(f => f.name).join(', ')}`, x => { x.agr.files = [...(x.agr.files || []), ...up]; }); if (l) return { say: 'Copy uploaded' }; say('Copy uploaded'); return { next: ['card', { id }] }; } }; },
  delbill({ id }) {
    const b = S.bills.find(x => x.id === id), t = TT(b.tid), done = ['Passed', 'Paid'].includes(b.status);
    return reason(`Delete bill ${esc(b.no)}?`, `${esc(t ? win(t) : '')}, work value ${inr(b.value)}, net payable ${inr(b.net)}. ${done ? `<b class="bad">This bill is already ${b.status.toLowerCase()}.</b> ` : ''}It cannot be brought back. The amount returns to the balance, and the deletion stays in the tender’s file history.`, 'Delete bill', async w => {
      if (w.length < 3) bad('Write the reason.');
      if (SV) await SV.delbill(id, w); else { if (db) await db.doc('bills/' + id).delete(); await T(b.tid, `Bill ${b.no} deleted (${b.status}, work value ${b.value}, net ${b.net}): ${w}`, () => { }); }
      S.bills = S.bills.filter(x => x.id !== id); render(); return { say: `Bill ${b.no} deleted` };
    }, 1);
  },
  fwdbill: ({ id }) => confirmF('Send this bill to accounts?', `Net payable ${inr(S.bills.find(b => b.id === id).net)}. You have checked the measurement and the papers.`, 'Send to accounts', async () => { await put('bills', id, b => { b.status = 'Submitted'; log(b, 'Checked by division, submitted to accounts'); }); return { say: 'Bill sent to accounts' }; }),
  backbill: ({ id }) => reason(S.me.role === 'division' ? 'Return bill for correction' : 'Return bill to division', '', 'Return bill', async w => { await put('bills', id, b => { b.status = 'Returned'; b.back = w; log(b, 'Returned: ' + w); }); return { say: 'Bill returned' }; }, 1, 0),
  passbill: ({ id }) => confirmF('Pass this bill?', `Net payable ${inr(S.bills.find(b => b.id === id).net)}.`, 'Pass bill', async () => { await put('bills', id, b => { b.status = 'Passed'; log(b, 'Passed for payment'); }); return { say: 'Bill passed' }; }),
  paybill: ({ id }) => ({ title: 'Enter payment', note: `Net payable ${inr(S.bills.find(b => b.id === id).net)}`, ok: 'Mark as paid', body: `<div class="fs">${F('yr', 'Voucher or UTR number', { req: 1 })}${F('yd', 'Paid on', { t: 'date', v: today(), req: 1 })}</div>`, async save() { const p = { ref: V('yr'), date: V('yd') }; await put('bills', id, b => { b.status = 'Paid'; b.pay = p; log(b, 'Payment entered: ' + p.ref); }); return { say: 'Bill marked paid' }; } }),
  getapp() {
    if (matchMedia('(display-mode: standalone)').matches) return { title: 'Tender Babu app', note: 'You are already using the installed app. It always opens the newest version.' };
    return { title: 'Download Tender Babu', note: 'It gets its own icon and window, and always opens the newest version.', extra: ask ? btn('install', 'Install now', 'p') : '', body: `<div class="list">${[['Windows computer', 'In Chrome or Edge, press the install icon at the right end of the address bar. In Chrome you can also use the three dots, Cast, save and share, then Install page as app.'], ['Android phone', 'In Chrome, press the three dots, then Add to Home screen, then Install.'], ['iPhone or iPad', 'In Safari, press Share, then Add to Home Screen.']].map(([a, b]) => `<div class="item" style="grid-template-columns:1fr"><b>${a}</b><span class="soft">${b}</span></div>`).join('')}</div>` };
  },
  drive: () => ({ title: 'Connect Google Drive', ok: 'Connect', note: 'Do this once, on a computer. Use a separate office Google account, not a personal one.', body: `<ol class="steps"><li>Press the button to copy the script. ${btn('drvcopy', 'Copy script', 's p')}</li><li>Log in to the office Google account and open <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener">script.google.com</a>. Remove what is there, paste the script and save.</li><li>Choose <b>start</b> at the top and press <b>Run</b>. Allow what Google asks. If it says the app is not verified, press Advanced, then Go to the project. It is your own script.</li><li>Press <b>Deploy</b>, then <b>New deployment</b>, type <b>Web app</b>. Execute as: <b>Me</b>. Who has access: <b>Anyone</b>. Press Deploy and copy the web app address.</li></ol>${F('gurl', 'Web app address', { req: 1, w: 1, h: 'It ends with /exec' })}`,
    async save() { const r = await SV.gd({ action: 'connect', url: V('gurl') }); await SV.load(); render(); return { say: r.daily ? 'Google Drive is connected' : 'Connected. Now choose start in the script and press Run, or the daily check will not work.' }; } }),
  drvset() { const d = drv(); return { title: 'Google Drive settings', ok: 'Save settings', ask: () => (V('go2') === 'trash' && d.mode !== 'trash') || (V('gh') === 'n' && d.hold) || N('gm') < d.months, extra: btn('drvoff', 'Disconnect', 'd'), body: `<div class="fs">${F('gm', 'Months after award', { t: 'number', v: d.months, req: 1, h: 'For bidder papers. Tenders not yet decided are never touched.' })}${F('go2', 'Then bidder papers', { v: d.mode, opts: [['archive', 'Move to Archive folder'], ['trash', 'Delete (30 days in trash)']] })}${F('gh', 'When Drive is 90% full', { v: d.hold ? 'y' : 'n', w: 1, opts: [['n', 'Delete the oldest year of completed agreements, after 30 days’ notice'], ['y', 'Never delete agreements']] })}</div>`, async save() { await SV.gd({ action: 'set', months: N('gm'), mode: V('go2'), hold: V('gh') === 'y' }); await SV.load(); render(); return { say: 'Settings saved' }; } }; },
  drvhold: () => confirmF('Do not delete agreements?', 'Agreement copies will always stay. When Google Drive is full, new papers will be saved in Supabase until you add space.', 'Do not delete', async () => { await SV.gd({ action: 'set', hold: true }); await SV.load(); render(); return { say: 'Agreements will stay' }; }),
  drvoff: () => confirmF('Disconnect Google Drive?', 'New papers will be saved in Supabase. Papers already in Drive stay there, but cannot be opened from the app until you connect the same Google account again.', 'Disconnect', async () => { await SV.gd({ action: 'off' }); await SV.load(); render(); return { say: 'Google Drive disconnected' }; }, 1),
  drvmove() { const l = S.sup; if (!l.length) return { title: 'Nothing to move', note: 'No agreement, bill or tender on the register uses the papers that are left in Supabase.' }; return { title: 'Move older papers to Google Drive', ok: 'Move', note: `${pl(l.length, 'paper')} will move from Supabase. Each one is removed from Supabase only after Drive has the full file. Keep this page open.`, body: '<p id="prog" role="status"></p>', async save() { let n = 0, big = 0; const no = []; for (const f of l) { const e = $('#prog'); if (!e) break; e.textContent = `Moving ${n + big + no.length + 1} of ${l.length}: ${f.name}`; try { (await SV.gd({ action: 'move', id: f.id, name: [f.pre, f.name].filter(Boolean).join(' - '), folder: f.folder })).skip ? big++ : n++; } catch (x) { no.push(x.message); if (no.length > 4) break; } } await SV.load(); render(); if (no.length) bad(`${pl(n, 'paper')} moved, ${no.length} not moved. ${no[0]}`); return { say: `${pl(n, 'paper')} moved${big ? `. ${pl(big, 'paper')} over 25 MB stay in Supabase` : ''}` }; } }; },
  cols: () => ({ title: 'Column names', ok: 'Save names', note: 'These headings show in Running tenders and on each agreement.', body: `<div class="fs">${Object.keys(COL).map(k => F('c_' + k, esc(COL[k]), { v: colName(k), req: 1 })).join('')}</div>`, async save() { const o = {}; for (const k in COL) o[k] = V('c_' + k); await put('cfg', 'cols', x => { Object.assign(x, o); }); return { say: 'Column names saved' }; } }),
  old({ id, m }) {
    const aw = m === 'award';
    if (!id && !S.divs.length) return { title: 'Add a division first', note: is('admin') && S.me.role === 'admin' ? 'Open Users and press Add division.' : 'Ask the administrator to add your division.' };
    const t = id ? TT(id) : { old: true, divs: [is('division') ? S.me.div : ''] }, a = t.agr || {}, C = k => esc(colName(k)), full = t.old;
    return { title: id ? (aw ? 'Edit awarded tender' : 'Edit running tender') : 'Add previous tender', ok: 'Save', note: id ? `${esc(a.no)}` : 'For agreements made before you started using this app.' + (aw ? ' JE, GST and other bill details are entered in Bills.' : ''), extra: id && full && !S.bills.some(b => b.tid === id) ? btn('delold', 'Remove', 'd', `data-id="${esc(id)}"`) : '',
      body: `<div class="fs">${full ? `${F('o_no', C('no'), { v: t.no, req: 1 })}${F('o_agr', C('agr'), { v: a.no, req: 1 })}${F('o_date', C('date'), { t: 'date', v: a.date, req: 1 })}${F('o_div', 'Division', { v: t.divs[0], opts: S.divs.filter(d => !is('division') || d.id === S.me.div).map(d => [d.id, d.name]) })}${F('o_amount', C('amount') + ' (₹)', { t: 'number', v: a.amount, req: 1 })}` : ''}${F('o_di', C('di') + ' (₹)', { t: 'number', v: a.di || '' })}${full ? F('o_firm', C('firm'), { v: win(t), req: 1 }) : ''}${F('o_vendor', C('vendor'), { v: a.vendor })}${F('o_sap1', C('sap1'), { v: a.sap1 })}${F('o_sap2', C('sap2'), { v: a.sap2 })}${full ? F('o_work', C('work'), { t: 'area', v: t.title, req: 1, w: 1 }) : ''}
      ${aw ? '' : F('o_je', 'JE name', { v: a.je, list: jes() })}${full ? `${aw ? '' : F('o_gst', 'GST rate (%)', { t: 'number', v: a.gst ?? 18 }) + F('o_incl', 'Agreement amount is', { v: a.incl ? 'y' : 'n', opts: [['n', 'Without GST'], ['y', 'Including GST']] })}${F('o_file', 'Agreement or GeM contract', { t: 'file', many: 1, w: 1 })}` : ''}</div>`,
      async save() {
        const st = a.start || '', en = L.endDate(a) || '';
        const x = { di: N('o_di'), vendor: V('o_vendor'), sap1: V('o_sap1'), sap2: V('o_sap2'), je: aw ? a.je || '' : V('o_je') };
        if (!full) { await T(id, 'JE or codes updated', t => { Object.assign(t.agr, x); }); return { say: 'Saved' }; }
        const r = L.row({ no: V('o_no'), agr: V('o_agr'), date: V('o_date'), amount: V('o_amount'), firm: V('o_firm'), work: V('o_work'), ...x, start: st, end: en }), dv = V('o_div');
        if (!dv) bad('Choose the division.'); if (r.amount <= 0) bad('Agreement amount must be more than zero.');
        if (id && r.amount < L.used(S.bills, id)) bad('Amount is less than the bills already entered.'); if (id && dv !== t.divs[0] && S.bills.some(b => b.tid === id)) bad('Bills are entered, so the division cannot be changed.');
        if (S.tenders.some(y => y.id !== id && y.agr && L.key(y.agr.no) === L.key(r.agr))) bad('This agreement is already on the register.');
        const g = aw ? { gst: a.gst ?? 18, incl: !!a.incl, ldRate: a.ldRate || 0, ldMax: a.ldMax || 0 } : { gst: N('o_gst'), incl: V('o_incl') === 'y', ldRate: a.ldRate || 0, ldMax: a.ldMax || 0 }, up = await upload($('#o_file'), place('Agreements', { divs: [dv] }, { no: r.agr, date: r.date }));
        await putOld(id || oldId(r), r, dv, g, up, id ? 'Previous tender edited' : 'Previous tender added'); return { say: 'Previous tender saved' };
      } };
  },
  delold: ({ id }) => confirmF('Remove this previous tender?', `${esc(TT(id).agr.no)}. No bill is entered against it. This cannot be undone.`, 'Remove', async () => { if (S.bills.some(b => b.tid === id)) bad('A bill is entered against it.'); if (db) await db.doc('tenders/' + id).delete(); S.tenders = S.tenders.filter(t => t.id !== id); render(); return { say: 'Removed', go: 'bills' }; }, 1),
  imp: () => ({ title: 'Upload previous list', ok: 'Read the list', note: 'Use the same order as your list: tender no., agreement no., date, two amounts, firm, vendor code, PO number, DI number, name of work. Excel may add the JE name after that.', extra: dl ? btn('csv', 'Blank format', '', 'data-k="f"') : '',
    body: `${F('i_file', 'List file', { t: 'file', h: 'PDF, Excel or CSV. Scanned pages cannot be read.' })}${F('i_text', 'Or paste rows from Excel', { t: 'area', rows: 4 })}${F('i_div', 'Division for these tenders', { req: 1, v: is('division') ? S.me.div : '', opts: [...(is('division') || (S.me.role === 'admin' && !S.divs.length) ? [] : [['', 'Choose division']]), ...S.divs.filter(d => !is('division') || d.id === S.me.div).map(d => [d.id, d.name]), ...(S.me.role === 'admin' ? [['new', 'Add a new division']] : [])], h: S.divs.length || S.me.role === 'admin' ? '' : 'No division yet. Ask the administrator to add one.' })}<div class="fs" id="i_nw">${F('i_nn', 'New division name', { h: 'For example EWD Azamgarh' })}${F('i_nc', 'Circle', { h: 'For example EWSC(V)' })}</div><div class="fs">${F('i_gst', 'GST rate (%)', { t: 'number', v: 18, h: 'You can change it on each bill' })}${F('i_incl', 'Amounts in the list are', { opts: [['n', 'Without GST'], ['y', 'Including GST']] })}</div>`,
    live() { $('#i_nw').style.display = V('i_div') === 'new' ? '' : 'none'; },
    async save() { const f = $('#i_file').files[0], x = V('i_text'), nn = V('i_nn'), nc = V('i_nc'), dv = V('i_div'); if (dv === 'new' && !nn) bad('Type the new division name.'); if (dv === 'new' && S.divs.some(d => d.name.toLowerCase() === nn.toLowerCase())) bad('This division is already there. Choose it from the list.'); if (!f && !x) bad('Choose a file or paste the rows.'); const rows = f ? await readList(f) : L.parseRows(x.split(/\r?\n/).map(l => l.split('\t'))); if (!rows.length) bad('No tender could be read. Check that the list is in the attached format and is not a scanned picture.'); S.imp = { rows, dv, nn, nc, gst: N('i_gst'), incl: V('i_incl') === 'y' }; return { next: ['impok', {}] }; } }),
  impok() {
    const m = S.imp; if (!m) return null; const have = new Set(S.tenders.filter(t => t.agr).map(t => L.key(t.agr.no))), seen = new Set();
    m.rows.forEach(r => { const k = L.key(r.agr); r.dup = have.has(k) || seen.has(k); seen.add(k); });
    const ok = m.rows.filter(r => !r.err.length && !r.dup).length;
    return { title: `${pl(m.rows.length, 'agreement')} read`, note: `${ok} new for ${esc(m.dv === 'new' ? m.nn : divName(m.dv))}, total ${inr(m.rows.filter(r => !r.err.length && !r.dup).reduce((s, r) => s + r.amount, 0))}. Check the rows before adding.`, ok: ok ? `Add ${pl(ok, 'agreement')}` : '', body: `<div class="pv"><table><thead><tr><th>Add</th><th>${esc(colName('agr'))}</th><th class="r">${esc(colName('amount'))}</th><th>${esc(colName('firm'))}</th></tr></thead><tbody>${m.rows.map((r, i) => `<tr><td>${r.dup ? '<span class="tag">Already added</span>' : r.err.length ? `<span class="tag bad">Missing ${esc(r.err.join(', '))}</span>` : `<input type="checkbox" id="ix${i}" checked aria-label="Add ${esc(r.agr)}">`}</td><td>${esc(r.agr)}<br><span class="soft">${dt(r.date)}</span></td><td class="r num">${inr(r.amount)}</td><td>${esc(r.firm)}</td></tr>`).join('')}</tbody></table></div>`,
      async save() { const x = m.rows.filter((r, i) => V('ix' + i) === true); if (!x.length) bad('Select at least one row.'); if (m.dv === 'new') { const k = uid('d'); await put('divs', k, d => { Object.assign(d, { name: m.nn, circle: m.nc }); }); m.dv = k; } let n = 0; for (const r of x) { $('#go').textContent = `Adding ${++n} of ${x.length}`; await putOld(oldId(r), r, m.dv, { gst: m.gst, incl: m.incl, ldRate: 0, ldMax: 0 }, [], 'Added from previous list'); } S.imp = null; S.bt = S.tt = 'run'; clearF(); render(); return { say: `${pl(x.length, 'agreement')} added`, go: route().page === 'tenders' ? 'tenders' : 'bills' }; } };
  },
  clearsample: () => confirmF('Remove sample tenders?', `${pl(S.tenders.filter(isSample).length, 'made-up tender')} and their bills will be deleted. Your own tenders stay.`, 'Remove sample tenders', async () => { const ids = new Set(S.tenders.filter(isSample).map(t => t.id)); for (const b of S.bills.filter(b => ids.has(b.tid))) if (db) await db.doc('bills/' + b.id).delete(); for (const i of ids) if (db) await db.doc('tenders/' + i).delete(); S.bills = S.bills.filter(b => !ids.has(b.tid)); S.tenders = S.tenders.filter(t => !ids.has(t.id)); render(); return { say: 'Sample tenders removed' }; }, 1),
  user({ id }) {
    const u = id ? S.users.find(x => x.id === id) : { active: true };
    return { title: id ? 'Edit user' : 'Create user ID', ok: 'Save user', ask: id ? () => (u.active && V('ua') === 'n') || V('ur') !== u.role : 0, note: SV ? '' : 'Passwords work in the GitHub and Supabase version. This trial has none.', extra: SV && id ? btn('resetpw', 'Set new password', '', `data-id="${esc(id)}"`) : '', body: `<div class="fs">${F('un', 'Name', { v: u.name, req: 1 })}${F('ug', 'Designation', { v: u.desig, req: 1 })}${F('ul', 'User ID', { v: u.login, req: 1, h: 'Small letters, digits, dot, dash. For example ewd.azamgarh' })}${SV && !id ? pwField() : ''}${F('ur', 'Works as', { v: u.role || 'division', opts: Object.entries(L.ROLES) })}${F('ud', 'Division', { v: u.div, opts: [['', 'Not applicable'], ...S.divs.map(d => [d.id, d.name])], h: 'Needed for division users' })}${F('ua', 'Status', { v: u.active ? 'y' : 'n', opts: [['y', 'Active'], ['n', 'Stopped']] })}</div>`,
      async save() { const o = { name: V('un'), desig: V('ug'), login: V('ul').toLowerCase(), role: V('ur'), div: V('ur') === 'division' ? V('ud') : '', active: V('ua') === 'y' }; if (o.role === 'division' && !o.div) bad('Choose the division.'); if (S.users.some(x => x.id !== id && x.login === o.login)) bad('This user ID is taken.'); if (!/^[a-z0-9._-]{3,30}$/.test(o.login)) bad('User ID must be 3 to 30 small letters, digits, dot, dash or underscore.'); if (id === S.me.id && (!o.active || o.role !== 'admin')) bad('You cannot stop or change your own administrator ID.');
        if (SV && id && o.login !== u.login) bad('A user ID cannot be renamed. Stop this one and create a new one.');
        if (SV && !id) { const p = V('up'); pwOk(p); await SV.admin({ action: 'create', ...o, password: p }); return { next: ['handover', { login: o.login, pw: p }] }; } await put('users', id || uid('u'), x => { Object.assign(x, o); }); if (id === S.me.id) S.me = S.users.find(x => x.id === id); render(); return { say: SV ? 'User saved' : 'User saved. Choose them under Working as.' }; } };
  },
  mypw: ({ first }) => ({ title: first ? 'Choose your own password' : 'Change password', must: first, note: first ? 'The administrator gave you a temporary password. Change it to continue.' : '', ok: 'Save password', body: `${F('w0', first ? 'Temporary password' : 'Present password', { t: 'password', req: 1 })}${F('w1', 'New password', { t: 'password', req: 1, h: 'At least 8 characters, with a letter and a number' })}${F('w2', 'New password again', { t: 'password', req: 1 })}`,
    async save() { const a = $('#w1').value; pwOk(a); if (a !== $('#w2').value) bad('The two new passwords are not the same.'); if (a === $('#w0').value) bad('Choose a password different from the present one.'); await SV.password($('#w0').value, a); return { say: 'Password changed' }; } }),
  resetpw({ id }) { const u = S.users.find(x => x.id === id); return { title: 'Set new password', ask: 1, note: `${esc(u.name)}, user ID ${esc(u.login)}. They must change it when they next log in.`, ok: 'Set password', body: pwField(), async save() { const p = V('up'); pwOk(p); await SV.admin({ action: 'reset', id, password: p }); return { next: ['handover', { login: u.login, pw: p }] }; } }; },
  handover: ({ login, pw }) => ({ title: 'Give these to the user', note: 'The password is shown only now. The user must change it at first login.', body: `<div class="box" id="pp" style="font-size:18px">User ID: <b>${esc(login)}</b><br>Password: <b>${esc(pw)}</b></div>`, extra: btn('copy', 'Copy', 'p') }),
  div: () => ({ title: 'Add division', ok: 'Save division', body: `<div class="fs">${F('dn', 'Division name', { req: 1 })}${F('dc', 'Circle', { req: 1 })}</div>`, async save() { const o = { name: V('dn'), circle: V('dc') }; if (S.divs.some(d => d.name.toLowerCase() === o.name.toLowerCase())) bad('This division is already added.'); await put('divs', uid('d'), x => { Object.assign(x, o); }); return { say: 'Division saved' }; } }),
  clear: () => ({ title: 'Remove all tenders and bills?', danger: 1, ask: 1, ok: 'Remove everything', note: `${pl(S.tenders.length, 'tender')} and ${pl(S.bills.length, 'bill')} will be deleted for everyone. This cannot be undone.`, body: F('cx', 'Type REMOVE to continue', { req: 1 }), async save() { if (V('cx') !== 'REMOVE') bad('Type REMOVE in capital letters.'); for (const k of ['bills', 'tenders']) { for (const x of [...S[k]]) if (db) await db.doc(`${k}/${x.id}`).delete(); S[k] = []; } render(); return { say: 'Register is empty' }; } }),
  paper({ id, k }) { const t = TT(id), p = PAPER[k](t); return { title: p[0], body: `<div class="paper" id="pp">${p[1]}</div>`, extra: btn('copy', 'Copy', '') + (dl ? btn('savep', 'Download', 'p', `data-n="${esc(p[0])}"`) : '') }; },
};
const pwOk = p => { if (p.length < 8 || !/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) bad('Password needs at least 8 characters, with a letter and a number.'); };
const pwField = () => `<div class="f"><label for="up">Password</label><div class="pwr"><input id="up" type="text" autocomplete="off" required>${btn('genpw', 'Make one')}</div><small>At least 8 characters, with a letter and a number</small></div>`;
const foundOf = (t, b) => t.conds.filter(c => c.kind !== 'min' && !b.marks?.[c.id] && b.auto?.[c.id]?.r === 'found');
async function checkBidders(id) {
  const g = new Map(), skip = [], put9 = (n, f) => { n = L.clean(n.replace(/_/g, ' ')); if (!g.has(n)) g.set(n, []); g.get(n).push(f); }, okF = n => /\.(pdf|png|jpe?g|webp)$/i.test(n) && !/(^|\/)(\.|__MACOSX)/.test(n);
  const tell = m => { const e = $('#prog'); if (e) e.textContent = m; };
  for (const f of $('#bd_dir').files) { const p = f.webkitRelativePath.split('/'); if (!okF(f.name)) { if (!/^\.|\.db$|\.ini$/i.test(f.name)) skip.push(f.name); continue; } put9(p.length > 2 ? p[1] : p[0], f); }
  const loose = [];
  for (const f of $('#bd_files').files) {
    if (/\.zip$/i.test(f.name)) {
      tell(`Opening ${f.name}…`); let z; try { z = await (await lib('JSZip', 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js')).loadAsync(f); } catch (e) { if (e.user) throw e; bad(`${f.name} could not be opened.`); }
      const es = Object.values(z.files).filter(e => !e.dir && okF(e.name)), tops = new Set(es.map(e => e.name.includes('/') ? e.name.split('/')[0] : '')), many = tops.size > 1 && !tops.has('');
      for (const e of es) put9(many ? e.name.split('/')[0] : f.name.replace(/\.zip$/i, ''), new File([await e.async('blob')], e.name.split('/').pop(), { type: /\.pdf$/i.test(e.name) ? 'application/pdf' : /\.png$/i.test(e.name) ? 'image/png' : /\.webp$/i.test(e.name) ? 'image/webp' : 'image/jpeg' }));
    } else if (okF(f.name)) loose.push(f); else skip.push(f.name);
  }
  if (loose.length) { const n = V('bd_name'); if (!n) bad('Type the bidder name for these files.'); loose.forEach(f => put9(n, f)); }
  if (!g.size) bad('Choose the bidder documents first.');
  let bi = 0, unread = 0;
  for (const [name, fs] of g) {
    bi++; const docs = [], ups = [];
    for (let i = 0; i < fs.length; i++) { const at = `Bidder ${bi} of ${g.size}, ${name}: paper ${i + 1} of ${fs.length}`; tell(at); if (fs[i].size > 32 * 1048576) { skip.push(fs[i].name + ' (over 32 MB)'); continue; } const d = await readDoc(fs[i], m => tell(`${at}, ${m}`)); docs.push(d); unread += d.unread; ups.push(await upOne(fs[i], place('Bidder papers', TT(id), { firm: name }))); }
    const old = L.bidders(TT(id)).find(b => L.firm(b.name) === L.firm(name)), k = old?.id || uid('b'), missed = docs.some(d => d.unread), gst = Reader.gst(docs);
    await T(id, `${pl(ups.length, 'document')} of ${name} uploaded and checked`, t => {
      if (t.tech?.sent) bad('Evaluation is already with the committee.'); const b = (t.bidders ||= {})[k] ||= { id: k, n: Date.now(), name, marks: {}, files: [] };
      b.files = [...(b.files || []).filter(f => !ups.some(u => u.name === f.name)), ...ups]; if (gst && !b.gst) b.gst = gst; b.auto ||= {};
      for (const c of t.conds) { const r = Reader.check(c, docs, name, t.close); if (r.r === 'none' && missed) r.n = 'Not found. Some scanned pages could not be read'; b.auto[c.id] = JSON.parse(JSON.stringify(Reader.better(b.auto[c.id], r))); }
      if (!old || !b.emd) { const e = t.conds.find(c => Reader.kind(c) === 'emd'), a = e && b.auto[e.id]; b.emd = a?.r === 'found' ? 'Paid' : a?.r === 'look' ? 'Exempt' : 'Not paid'; }
    });
  }
  await ocrEnd(); return { say: `${pl(g.size, 'bidder')} checked.${unread ? ` ${pl(unread, 'page')} could not be read.` : ''}${skip.length ? ` Skipped: ${skip.slice(0, 3).join(', ')}` : ''}` };
}
const cfm = m => { const w = form.warned ||= new Set(), ok = w.has(m); w.add(m); cfm.m = m; return ok; };

const PAPER = {
  techp: t => ['Technical evaluation statement', `<h3>Technical evaluation statement</h3><p>${esc(t.no)} (${esc(t.portal)})<br>${esc(t.title)}<br>Estimated cost ${inr(t.estimate)}. Bids closed ${dt(t.close)}.</p><table><tr><th>Condition</th>${L.bidders(t).map(b => `<th>${esc(b.name)}</th>`).join('')}</tr>${t.conds.map(c => `<tr><td>${esc(c.text)}${c.clause ? ` (${esc(c.clause)})` : ''}</td>${L.bidders(t).map(b => `<td>${{ pass: 'Met', fail: 'Not met', clar: 'Clarification' }[L.mark(c, b)] || 'Not marked'}</td>`).join('')}</tr>`).join('')}<tr><th>Result</th>${L.bidders(t).map(b => `<th>${{ in: 'Qualified', out: 'Not qualified', open: 'Pending' }[L.verdict(t, b).state]}</th>`).join('')}</tr></table>${L.bidders(t).filter(b => L.verdict(t, b).state === 'out').map(b => `<p><b>${esc(b.name)}</b> is not qualified. ${L.verdict(t, b).fails.map(c => esc(ground(c, b))).join('; ')}.</p>`).join('')}<p><br>Signatures of committee members</p>`],
  finp: t => ['Comparative statement', `<h3>Comparative statement of prices</h3><p>${esc(t.no)} (${esc(t.portal)})<br>${esc(t.title)}<br>Estimated cost ${inr(t.estimate)}</p><table><tr><th>Rank</th><th>Bidder</th><th>Price</th><th>On estimate</th></tr>${L.ranking(t).map(x => `<tr><td>L${x.rank}</td><td>${esc(x.b.name)}</td><td>${inr(x.amt)}</td><td>${pct(x.diff)}</td></tr>`).join('')}</table>${t.fin?.rec ? `<p>Recommended for award: <b>${esc(t.bidders[t.fin.rec].name)}</b> at ${inr(t.fin.amount)}. ${esc(t.fin.note || '')}</p>` : ''}<p><br>Signatures of committee members</p>`],
  loap: t => ['Letter of award draft', `<p><b>DRAFT</b></p><p>Letter no. ${esc(t.award.no)}<br>Date ${dt(t.award.date)}</p><p>To,<br>M/s ${esc(win(t))}</p><p><b>Subject: Award of ${esc(t.title)}</b><br>Reference: ${esc(t.portal)} tender no. ${esc(t.no)}</p><p>Your offer against the above tender has been accepted at a contract price of ${inr(t.award.amount)}. The work or supply is to be completed within ${pl(t.period, 'day')} as per the tender conditions.</p><p>Please submit a performance guarantee of ${inr(Math.round(t.award.amount * t.award.pbgPct / 100))} (${esc(t.award.pbgPct)}%) and sign the agreement by ${dt(t.award.signBy)}.</p><p>Concerned division: ${t.divs.map(d => esc(divName(d))).join(', ')}</p><p><br>Signature and designation</p>`],
};
const csv = rows => '\ufeff' + rows.map(r => r.map(x => { let s = String(x ?? ''); if (/^[=+\-@]/.test(s) && isNaN(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; }).join(',')).join('\r\n');

// Papers open inside the app, in a second box, so nothing typed in the box below is lost.
const viewer = { z: 1 };
async function drawPaper() {
  const box = $('#vb'), me = viewer.run = {}, w = Math.max(280, box.clientWidth - 24) * viewer.z; box.innerHTML = '';
  if (viewer.img) { const i = new Image(); i.src = viewer.img; i.alt = viewer.n; i.style.width = w + 'px'; box.append(i); return; }
  const d = viewer.pdf, first = await d.getPage(1), v1 = first.getViewport({ scale: 1 }), slots = []; if (viewer.run !== me) return;
  for (let i = 1; i <= d.numPages; i++) { const s = document.createElement('div'); s.className = 'pg'; s.style.cssText = `width:${w}px;height:${w * v1.height / v1.width}px`; s.dataset.i = i; box.append(s); slots.push(s); }
  viewer.io?.disconnect(); viewer.io = new IntersectionObserver(es => es.forEach(async e => {
    if (!e.isIntersecting || e.target.firstChild) return; const s = e.target, c = document.createElement('canvas'); s.append(c);
    try { const pg = await d.getPage(+s.dataset.i), b = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: w * Math.min(devicePixelRatio || 1, 2) / b.width }); s.style.height = w * b.height / b.width + 'px'; c.width = v.width; c.height = v.height; await pg.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; } catch (x) { if (viewer.run === me) console.error(x); }
  }), { root: box, rootMargin: '600px' }); slots.forEach(s => viewer.io.observe(s));
  if (viewer.p > 1) slots[viewer.p - 1]?.scrollIntoView();
}
async function viewPaper(id, n, p) {
  const V = $('#vw'), me = viewer.job = {}; Object.assign(viewer, { id, n, p: +p || 1, z: 1, img: null, pdf: null }); $('#vt').textContent = n; $('#vb').innerHTML = '<p role="status">Opening the paper…</p>'; if (!V.open) V.showModal();
  const no = m => { if (viewer.job === me) $('#vb').innerHTML = `<p>${esc(m)}</p>`; };
  try {
    const b = SV ? await SV.blob(id) : await (await fetch('/_blob/' + encodeURIComponent(id))).blob(); if (viewer.job !== me) return;
    $('#vt').textContent = `${n} (${mb(b.size)})`; const h = new Uint8Array(await b.slice(0, 1024).arrayBuffer()), pdf = String.fromCharCode(...h).includes('%PDF');
    if (pdf) { const d = await (await pdfjs()).getDocument({ data: new Uint8Array(await b.arrayBuffer()), verbosity: 0 }).promise; if (viewer.job !== me) { d.destroy(); return; } viewer.pdf = d; }
    else if (/\.(png|jpe?g|webp|gif)$/i.test(n) || /^image\//.test(b.type)) viewer.img = URL.createObjectURL(b);
    else return no('This kind of file cannot be shown here. Press Download to open it.');
    await drawPaper();
  } catch (e) { console.error(e); no(e.user ? e.message : 'The paper could not be opened. Press Download, or check your connection and try again.'); }
}
$('#vw').addEventListener('close', () => { if ($('#vw').open) return; viewer.job = viewer.run = null; viewer.io?.disconnect(); if (viewer.img) URL.revokeObjectURL(viewer.img); viewer.pdf?.destroy(); viewer.pdf = viewer.img = null; $('#vb').innerHTML = ''; });
/* ---------- events ---------- */
const trail = [location.hash || '#home'];
let ask = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; });
// Zoom of the pages and boxes. The menu and top bar stay the same size. Each computer or phone remembers its own.
const ZS = [.6, .7, .8, .9, 1, 1.1, 1.25, 1.4, 1.6]; let zoomAt = 1;
const setZoom = z => { zoomAt = ZS.includes(z) ? z : 1; document.documentElement.style.setProperty('--z', zoomAt); $('#zp').textContent = Math.round(zoomAt * 100) + '%'; $('#zo').disabled = zoomAt === ZS[0]; $('#zi').disabled = zoomAt === ZS.at(-1); LS.set('tb-zoom', zoomAt); };
setZoom(Number(LS.get('tb-zoom')) || 1);
const DO = {
  back() { trail.pop(); location.hash = trail.pop() || '#home'; },
  vshut() { $('#vw').close(); },
  vz({ k }) { if (!viewer.pdf && !viewer.img) return; viewer.z = Math.min(3, Math.max(.5, viewer.z * (k === 'in' ? 1.35 : 1 / 1.35))); viewer.p = 1; drawPaper(); },
  vdl() { DO.dlfile({ id: viewer.id, n: viewer.n }); },
  async drvcopy() { try { const k = await SV.gd({ action: 'begin' }), r = await fetch('drive-script.txt'); if (!r.ok) bad('Upload drive-script.txt to GitHub first.'); await navigator.clipboard.writeText((await r.text()).replace('__KEY__', k.key).replace('__HOOK__', k.hook)); say('Script copied. Paste it at script.google.com'); } catch (e) { const m = e.user ? e.message : 'The script could not be copied. Click on this page and try again.'; if ($('#err')) $('#err').textContent = m; else say(m); } },
  async drvfind() { try { const has = (await SV.usage()).ids; S.sup = inSup().filter(f => has.has(f.id)); open('drvmove'); } catch (e) { say(e.user ? e.message : 'The papers could not be listed. Try again.'); } },
  async drvcheck() { say('Checking Google Drive…'); try { const r = await SV.gd({ action: 'check' }); await SV.load(); render(); say(r.daily ? 'Google Drive is working' : 'Drive works, but the daily check is off. Run start in the script.'); } catch (e) { say(e.user ? e.message : 'Google Drive could not be checked. Try again.'); } },
  async space() { say('Checking the space used…'); try { S.use = await SV.usage(); render(); say('Space checked'); } catch (e) { say(e.user ? e.message : 'Space could not be checked. Try again.'); } },
  dtap({ k }) { opened.has(k) ? opened.delete(k) : opened.add(k); render(); document.getElementById('tap-' + k)?.focus({ preventScroll: true }); },
  dgo(f) { clearF(); if (is('division')) delete f.fd; for (const k in f) S[k] = f[k]; S.tt = 'run'; trail.pg = 'tenders'; location.hash = 'tenders'; },
  zoom({ k }) { const i = ZS.indexOf(zoomAt); setZoom(k === '0' ? 1 : ZS[Math.min(ZS.length - 1, Math.max(0, i + (k === 'in' ? 1 : -1)))]); },
  async refresh() { const b = $('#rf'); b.classList.add('spin'); try { if (SV) await SV.load(); render(); say('Up to date'); } catch (e) { say(e.user ? e.message : 'Could not refresh. Check your connection.'); } b.classList.remove('spin'); },
  async install() { if (!ask) return; const a = ask; ask = null; shut(); a.prompt(); },
  async dlfile({ id, n }) {
    say('Getting the file…');
    try {
      if (SV) { const a = document.createElement('a'); a.href = URL.createObjectURL(await SV.blob(id)); a.download = n; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
      else await dl.save({ filename: n, data: await (await fetch('/_blob/' + encodeURIComponent(id))).blob() });
      say('Download started');
    } catch (e) { if (e.code !== 'declined') say(e.user ? e.message : 'The file could not be downloaded. Try again.'); }
  },
  openfile({ id, n, p }) { viewPaper(id, n || 'Paper', p); },
  genpw() { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789', b = crypto.getRandomValues(new Uint8Array(9)); $('#up').value = 'Tb' + [...b].map(x => a[x % a.length]).join('') + (b[0] % 8 + 2); },
  async logout() { shut(); if (SV) { await SV.logout(); location.hash = 'home'; location.reload(); return; } S.me = null; S.out = 1; LS.set('tb-user', ''); render(); scrollTo(0, 0); },
  shut, as({ role }) { const t = TT(route().id), u = S.users.find(x => x.active && x.role === role && (role !== 'division' || t?.divs.includes(x.div))); u ? login(u) : say('No active user for this desk. The administrator can create one.'); },
  async copy() { try { await navigator.clipboard.writeText($('#pp').innerText); say('Copied'); } catch { $('#err').textContent = 'Copy is blocked here. Select the text and copy it.'; } },
  async savep({ n }) { try { await dl.save({ filename: n.replace(/ /g, '-') + '.html', data: `<!DOCTYPE html><meta charset="utf-8"><title>${esc(n)}</title><style>body{font:15px/1.5 sans-serif;max-width:900px;margin:30px auto}table{border-collapse:collapse;width:100%}td,th{border:1px solid #666;padding:6px;text-align:left}</style>${$('#pp').innerHTML}` }); } catch { say('Download was not completed'); } },
  clearf() { clearF(); render(); },
  ttab({ k }) { S.tt = k; clearF(); render(); },
  btab({ k }) { S.bt = k; clearF(); render(); },
  async csv() { try { await dl.save({ filename: 'previous-tender-format.csv', data: csv([[...Object.keys(COL).map(colName), 'JE name']]) }); } catch { say('Download was not completed'); } },
  async dxl({ k }) { say('Making the Excel file…'); try { await dashExcel(k); say('Excel file is ready'); } catch (e) { if (e.code !== 'declined') { console.error(e); say(e.user ? 'Excel could not load. Check your connection.' : 'Download was not completed'); } } },
  dpr({ k }) { printOut(`<h1>${esc(k || 'All summaries')}${is('division') ? ', ' + esc(divName(S.me.div)) : ''}</h1><p>Tender Babu, prepared on ${now9()}. Values are in ₹ lakh.</p>${dashParts(k).map(x => { if (k) x.querySelector('h2')?.remove(); return x.outerHTML; }).join('')}`, 'dash', (k || 'All summaries').replace(/ /g, '-')); },
  chone() { const C = chNow(); if (!C.x.length) return; printOut(`<div class="oph"><h1>Tender Babu: one pager</h1><p>${esc(C.title)}<br>${esc(C.sub)}<br>Prepared on ${now9()}</p></div>${chBody(C, C.G.length > 6 ? 360 : 330)}${tableHTML(chTable(C), 1)}`, 'one', 'One-pager'); },
  chpr() { const C = chNow(); if (C.x.length) printOut(`<h1>${esc(C.title)}</h1><p>${esc(C.sub)}<br>Tender Babu, prepared on ${now9()}</p><div class="cbox">${chLegend(C.f.m)}${chSVG(C.G, C.f.m, 480)}</div>`, 'chp', CH[C.f.by].replace(/ /g, '-') + '-chart'); },
  async chxl() { const C = chNow(); say('Making the Excel file…'); try { await excel('', chTable(C), CH[C.f.by] + ' summary', C.sub); say('Excel file is ready'); } catch (e) { if (e.code !== 'declined') { console.error(e); say('Download was not completed'); } } },
  async upfmt() { say('Making the format…'); try { await upFormat(); say('Format downloaded'); } catch (e) { if (e.code !== 'declined') { console.error(e); say(e.user ? 'Excel could not load. Check your connection.' : 'Download was not completed'); } } },
  async upmiss() {
    try {
      const X = await lib('ExcelJS', 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js'), wb = new X.Workbook(), ws = wb.addWorksheet('Agreements', { views: [{ state: 'frozen', ySplit: 1 }] }), E = { style: 'thin', color: { argb: 'FFAAAAAA' } }, H = [['Tender no.', 22], ['Agreement no. (with GEMC)', 38], ['Agreement date', 15], ['Agreement amount', 17], ['DI amount', 15], ['Firm', 32], ['Vendor code', 14], ['PO number', 14], ['DI number', 14], ['Name of work', 60]];
      ws.columns = H.map(h => ({ width: h[1] })); const cell = (r, c, v, f) => { const e = ws.getCell(r, c); e.value = v; e.border = { top: E, left: E, bottom: E, right: E }; if (f) e.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: f } }; e.alignment = { vertical: 'top', wrapText: true }; return e; };
      H.forEach((h, i) => { cell(1, i + 1, h[0], i > 4 && i < 9 ? 'FFCDEEDD' : 'FFFBD8B0').font = { bold: true }; }); missAgr(S.ub).forEach((a, r) => ['', '', '', '', '', a.firm, a.vendor, a.po, a.di, ''].forEach((v, i) => cell(r + 2, i + 1, v || null, i < 5 || i === 9 ? 'FFFFFBE6' : '')));
      ws.getColumn(3).numFmt = 'dd.mm.yyyy'; await dl.save({ filename: 'Agreements-to-add.xlsx', data: await wb.xlsx.writeBuffer() }); say('List downloaded');
    } catch (e) { if (e.code !== 'declined') { console.error(e); say(e.user ? 'Excel could not load. Check your connection.' : 'Download was not completed'); } }
  },
  async upbad() { try { await excel('', { cols: [['Excel line', 'x', 12], ['Bill no.', 't', 18], ['Mistake', 't', 80]], rows: (S.ub || []).filter(x => x.st === 'bad').map(x => [x.line, x.no || '', x.er.join('; ') + (x.miss ? ` (${x.firm}, DI ${x.miss.di}, PO ${x.miss.po})` : '')]) }, 'Mistakes in bill upload', 'Correct these lines and upload the same file again'); } catch (e) { if (e.code !== 'declined') say('Download was not completed'); } },
  async dlxl() { const R = listNow(); say('Making the Excel file…'); try { await excel('', R, R.title, `${pl(R.rows.length, 'agreement')}${R.q ? `. Search: ${R.q}` : ''}`); say('Excel file is ready'); } catch (e) { if (e.code !== 'declined') { console.error(e); say(e.user ? 'Excel could not load. Check your connection.' : 'Download was not completed'); } } },
  dlprn() { const R = listNow(); printOut(`<h1>${esc(R.title)}</h1><p>${pl(R.rows.length, 'agreement')}${R.q ? `. Search: ${esc(R.q)}` : ''}<br>Tender Babu, prepared on ${now9()}</p>${tableHTML(R, 1)}`, 'sheet many', R.title.replace(/[^\p{L}\p{M}\d.]+/gu, '-')); },
  async xl({ k }) { say('Making the Excel file…'); try { await excel(k); say('Excel file is ready'); } catch (e) { if (e.code !== 'declined') { console.error(e); say(e.user ? 'Excel could not load. Check your connection.' : 'Download was not completed'); } } },
  prn({ k }) { printOut(`<h1>${repName(k)}</h1><p>${esc(filterText())}<br>Tender Babu, prepared on ${now9()}</p>${tableHTML(report(k), 1)}`, report(k).cols.length > 13 ? 'sheet many' : 'sheet'); },
  prnsheet({ id }) { const t = TT(id); printOut(PAPER.techp(t)[1], L.bidders(t).length > 8 ? 'sheet many' : 'sheet', 'technical evaluation'); },
  async xlsheet({ id }) { const t = TT(id), bs = L.bidders(t), w = { pass: 'Met', fail: 'Not met', clar: 'Clarification' }, cell = (c, b) => { const r = L.mark(c, b), m = b.marks?.[c.id]; return r ? `${w[r]}${c.kind === 'min' && m?.val != null ? ', ' + num(c, m.val) : ''}${m?.note ? '. ' + m.note : ''}` : 'Not settled'; }; say('Making the Excel file…'); try { await excel('', { cols: [['Condition', 't', 44], ['Clause', 't', 11], ...bs.map(b => [b.name, 't', 28])], rows: [...t.conds.map(c => [c.text + (c.kind === 'min' ? `, at least ${num(c)}` : ''), c.clause || '', ...bs.map(b => cell(c, b))]), ['Result', '', ...bs.map(b => ({ in: 'Qualified', out: 'Not qualified', open: 'Not decided yet' })[L.verdict(t, b).state])]] }, 'Technical evaluation', `${t.no}, ${t.title}`); say('Excel file is ready'); } catch (e) { if (e.code !== 'declined') { console.error(e); say('Download was not completed'); } } },
  prncard({ id }) { const t = TT(id); printOut(`<h1>Agreement ${esc(t.agr.no)}</h1><p>Tender Babu, prepared on ${now9()}</p>${cardHTML(t, 1)}`, 'card'); },
  rtab({ k }) { const a = RB(S.rp), b = RB(k); S.rp = k; if (a !== b) S.fs = S.fm = S.fy = ''; if (a !== b && b === 'ten') S.fw = S.fp = S.fb = ''; render(); },
  async sample() { try { const d = await (await fetch('sample.json')).json(); for (const k of ['divs', 'users', 'tenders', 'bills']) for (const x of d[k]) if (!S[k].some(y => y.id === x.id)) { if (db) await db.doc(`${COLS[k]}/${x.id}`).set(x); S[k].push(x); } pick(); render(); } catch (e) { console.error(e); say('Sample tenders could not be loaded'); } },
};
document.addEventListener('pointermove', e => { const m = e.target.closest?.('[data-tip]'); let t = $('#tip'); if (!m) { if (t) t.hidden = true; return; } if (!t) { t = document.createElement('div'); t.id = 'tip'; } const h = m.closest('dialog') || document.body; if (t.parentNode !== h) h.append(t); const [a, b] = m.dataset.tip.split('|'); t.innerHTML = `<b>${esc(a)}</b><br>${esc(b)}`; t.hidden = false; t.style.left = Math.min(e.clientX + 14, innerWidth - 230) + 'px'; t.style.top = e.clientY + 14 + 'px'; });
document.addEventListener('click', e => {
  const s = e.target.closest('[data-stage]'); if (s) { clearF(); S.fs = s.dataset.stage; S.tt = 'all'; }
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const { act, ...a } = b.dataset; DO[act] ? DO[act](a) : open(act, a);
});
$('#main').addEventListener('input', e => { if (e.target.id === 'q' || FL.includes(e.target.id)) { S[e.target.id] = e.target.value; render(); } });
$('#who').addEventListener('change', e => { e.target.blur(); login(S.users.find(u => u.id === e.target.value)); });
addEventListener('hashchange', () => { if (form?.f.must) return; shut(); const h = location.hash || '#home', p = route().page; if (trail[trail.length - 1] !== h) trail.push(h); if (trail.length > 60) trail.shift(); if (p !== 'file' && p !== trail.pg && trail.pg !== 'file') { const k = S.fs; clearF(); if (p === 'tenders') S.fs = k; } trail.pg = p; render(); scrollTo(0, 0); });
$('#lform').addEventListener('submit', async e => { e.preventDefault();
  if (SV) {
    const id = $('#sid').value, pw = $('#spw').value, b = $('#lbtn'); $('#lerr').textContent = '';
    if (!id.trim() || !pw) { $('#lerr').textContent = 'Enter your user ID and password.'; return; }
    b.disabled = true; b.textContent = 'Logging in…';
    try { await SV.login(id, pw); $('#spw').value = ''; await begin(); } catch (x) { $('#lerr').textContent = x.user ? x.message : 'Could not reach the server. Try again.'; S.me = null; lock(); }
    b.disabled = false; b.textContent = 'Login'; return;
  } const u = S.users.find(x => x.id === $('#lu').value); if (!u) { $('#lerr').textContent = 'Choose a user ID.'; return; } $('#lerr').textContent = ''; location.hash = 'home'; login(u); });
function login(u) { S.me = u; clearF(); trail.length = 0; LS.set('tb-user', u.id); render(); say(`Working as ${u.name}, ${L.ROLES[u.role].toLowerCase()}`); }
function pick() { if (SV) { S.me = SV.me; return; } const u = S.users.filter(x => x.active); S.me = u.find(x => x.id === (S.me?.id || LS.get('tb-user'))) || null; }

/* ---------- start ---------- */
async function begin() { await SV.load(); pick(); render(); syncWs(); if (S.me.mc && !form) open('mypw', { first: 1 }); }
async function start(saved) {
  if (SV) {
    document.body.classList.add('sv'); dl = { save: async ({ filename, data }) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } };
    if (SV.wrong) { $('#boot').textContent = ''; lock(); $('#lerr').textContent = SV.wrong; $('#lbtn').disabled = true; return; }
    db = SV.db; assets = { upload: SV.upload }; SV.note = m => { S.nt = m + ' The paper is saved in Supabase instead.'; }; SV.onout = async m => { await SV.logout(); S.me = null; shut(); lock(); $('#lerr').textContent = m; };
    for (const k in COLS) db.collection(COLS[k]).onSnapshot(s => { S[k] = s.docs.map(d => d.data()); S.ready[k] = 1; if (Object.keys(S.ready).length === Object.keys(COLS).length) { clearTimeout(begin.t); begin.t = setTimeout(() => { if (!SV.me) return; pick(); render(); if (S.me.mc && !form) open('mypw', { first: 1 }); }, 0); } });
    try { if (await SV.open()) await begin(); else lock(); } catch (x) { lock(); $('#lerr').textContent = x.user ? x.message : 'Could not reach the server. Try again.'; }
    return;
  }
  const use = async n => { try { return await window.claude?.use(n) ?? null; } catch { return null; } };
  const go = () => {
    pick();
    if (!S.users.length) { $('#boot').innerHTML = empty('Register is empty', 'Load the sample tenders to see how the app works.', btn('sample', 'Load sample tenders', 'p')); return; }
    render();
    if (saved?.form && S.tenders.length) { const f = saved.form; saved = null; try { open(f.name, f.a, f.vals); } catch { shut(); } }
  };
  use('assets').then(a => assets = a); use('downloads').then(d => { dl = d; if (S.me) render(); });
  db = await use('db');
  if (!db) {
    try { const d = await (await fetch('sample.json')).json(); for (const k in COLS) S[k] = d[k] || []; } catch { }
    $('#note').textContent = 'Practice view. Changes here are lost when you close the page.'; go(); return;
  }
  const timer = setTimeout(() => $('#note').textContent = $('#boot').textContent = 'The register is slow to answer. Please wait.', 10000);
  for (const k in COLS) db.collection(COLS[k]).onSnapshot(s => {
    S[k] = s.docs.map(d => d.data()); if (!s.metadata.fromCache) S.ready[k] = 1;
    if (Object.keys(S.ready).length === Object.keys(COLS).length) { clearTimeout(timer); $('#note').textContent = ''; go(); }
  }, () => { clearTimeout(timer); $('#note').textContent = $('#boot').textContent = 'The register cannot be reached. Reopen the page to try again.'; });
}
const h = window.claude?.hot;
h?.snapshot?.(() => ({ form: form?.f.ok ? { name: form.name, a: form.a, vals: [...$('#dlg').querySelectorAll('input,select,textarea')].filter(e => e.id && !/file|password/.test(e.type) && e.id !== 'up').map(e => [e.id, /checkbox|radio/.test(e.type) ? e.checked : e.value]) } : null }));
h?.ready ? h.ready(start) : start(h?.data ?? {});
}
