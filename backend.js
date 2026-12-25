// Connects the app to Supabase. Every read and save goes through database functions that check the user's role.
window.TBServer = (() => {
  const c = window.TB_CONFIG || {}, DOMAIN = '@tb.uppcl', BUCKET = 'tender-papers';
  const wrong = !/^https:\/\/\S+$/.test(c.url || '') || !c.key ? 'Supabase is not connected yet. Fill in url and key in config.js.' : /^sb_secret_/.test(c.key) ? 'config.js holds a secret key. Remove it, make a new secret key in Supabase, and use the publishable key here.' : '';
  if (wrong) return { wrong };
  const sb = supabase.createClient(new URL(c.url).origin, c.key), subs = [], ver = {};
  let rev = 0, last = null, timer = 0, busy = null;
  const mail = id => { id = id.trim().toLowerCase(); return id.includes('@') ? id : id + DOMAIN; };   // a full email is used as it is
  const say = m => Object.assign(new Error(m), { user: 1 });
  const rpc = async (n, a) => { const { data, error } = await sb.rpc(n, a); if (error) throw error.code === 'P0001' ? say(error.message) : error.code === 'PGRST202' ? say('The database needs an update. Run the newest SQL file in Supabase.') : /fetch|network/i.test(error.message || '') ? error : say('Not saved. The server said: ' + error.message + (error.code ? ' (' + error.code + ')' : '')); return data; };
  const snap = l => ({ docs: l.map(d => ({ id: d.id, exists: true, data: () => d })), metadata: { fromCache: false } });
  const pull = (force) => busy ||= (async () => {
    try {
      if (!force && last && await rpc('tb_rev_now') === rev) return;
      const x = await rpc('tb_list'); rev = x.rev; api.me = x.me; last = { users: x.users }; for (const d of x.docs) (last[d.k] ||= []).push(d.d);
      for (const [k, f] of subs) f(snap(last[k] || []));
    } finally { busy = null; }
  })();
  const soon = () => { clearTimeout(timer); timer = setTimeout(() => pull(true).catch(() => { }), 500); };
  const db = {
    doc(p) {
      const [k, id] = p.split('/');
      return {
        async get() { const r = await rpc('tb_get', { p_kind: k, p_id: id }); ver[p] = r ? r.v : null; return { exists: !!r, data: () => r?.d }; },
        async set(d) { ver[p] = await rpc('tb_save', { p_kind: k, p_id: id, p_data: d, p_v: ver[p] ?? null }); soon(); },
        async delete() { await rpc('tb_delete', { p_kind: k, p_id: id }); soon(); }
      };
    },
    collection: k => ({ onSnapshot(f) { subs.push([k, f]); } })
  };
  const idle = () => { if (last && document.visibilityState === 'visible') pull().catch(e => { if (e.user) api.onout?.(e.message); }); };
  setInterval(idle, 45000); document.addEventListener('visibilitychange', idle);
  const api = {
    me: null, onout: null, db,
    async open() { const { data } = await sb.auth.getSession(); return !!data.session; },
    load: () => pull(true),
    async login(id, pw) { const { error } = await sb.auth.signInWithPassword({ email: mail(id), password: pw }); if (error) throw say(error.status === 400 ? 'User ID or password is wrong.' : error.status === 429 ? 'Too many tries. Wait a few minutes.' : 'Could not reach the server. Check your connection.'); },
    async logout() { last = null; await sb.auth.signOut({ scope: 'local' }); },
    async password(old, pw) { const { data: s } = await sb.auth.getSession(), { error: e } = await sb.auth.signInWithPassword({ email: s.session?.user?.email || mail(api.me.login), password: old }); if (e) throw say('The present password is wrong.'); const { error } = await sb.auth.updateUser({ password: pw }); if (error) throw say(error.message); await rpc('tb_pw_done'); await pull(true); },
    async admin(b) { const { data, error } = await sb.functions.invoke('tb-admin', { body: b }); if (error) throw say('User IDs cannot be created yet. Check that the tb-admin function is deployed in Supabase.'); if (data.error) throw say(data.error); await pull(true); },
    async delbill(id, why) { await rpc('tb_delete_bill', { p_id: id, p_why: why }); await pull(true); },
    async upload(f) { const ext = (f.name.match(/\.[a-z0-9]{1,5}$/i) || [''])[0].toLowerCase(), id = crypto.randomUUID() + ext, { error } = await sb.storage.from(BUCKET).upload(id, f, { contentType: f.type || 'application/octet-stream' }); if (error) throw say('The file was not uploaded: ' + error.message); return { id }; },
    async blob(id) { const { data, error } = await sb.storage.from(BUCKET).download(id); if (error) throw say('This file cannot be opened. It may be deleted, or not allowed for your user ID.'); return data; },
    async usage() { let n = 0, size = 0; for (let o = 0; ; o += 1000) { const { data, error } = await sb.storage.from(BUCKET).list('', { limit: 1000, offset: o }); if (error) throw say('Space could not be checked: ' + error.message); for (const f of data) { n++; size += f.metadata?.size || 0; } if (data.length < 1000) return { n, size }; } },
    async file(id, name) { const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(id, 120, name ? { download: name } : undefined); if (error) throw say('This file cannot be opened from your user ID.'); return data.signedUrl; }
  };
  return api;
})();
