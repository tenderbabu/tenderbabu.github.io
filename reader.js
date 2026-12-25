// Reads tender papers and bidder papers. Works only on text, so it can be tested without the app.
// It suggests; it never qualifies or excludes a bidder. A person confirms every result.
const Reader = (() => {
  const D = '(\\d{1,2})[-/.](\\d{1,2}|[A-Za-z]{3,9})[-/.,\\s]\\s?(20\\d{2})', MON = 'janfebmaraprmayjunjulaugsepoctnovdec';
  const clean = s => String(s || '').replace(/[\u0900-\u097F\u200b-\u200f]+/g, ' ').replace(/\s+/g, ' ').trim();
  const iso = m => { if (!m) return ''; let [, d, mo, y] = m; if (/[a-z]/i.test(mo)) { const i = MON.indexOf(mo.slice(0, 3).toLowerCase()); if (i < 0) return ''; mo = i / 3 + 1; } return +mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31 ? `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` : ''; };
  const MONEY = '(?:Rs\\.?|₹|INR)?\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*(lakhs?|lacs?|crores?|cr\\b)?';
  const amt = (n, u) => { const x = Number(String(n).replace(/,/g, '')); return isNaN(x) ? 0 : Math.round(x * (/^cr/i.test(u || '') ? 1e7 : /^la/i.test(u || '') ? 1e5 : 1) * 100) / 100; };
  const inr = n => '₹' + Number(n).toLocaleString('en-IN');
  const cut = (s, i, n = 150) => { const a = Math.max(0, i - 25); return (a ? '…' : '') + s.slice(a, a + n).trim() + (a + n < s.length ? '…' : ''); };
  const find = (pages, re) => { for (let p = 0; p < pages.length; p++) { const m = pages[p].match(re); if (m) return { m, p: p + 1, i: m.index, s: cut(pages[p], m.index), t: pages[p] }; } return null; };
  const words = s => (s.match(/[A-Za-z]{3,}/g) || []).length;

  /* ---- tender paper: fields ---- */
  function fields(pages, divs) {
    const o = {}, src = {}, put = (k, v, h) => { if (v !== '' && v != null && v !== 0 && o[k] == null) { o[k] = v; if (h) src[k] = h.p; } };
    const date = (k, label) => { const h = find(pages, new RegExp(`(?:${label})[^\\d]{0,90}?${D}`, 'i')); if (h) put(k, iso(h.m.slice(-4).length === 4 ? [0, ...h.m.slice(-3)] : null), h); };
    const money = (k, label) => { const h = find(pages, new RegExp(`(?:${label})[^\\d₹]{0,60}?${MONEY}`, 'i')); if (h) { const v = amt(h.m.at(-2), h.m.at(-1)); if (v >= 100) put(k, v, h); } };
    const all = pages.join(' '), gem = all.match(/GEM\/20\d\d\/[BR]\/\d+/);
    put('portal', gem ? 'GeM' : /etender\.up\.nic|e-?\s?tender/i.test(all) ? 'e-Tender' : '');
    if (gem) put('no', gem[0]);
    else { const h = find(pages, /(?:e-?\s?tender|tender|n\.?i\.?t\.?)\s*(?:notice|specification|enquiry)?\s*no\s*\.?\s*[:\-–]*\s*([A-Z0-9][A-Z0-9()/.-]{4,60})/i) || find(pages, /\b(\d+\/[A-Z]+(?:\([A-Z]+\))?\/20\d\d-\d\d)\b/); if (h) put('no', h.m[1].replace(/[.,-]+$/, ''), h); }
    const stop = '(?=\\s*(?:\\d+\\s*\\.?\\s)?(?:GeMARPTS|Searched|Contract Period|Minimum Average|MSE (?:Exemption|Relaxation)|Startup|Years of Past|Past (?:Experience|Performance)|Estimated|Earnest|Document required|Categories selected|Similar Category|Total Quantity|Tender (?:Cost|Fee)|e-?Tender Cost|Cost of|Completion|Period of|Time of|Bid (?:to RA|Number)|Date of|Last date|Supply of material|$))';
    const ti = find(pages, new RegExp(`(?:Item Category|Name of (?:the )?Work|Description of (?:the )?Work|Subject)\\s*[^A-Za-z0-9]*(.{8,400}?)${stop}`, 'i'));
    if (ti) { const t = ti.m[1].replace(/^(?:custom bid for (?:services|goods|works)\s*[-–]*\s*)/i, '').replace(/[\s:;,-]+$/, '').trim(); if (words(t) >= 2 && !/[~^|{}]{2}/.test(t)) put('title', t.slice(0, 300), ti); if (/custom bid for services|service/i.test(ti.m[0])) put('cat', 'Services'); }
    if (o.title) put('cat', /^supply|procurement|purchase/i.test(o.title) ? 'Goods' : gem && /Total Quantity/i.test(all) ? 'Goods' : gem ? 'Services' : 'Works');
    money('estimate', 'Estimated Bid Value|Estimated (?:Tender |Project |Contract )?(?:Cost|Value|Amount)|(?:Tender|Contract) Value');
    money('emd', 'EMD Amount|Earnest Money(?: Deposit)?(?:\\s*\\(EMD\\))?');
    const fee = find(pages, /(?:tender (?:fee|cost)|cost of (?:bid|tender) (?:document|form))[^\d₹]{0,40}.{0,60}?total\s*(?:rs\.?|₹)?\s*[:-]?\s*(?:rs\.?|₹)?\s*(\d[\d,]*)/i); if (fee) put('fee', amt(fee.m[1]), fee); else money('fee', 'Tender (?:Fee|Cost)|Cost of (?:Bid|Tender) (?:Document|Form)');
    date('published', 'Dated|Publish(?:ed|ing) Date|Date of Publi(?:shing|cation)|(?:Document )?(?:download|sale)[^\\d]{0,20}start');
    date('close', 'Bid End Date\\s*/\\s*Time|Submission (?:End|Closing|Last) Date|(?:e-?Bid|Bid|Tender) submission end|Last Date[^\\d]{0,40}submission|Last Date|Closing Date|Due Date');
    date('open', 'Bid Opening Date\\s*/\\s*Time|Opening date of e?-?\\s?bid\\s*part\\s*-?\\s*I\\b|Technical (?:Bid )?Opening|(?:Bid|Tender) Opening|Date (?:and Time )?of Opening|Opening Date');
    const pe = find(pages, /(?:Contract Period|Completion Period|Period of (?:Completion|Contract|Work)|Time (?:of|for) Completion|Delivery Days|Delivery Period)[^\d]{0,50}(\d{1,4})\s*\(?\s*(day|month|year|week)/i);
    if (pe) put('period', pe.m[1] * { day: 1, week: 7, month: 30, year: 365 }[pe.m[2].toLowerCase()], pe);
    if (/percentage\s*(?:rate|basis)|%\s*(?:above|below)|percent(?:age)? (?:above|below)/i.test(all)) put('quote', 'pct');
    const low = all.toLowerCase(), hit = d => { const n = d.name.toLowerCase().trim(), pl = n.split(/\s+/).pop(); return low.includes(n) || new RegExp(`(?:ewd|workshop division)[\\s,-]*${pl.replace(/[^a-z]/g, '')}`).test(low); };
    let dv = (divs || []).filter(hit); if (!dv.length && o.title) dv = (divs || []).filter(d => o.title.toLowerCase().includes(d.name.toLowerCase().split(/\s+/).pop()));
    if (dv.length) o.divs = dv.map(d => d.id);
    return { o, src };
  }

  /* ---- the kinds of condition the app understands ----
     c: matches the condition's own words.  t: where a tender asks for it.  d: what proves it in a bidder's paper. */
  const G = /\b\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]\b/, UD = /UDYAM[-\s]?[A-Z]{2}[-\s]?\d{2}[-\s]?\d{7}/i;
  const K = [
    { k: 'turnover', c: /turn\s?over/i, t: /(?:Average Annual (?:Financial )?|annual (?:financial )?|average (?:financial )?)Turn\s?over/i, name: 'Average annual turnover', unit: '₹', d: /turn\s?over/i, prf: /average/i },
    { k: 'similar', c: /similar|work(?:s)? (?:completed|experience)|order/i, t: /(?:one|single|1)\s*(?:\(?\d?\)?\s*)?(?:similar|order|work|completed)[^]{0,160}?\d{2}\s*%|similar (?:completed )?works?[^]{0,200}?\d{2}\s*%/i, name: 'Similar work completed', unit: '₹', d: /completion certificate|satisfactor(?:y|ily)|work (?:order|completed)|experience certificate|performance certificate|agreement no/i },
    { k: 'exp', c: /years?.*experience|experience/i, t: /Years of Past Experience|experience of (?:at least |minimum )?\d+ years?/i, name: 'Years of experience in similar work', unit: 'years', d: /experience|completion certificate|work order/i },
    { k: 'solv', c: /solvency/i, t: /solvency/i, name: 'Bank solvency certificate', unit: '₹', d: /solven(?:cy|t)/i, date: 1 },
    { k: 'worth', c: /net\s?worth/i, t: /positive net\s?worth|net\s?worth/i, name: 'Positive net worth', d: /net\s?worth/i },
    { k: 'black', c: /black\s?-?list|debar/i, t: /black\s?-?\s?list|debarred/i, name: 'Affidavit: not blacklisted or debarred', d: /(?:not|never|neither)[^.]{0,120}(?:black\s?-?\s?list|debar)/i },
    { k: 'lic', c: /licen[cs]e/i, t: /electric(?:al|ity)?[^.]{0,40}licen[cs]e|licen[cs]e[^.]{0,60}electrical/i, name: 'Valid electrical contractor licence', d: /electric(?:al|ity)?[^.]{0,80}licen[cs]e|licen[cs]e[^.]{0,80}electric|electrical safety/i, date: 1, firm: 1 },
    { k: 'epf', c: /\bepf\b|provident|\besic?\b/i, t: /\bEPFO?\b|provident fund/i, name: 'EPF and ESI registration', two: [[/provident fund|\bEPFO?\b/i, 'EPF'], [/state insurance|\bESIC?\b/i, 'ESI']] },
    { k: 'gst', c: /\bgst/i, t: /(?:copy|certificate|registration|registered)[^.]{0,60}\bGST(?:IN)?\b|\bGST(?:IN)?\b[^.]{0,40}(?:registration|certificate)|goods (?:and|&) services? tax/i, name: 'GST registration certificate', d: /form gst reg|registration certificate[^]{0,300}goods and services tax|goods and services tax[^]{0,300}registration certificate/i, weak: G, firm: 1 },
    { k: 'pan', c: /\bpan\b/i, t: /\bPAN\b\s*(?:card|no|number|copy)|copy of (?:the )?PAN/i, name: 'PAN card', d: /permanent account number|income tax department[^]{0,200}\b[A-Z]{5}\d{4}[A-Z]\b/i, weak: /\b[A-Z]{3}[ABCFGHJLPT][A-Z]\d{4}[A-Z]\b/ },
    { k: 'char', c: /character/i, t: /character certificate/i, name: 'Character certificate', d: /character certificate|bears? (?:a )?good (?:moral )?character/i, date: 1 },
    { k: 'type', c: /type test/i, t: /type test/i, name: 'Type test reports as per specification', d: /type test/i },
    { k: 'oem', c: /authori[sz]ation|manufacturer/i, t: /(?:OEM|manufacturer'?s?) authori[sz]ation|authori[sz]ation (?:letter|certificate)[^.]{0,40}(?:oem|manufacturer)/i, name: 'Manufacturer authorisation', d: /authori[sz](?:ation|e|ed)[^.]{0,120}(?:dealer|distributor|bid|quote|manufactur|oem)|manufacturer'?s authori[sz]ation/i },
    { k: 'itr', c: /income tax return|\bitr\b/i, t: /income tax return|\bITR\b/, name: 'Income tax returns', d: /income tax return|indian income tax|\bITR-?\d/i },
    { k: 'bal', c: /balance sheet|profit/i, t: /balance sheet/i, name: 'Audited balance sheet and profit and loss account', d: /balance sheet/i },
    { k: 'emd', c: /earnest|\bemd\b/i, t: /earnest money|\bEMD\b/i, name: 'Earnest money deposited, or valid exemption', d: /(?:earnest money|\bEMD\b)[^]{0,250}(?:receipt|transaction|utr|paid|success|guarantee|draft|fdr|fixed deposit|challan)|(?:bank guarantee|fixed deposit|demand draft|challan|payment receipt)[^]{0,250}(?:earnest money|\bEMD\b)/i, weak: UD, wk: 'Udyam certificate found. Check whether exemption applies' },
    { k: 'fee', c: /tender fee|tender cost|cost of (?:bid|tender)/i, t: /tender (?:fee|cost)|cost of (?:bid|tender) (?:document|form)/i, name: 'Tender fee paid, or valid exemption', d: /(?:tender|bid|document) (?:fee|cost)[^]{0,250}(?:receipt|transaction|utr|paid|success|draft|challan)/i, weak: UD, wk: 'Udyam certificate found. Check whether exemption applies' },
    { k: 'acc', c: /accept/i, t: /(?:tender|bid) acceptance|acceptance of (?:all )?(?:the )?(?:tender |bid )?(?:terms|conditions)|undertaking[^.]{0,60}terms/i, name: 'Signed acceptance of tender conditions', d: /(?:accept|agree|abide)[^.]{0,120}(?:terms|conditions)|tender acceptance letter/i },
    { k: 'iso', c: /\biso\b/i, t: /ISO\s*9001/i, name: 'ISO 9001 certificate', d: /ISO\s*9001/i, date: 1 },
    { k: 'lab', c: /labour/i, t: /labour (?:licen[cs]e|registration)/i, name: 'Labour licence or registration', d: /labour (?:licen[cs]e|department|registration)|contract labour/i, date: 1 },
  ];
  const kindOf = c => c.unit === 'years' ? K.find(x => x.k === 'exp') : K.find(x => x.c.test(c.text));
  const clause = (t, i) => { const a = [...t.slice(Math.max(0, i - 140), i).matchAll(/(?:^|\s)(\d{1,2}(?:\.\d{1,2}){1,3}(?:\s?\([a-z]\))?)(?=[\s:)])/gi)]; return a.length ? 'Cl. ' + a.at(-1)[1] : ''; };

  /* ---- tender paper: conditions ---- */
  function conds(pages, f) {
    const out = [], est = f.estimate || 0;
    for (const x of K) {
      const h = find(pages, x.t); if (!h) { if (!((x.k === 'emd' && f.emd) || (x.k === 'fee' && f.fee))) continue; }
      if (x.k === 'fee' && !f.fee) continue;
      const c = { text: x.name, kind: 'doc', unit: '', min: 0, must: true, clause: h ? clause(h.t, h.i) : '', src: h ? `Page ${h.p}: ${h.s}` : '' };
      if (x.k === 'epf' && !find(pages, /\bESIC?\b|state insurance/i)) c.text = 'EPF registration';
      if (x.unit && h) {
        const near = h.t.slice(h.i, h.i + 420);
        if (x.k === 'exp') { const m = near.match(/(\d{1,2})\s*\(?\s*years?/i); if (!m) continue; Object.assign(c, { kind: 'min', unit: 'years', min: +m[1] }); }
        else if (x.k === 'similar') {
          const pc = [...new Set([...h.t.slice(h.i, h.i + 700).matchAll(/(\d{2,3})\s*%/g)].map(m => +m[1]).filter(n => n >= 20 && n <= 100))].slice(0, 3).sort((a, b) => b - a);
          if (pc.length > 1) c.text = `Similar work completed: one order of ${pc[0]}%${est ? ` (${inr(est * pc[0] / 100)})` : ''}, or two of ${pc[1]}%${est ? ` (${inr(est * pc[1] / 100)})` : ''}${pc[2] ? `, or three of ${pc[2]}%${est ? ` (${inr(est * pc[2] / 100)})` : ''}` : ''} of the estimate`;
          else if (pc.length && est) Object.assign(c, { kind: 'min', unit: '₹', min: Math.round(est * pc[0] / 100), text: `Similar work completed, ${pc[0]}% of the estimate` });
        } else {
          const m = near.match(/(?:Rs\.?|₹|INR)\s*(\d[\d,]*(?:\.\d+)?)\s*(lakhs?|lacs?|crores?)?/i) || near.match(/(\d[\d,]*(?:\.\d+)?)\s*(lakhs?|lacs?|crores?)/i), p = near.match(/(\d{1,3})\s*%[^.]{0,40}estimat/i), v = m ? amt(m[1], m[2]) : p && est ? Math.round(est * p[1] / 100) : 0;
          if (v >= 1000) Object.assign(c, { kind: 'min', unit: '₹', min: v });
        }
      }
      out.push(c);
    }
    return out;
  }

  /* ---- bidder papers ---- docs: [{name, pages, ocr}] ---- r: found, look, none ---- */
  function check(c, docs, firm, close) {
    const x = kindOf(c), hits = re => { const a = []; for (const d of docs) for (let p = 0; p < d.pages.length; p++) { const m = d.pages[p].match(re); if (m) a.push({ f: d.name, p: p + 1, s: cut(d.pages[p], m.index, 170), t: d.pages[p], i: m.index, ocr: d.ocr }); } return a; };
    const ev = h => ({ f: h.f, p: h.p, s: h.s });
    if (!docs.length) return { r: 'none', n: 'No readable document' };
    if (!x) {
      const w = [...new Set((c.text.toLowerCase().match(/[a-z]{4,}/g) || []).filter(v => !/^(valid|with|from|that|this|shall|must|copy|bidder|tender|document|submitted|required|certificate|should|have|been)$/.test(v)))]; if (!w.length) return { r: 'none', n: 'Check by hand' };
      let best = null; for (const d of docs) d.pages.forEach((t, p) => { const l = t.toLowerCase(), k = w.filter(v => l.includes(v)); if (k.length / w.length >= .6 && k.length > (best?.k || 0)) best = { k: k.length, f: d.name, p: p + 1, s: cut(t, l.indexOf(k[0]), 170) }; });
      return best ? { r: 'look', n: 'Similar words found. Please read the page', ...ev(best) } : { r: 'none', n: 'Not found in the documents' };
    }
    if (x.two) { const a = x.two.filter(([, n]) => c.text.toUpperCase().includes(n)).map(([re, n]) => [n, hits(re)[0]]), y = a.filter(v => v[1]); return y.length === a.length && a.length ? { r: 'found', n: '', ...ev(y[0][1]) } : y.length ? { r: 'look', n: `Only ${y.map(v => v[0]).join(', ')} found`, ...ev(y[0][1]) } : { r: 'none', n: 'Not found in the documents' }; }
    let h = hits(x.d);
    if (c.kind === 'min') {
      if (!h.length) return { r: 'none', n: 'Not found in the documents' };
      if (x.k === 'exp') return { r: 'look', n: 'Experience papers found. Count the years', ...ev(h[0]) };
      let best = null;
      for (const g of h) { const near = g.t.slice(Math.max(0, g.i - 200), g.i + 900); for (const m of near.matchAll(/(?:Rs\.?|₹|INR)\s*(\d[\d,]*(?:\.\d+)?)\s*(lakhs?|lacs?|crores?|cr\b)?|(\d[\d,]*(?:\.\d+)?)\s*(lakhs?|lacs?|crores?)|\b(\d{1,3}(?:,\d{2,3})+(?:\.\d+)?)\b/gi)) { const v = amt(m[1] || m[3] || m[5], m[2] || m[4]); if (v < 10000) continue; const avg = x.k === 'turnover' && /average[^]{0,60}$/i.test(near.slice(0, m.index)); if (!best || (avg && !best.avg) || (avg === best.avg && v > best.v)) best = { v, avg, g }; } }
      return best ? { r: 'look', val: best.v, n: `Figure read: ${inr(best.v)}. Confirm it`, ...ev(best.g) } : { r: 'look', n: 'Paper found, figure not readable', ...ev(h[0]) };
    }
    if (!h.length && x.weak) { h = hits(x.weak); return h.length ? { r: 'look', n: x.wk || 'Number seen, but the certificate itself was not found', ...ev(h[0]) } : { r: 'none', n: 'Not found in the documents' }; }
    if (!h.length) return { r: 'none', n: 'Not found in the documents' };
    if (x.k === 'similar' || x.k === 'worth' || x.k === 'bal') return { r: 'look', n: `${h.length} page${h.length > 1 ? 's' : ''} found. Compare the figures`, ...ev(h[0]) };
    const g = h[0];
    if (x.date && close) { const ds = [...g.t.matchAll(new RegExp(`valid(?:ity)?[^\\d]{0,40}?(?:${D}\\s*(?:to|-)\\s*)?${D}`, 'gi'))].map(m => iso([0, ...m.slice(4, 7)])).filter(Boolean).sort(); const last = ds.at(-1); if (last && last < close) return { r: 'look', n: `Valid up to ${last.split('-').reverse().join('.')}, before bids closed`, ...ev(g) }; if (last) return { r: 'found', n: `Valid up to ${last.split('-').reverse().join('.')}`, ...ev(g) }; }
    const nm = (firm.match(/[A-Za-z]{4,}/g) || []).filter(v => !/^(messrs|company|enterprises?|traders?|construction|electricals?|engineering|works|india)$/i.test(v))[0];
    if (x.firm && nm && !g.ocr && !h.some(v => v.t.toLowerCase().includes(nm.toLowerCase()))) return { r: 'look', n: 'Firm name not seen on this paper', ...ev(g) };
    return { r: 'found', n: '', ...ev(g) };
  }
  const rank = { none: 0, look: 1, found: 2 };
  return {
    clean, conds, check, kind: c => kindOf(c)?.k || c.text.toLowerCase(), better: (a, b) => !a ? b : !b ? a : rank[b.r] > rank[a.r] || (rank[b.r] === rank[a.r] && b.val && !a.val) ? b : a,
    tender(pages, divs) { const p = pages.map(clean), { o, src } = fields(p, divs); return { f: o, src, conds: conds(p, o) }; },
    gst: docs => { for (const d of docs) for (const t of d.pages) { const m = t.match(G); if (m) return m[0]; } return ''; },
  };
})();
if (typeof module !== 'undefined') module.exports = Reader;
