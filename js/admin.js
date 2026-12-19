let SET = {}, EVENTS = [], EID = null, EV = {}, isSuper = false;
const toast = m => { const e = $('#toast'); e.textContent = m; e.hidden = false; setTimeout(() => (e.hidden = true), 2500); };

// ---- Auth & tabs ----
const slugOk = x => /^[a-z0-9][a-z0-9-]{1,40}$/.test(x);
function pickEvent(id) {
  EID = id; EV = EVENTS.find(e => e.id === id) || {};
  if (id) localStorage.eid = id;
  const u = new URL('index.html', location.href); u.searchParams.set('e', EV.slug || ''); $('#viewInv').href = u.href;
}
async function loadEvents(keep) {
  isSuper = (await db.rpc('is_super')).data === true;
  let q = db.from('events').select('*').order('created_at');
  if (!isSuper) { const m = await db.from('event_admins').select('event_id'); q = q.in('id', (m.data || []).map(x => x.event_id)); }
  EVENTS = (await q).data || [];
  const ids = EVENTS.map(e => e.id);
  pickEvent([keep, localStorage.eid].find(i => ids.includes(i)) || ids[0] || null);
  $('#eventSel').innerHTML = EVENTS.map(e => `<option value="${e.id}">${esc(e.label || e.slug)}</option>`).join('');
  $('#eventSel').value = EID || '';
  $('#evsel').hidden = EVENTS.length < 2; $('[data-tab=t-events]').hidden = !isSuper;
}
const reloadAll = () => { loadStats(); loadSettings(); loadPhotos(); loadMusic(); loadGuests(); loadRsvps(); };
$('#eventSel').onchange = () => { pickEvent($('#eventSel').value); reloadAll(); };
async function boot() {
  const { data } = await db.auth.getSession();
  $('#loginPage').hidden = !!data.session; $('#panel').hidden = !data.session;
  if (!data.session) return;
  await loadEvents();
  if (!EID) { $$('.tab').forEach(t => (t.hidden = true)); $('#noev').hidden = false; if (isSuper) $('#t-events').hidden = false, $('#noev').hidden = true, drawEvents(); return; }
  reloadAll();
}

// ---- Weddings (super admin) ----
async function drawEvents() {
  if (!isSuper) return;
  const el = $('#eventList'); el.innerHTML = '';
  const pr = await db.from('event_private').select('*'), PRIV = Object.fromEntries((pr.data || []).map(x => [x.event_id, x])), today = new Date().toISOString().slice(0, 10);
  for (const ev of EVENTS) {
    const p = PRIV[ev.id] || {}, link = new URL('index.html', location.href); link.searchParams.set('e', ev.slug);
    const card = document.createElement('div'); card.className = 'evcard';
    card.innerHTML = `<div class="evhead"><b>${esc(ev.label || ev.slug)}</b><span class="badge ${ev.status === 'active' ? 'yes' : ev.status === 'draft' ? 'maybe' : 'no'}">${ev.status}</span>${p.keep_until && p.keep_until < today ? '<span class="badge no">renewal due</span>' : ''}<a href="${esc(link.href)}" target="_blank">open ↗</a></div>
      <div class="evgrid">
        <label>Link name<input data-k="slug" value="${esc(ev.slug)}"></label><label>Label<input data-k="label" value="${esc(ev.label || '')}"></label>
        <label>Status<select data-k="status">${['draft', 'active', 'archived'].map(x => `<option ${x === ev.status ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <label>Keep online until<input data-k="keep_until" type="date" value="${p.keep_until || ''}"></label>
        <label>Hero photos max<input data-k="max_hero" type="number" min="0" value="${ev.max_hero}"></label><label>Gallery max<input data-k="max_gallery" type="number" min="0" value="${ev.max_gallery}"></label>
        <label>Songs max<input data-k="max_music" type="number" min="0" value="${ev.max_music}"></label><label>Guest photos max<input data-k="max_guest_photos" type="number" min="0" value="${ev.max_guest_photos ?? 60}"></label></div>
      <div class="row"><button class="s">Save</button><button class="m">Manage this wedding</button><button class="c">Copy link</button><button class="d danger">Delete</button></div>
      <h4 class="grp">Logins for this wedding</h4><div class="chips adm"></div>
      <div class="row"><input class="em" type="email" placeholder="couple's login email"><button class="a">Give access</button></div>
      <h4 class="grp">Telegram alerts (RSVPs and guest photos)</h4><p class="tgs lead"></p>
      <div class="evgrid"><label>Bot token<input class="tgt" type="password" autocomplete="new-password" placeholder="paste to set or change — never shown again"></label><label>Chat ID<input class="tgc"></label></div>
      <div class="row"><button class="tgsave">Save Telegram</button><button class="tgtest">Send test</button><button class="tgclear danger">Remove</button></div>`;
    const v = k => $(`[data-k="${k}"]`, card).value;
    $('.s', card).onclick = async () => {
      const slug = v('slug').trim().toLowerCase(); if (!slugOk(slug)) return toast('Link name: 2–41 letters, numbers or dashes');
      const r1 = await db.from('events').update({ slug, label: v('label').trim() || null, status: v('status'), max_hero: +v('max_hero'), max_gallery: +v('max_gallery'), max_music: +v('max_music'), max_guest_photos: +v('max_guest_photos') }).eq('id', ev.id);
      const r2 = await db.from('event_private').upsert({ event_id: ev.id, keep_until: v('keep_until') || null });
      const err = r1.error || r2.error; toast(err ? (err.code === '23505' ? 'That link name is already used' : err.message) : 'Saved ✓');
      if (!err) { await loadEvents(EID); drawEvents(); }
    };
    $('.m', card).onclick = () => { pickEvent(ev.id); $('#eventSel').value = ev.id; reloadAll(); $('[data-tab=t-details]').click(); };
    $('.c', card).onclick = () => { navigator.clipboard.writeText(link.href); toast('Invitation link copied ✓'); };
    $('.d', card).onclick = async () => {
      if (prompt(`This permanently deletes the wedding and ALL its guests, RSVPs and files.\nType its link name to confirm: ${ev.slug}`) !== ev.slug) return;
      const rm = async (b, prefix) => { const l = await db.storage.from(b).list(prefix); for (const f of l.data || []) { if (f.id) await db.storage.from(b).remove([`${prefix}/${f.name}`]); else await rm(b, `${prefix}/${f.name}`); } };
      for (const b of ['photos', 'music', 'guest-photos']) await rm(b, ev.id);
      const { error } = await db.from('events').delete().eq('id', ev.id);
      if (error) return toast(error.message);
      await loadEvents(); if (EID) reloadAll(); drawEvents(); toast('Wedding deleted');
    };
    const adm = async () => {
      const r = await db.rpc('list_event_admins', { eid: ev.id });
      $('.adm', card).innerHTML = (r.data || []).map(x => `<span>${esc(x.email)}<button data-u="${x.user_id}" title="Remove">✕</button></span>`).join('') || '<em>No logins yet</em>';
      $$('.adm button', card).forEach(b => (b.onclick = async () => { await db.from('event_admins').delete().eq('user_id', b.dataset.u).eq('event_id', ev.id); adm(); }));
    };
    $('.a', card).onclick = async () => {
      const { error } = await db.rpc('assign_event_admin', { eid: ev.id, admin_email: $('.em', card).value });
      if (error) return toast(error.message); $('.em', card).value = ''; toast('Access given ✓'); adm();
    };
    const tgStatus = async () => {
      const r = await db.rpc('event_telegram_status', { eid: ev.id }), s = r.data?.[0];
      $('.tgs', card).textContent = s ? `${s.has_token ? '✅ Bot token saved (bot id ' + s.bot_id + ')' : '⚠️ No bot token yet'} · ${s.chat ? 'chat ' + s.chat : 'no chat ID yet'}` : 'Not set up yet';
      $('.tgc', card).value = s?.chat || '';
    };
    $('.tgsave', card).onclick = async () => {
      const { error } = await db.rpc('set_event_telegram', { eid: ev.id, p_token: $('.tgt', card).value, p_chat: $('.tgc', card).value });
      if (error) return toast(error.message);
      $('.tgt', card).value = ''; toast('Telegram saved ✓'); tgStatus();
    };
    $('.tgtest', card).onclick = async () => {
      const r = await db.rpc('send_telegram_test', { eid: ev.id }); if (r.error) return toast(r.error.message);
      toast('Sending test…'); await new Promise(x => setTimeout(x, 2500));
      const t = await db.rpc('telegram_test_result', { rid: r.data }), row = t.data?.[0];
      toast(!row ? 'No answer yet — try again in a few seconds' : row.status_code === 200 ? 'Test message delivered ✓' : `Telegram said ${row.status_code}: ${row.content}`);
    };
    $('.tgclear', card).onclick = async () => { if (!confirm("Remove this wedding's Telegram bot and chat?")) return; await db.rpc('clear_event_telegram', { eid: ev.id }); tgStatus(); };
    adm(); tgStatus(); el.append(card);
  }
}
$('#eventForm').onsubmit = async e => {
  e.preventDefault(); const f = new FormData(e.target), slug = f.get('slug').trim().toLowerCase();
  if (!slugOk(slug)) return toast('Link name: 2–41 letters, numbers or dashes');
  const { data, error } = await db.from('events').insert({ slug, label: f.get('label').trim() || null }).select().single();
  if (error) return toast(error.code === '23505' ? 'That link name is already used' : error.message);
  e.target.reset(); await loadEvents(data.id); reloadAll(); drawEvents(); toast('Wedding created (draft) ✓');
};

$('#login').onsubmit = async e => {
  e.preventDefault(); const f = new FormData(e.target), b = $('.btn', e.target);
  b.disabled = true; b.textContent = 'Signing in…';
  const { error } = await db.auth.signInWithPassword({ email: f.get('email'), password: f.get('password') });
  b.disabled = false; b.textContent = 'Log in';
  if (error) { toast(error.message); e.target.classList.remove('shake'); void e.target.offsetWidth; e.target.classList.add('shake'); } else boot();
};
$('#pw').onclick = () => { const i = $('[name=password]'); i.type = i.type === 'password' ? 'text' : 'password'; };
$('#logout').onclick = async () => { await db.auth.signOut(); boot(); };
$$('[data-tab]').forEach(b => (b.onclick = () => { $$('.tab').forEach(e => (e.hidden = e.id !== b.dataset.tab)); $$('[data-tab]').forEach(x => x.classList.toggle('on', x === b)); if (b.dataset.tab !== 't-scan' && scanner) $('#scanBtn').click(); ({ 't-home': loadStats, 't-rsvps': loadRsvps, 't-scan': loadScanStats, 't-events': drawEvents, 't-gphotos': loadGuestPhotos }[b.dataset.tab] || (() => {}))(); }));
$('[data-tab]').classList.add('on');

// ---- Settings (form is generated from this list) ----
const FIELDS = [  // [column, label, type, fullWidth]  (type 'h' = group heading)
  ['', 'Couple', 'h'],
  ['couple_name_1', 'Groom name (EN) — first + family name'], ['couple_name_1_am', 'Groom name (AM)'],
  ['couple_name_2', 'Bride name (EN) — first + family name'], ['couple_name_2_am', 'Bride name (AM)'],
  ['', 'Date & venue', 'h'],
  ['wedding_date', 'Wedding date & time (used for the countdown)', 'datetime-local', 1],
  ['date_text_en', 'Date as shown (EN) — optional, replaces the automatic date'], ['date_text_am', 'Date as shown (AM) — optional, e.g. ጥር 23 ቀን 2019 ዓ.ም'],
  ['venue_name', 'Venue name (EN)'], ['venue_name_am', 'Venue name (AM)'],
  ['venue_address', 'Venue address (EN)'], ['venue_address_am', 'Venue address (AM)'],
  ['', 'Welcome', 'h'],
  ['hero_title_en', 'Title (EN)'], ['hero_title_am', 'Title (AM)'],
  ['hero_message_en', 'Message (EN)', 'area'], ['hero_message_am', 'Message (AM)', 'area'],
  ['', 'Our story', 'h'], ['story_en', 'Story (EN)', 'area'], ['story_am', 'Story (AM)', 'area'],
  ['', 'Scripture / quote', 'h'],
  ['scripture_en', 'Scripture (EN)', 'area'], ['scripture_am', 'Scripture (AM)', 'area'], ['scripture_ref', 'Reference (EN) e.g. John 3:16'], ['scripture_ref_am', 'Reference (AM)'],
  ['', 'Closing message', 'h'], ['closing_en', 'Closing (EN)', 'area'], ['closing_am', 'Closing (AM)', 'area'],
  ['', 'Program', 'h'],
  ['schedule_en', 'Program (EN) — one per line: time | title | description', 'area'], ['schedule_am', 'Program (AM) — one per line: time | title | description', 'area'],
  ['', 'Display', 'h'], ['default_font', 'Default font style (guests can switch it)', 'font'], ['accent_color', 'Accent colour', 'color'], ['photo_fit', 'How photos are shown', 'fit'], ['guest_upload', 'Guests can share photos', 'upl'], ['photo_group_link', 'Telegram photo group link (optional)'], ['music_autoplay', 'Start music when the invitation is opened', 'checkbox']
];
const sf = $('#sf');
sf.innerHTML = FIELDS.map(([n, l, ty, w]) => ty === 'h' ? `<h3 class="grp">${l}</h3>` : `<label${w ? ' class="wide"' : ''}>${l}` + (
  ty === 'area' ? `<textarea name="${n}" rows="${n.startsWith('schedule') ? 6 : 3}"${n.startsWith('schedule') ? ' placeholder="4:00 PM | Ceremony | Church of St. George"' : ''}></textarea>` :
  ty === 'upl' ? `<select name="${n}"><option value="off">Off</option><option value="guests">Invited guests only (personal link)</option><option value="anyone">Anyone with the link</option></select>` :
  ty === 'fit' ? `<select name="${n}"><option value="contain">Show the whole photo, centred (recommended)</option><option value="cover">Fill the frame (may crop the edges)</option></select>` :
  ty === 'font' ? `<select name="${n}">${Object.entries(FONTS).map(([k, f]) => `<option value="${k}">${f.label}</option>`).join('')}</select>` :
  `<input name="${n}" type="${ty || 'text'}">`) + '</label>').join('') + '<button class="btn">Save details</button>';

const SCH = ['schedule_en', 'schedule_am'];
const toLines = a => (a || []).map(x => [x.time, x.title, x.desc || ''].join(' | ')).join('\n');
const fromLines = s => s.split('\n').filter(l => l.trim()).map(l => { const p = l.split('|').map(x => x.trim()); return p.length === 1 ? { time: '', title: p[0], desc: '' } : { time: p[0], title: p[1] || '', desc: p[2] || '' }; });

async function loadSettings() {
  const { data } = await db.from('settings').select('*').eq('event_id', EID).single();
  SET = data || {};
  PORTRAITS.forEach(([c]) => { $('#pi_' + c).src = data[c] || ''; const [x, y] = (data[c + '_pos'] || '50% 30%').match(/\d+/g); $('#px_' + c).value = x; $('#py_' + c).value = y; setPos(c); });
  for (const el of sf.elements) {
    if (!el.name) continue; let v = data[el.name];
    if (SCH.includes(el.name)) v = toLines(v);
    else if (el.name === 'wedding_date' && v) { const d = new Date(v); v = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); }
    el.type === 'checkbox' ? (el.checked = !!v) : (el.value = v || (el.type === 'color' ? '#d9b56a' : el.tagName === 'SELECT' ? el.options[0].value : ''));
  }
}
let dirty = false;   // warn before leaving with unsaved details; Ctrl+S saves
sf.addEventListener('input', () => (dirty = true));
addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 's' && !$('#t-details').hidden) { e.preventDefault(); sf.requestSubmit(); } });
sf.onsubmit = async e => {
  e.preventDefault(); const o = { updated_at: new Date().toISOString() };
  for (const el of sf.elements) {
    if (!el.name) continue; let v = el.type === 'checkbox' ? el.checked : el.value;
    if (SCH.includes(el.name)) v = fromLines(v);
    else if (el.name === 'wedding_date') v = v ? new Date(v).toISOString() : null;
    else if (el.name === 'active_theme_index') v = +v;
    o[el.name] = v;
  }
  const { error } = await db.from('settings').update(o).eq('event_id', EID);
  if (!error) dirty = false;
  toast(error ? error.message : 'Saved ✓');
};

// ---- Main photos: hero, groom, bride (image + focus point, so faces are not cropped) ----
const PORTRAITS = [['cover_photo', 'Intro page background'], ['couple_photo_1', 'Groom photo'], ['couple_photo_2', 'Bride photo']];
$('#portraits').innerHTML = PORTRAITS.map(([c, l]) => `<div class="pt"><b>${l}</b><img id="pi_${c}" class="pv" alt=""><input id="pf_${c}" type="file" accept="image/jpeg,image/png,image/webp">
  <label>Fill-mode focus: left ↔ right<input id="px_${c}" type="range" min="0" max="100" value="50"></label>
  <label>Fill-mode focus: top ↕ bottom<input id="py_${c}" type="range" min="0" max="100" value="30"></label></div>`).join('');
const posOf = c => `${$('#px_' + c).value}% ${$('#py_' + c).value}%`;
const setPos = c => ($('#pi_' + c).style.objectPosition = posOf(c));
PORTRAITS.forEach(([c]) => {
  $('#pf_' + c).onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const url = await upload('photos', f, c === 'cover_photo' ? 'big' : 'small'); await db.from('settings').update({ [c]: url }).eq('event_id', EID); $('#pi_' + c).src = url; toast('Photo saved ✓'); }
    catch (x) { toast(x.message); }
  };
  ['x', 'y'].forEach(a => {
    $(`#p${a}_${c}`).oninput = () => setPos(c);
    $(`#p${a}_${c}`).onchange = async () => { const { error } = await db.from('settings').update({ [c + '_pos']: posOf(c) }).eq('event_id', EID); toast(error ? error.message : 'Focus saved ✓'); };
  });
});

// ---- Reusable editable list: used for photos, music and guests ----
const LABELS = { caption_en: 'Caption (EN)', caption_am: 'Caption (AM)', sort_order: 'Order', focus: 'Focus %', title: 'Title', full_name: 'Name (EN)', full_name_am: 'Name (AM)', phone: 'Phone', group_name: 'Group', seats: 'Seats', status: 'Status' };
async function grid(table, el, cols, opts = {}) {
  const { order = 'created_at', bucket, img, filter } = opts;
  let q = db.from(table).select('*').eq('event_id', EID); if (filter) q = q.eq(...filter);
  const { data, error } = await q.order(order);
  if (error) return (el.textContent = error.message);
  el.innerHTML = '';
  const template = `${img ? '54px ' : ''}repeat(${cols.length}, minmax(0, 1fr)) auto`;
  const head = document.createElement('div'); head.className = 'row g head'; head.style.gridTemplateColumns = template;
  head.innerHTML = (img ? '<span></span>' : '') + cols.map(([k]) => `<span>${LABELS[k] || k}</span>`).join('') +
    '<span class="act">' + (opts.link ? '<button>Link</button><button>QR</button>' : '') + '<button>Save</button><button>Delete</button></span>';
  if (data.length) el.append(head);
  data.forEach(r => {
    const row = document.createElement('div'); row.className = 'row g'; row.style.gridTemplateColumns = template;
    row.innerHTML = (img ? `<img src="${esc(r.url)}">` : '') +
      cols.map(([k, ty, d]) => `<input data-k="${k}" type="${ty || 'text'}" placeholder="${LABELS[k] || k}" value="${esc(r[k] ?? d ?? '')}">`).join('') +
      '<span class="act">' + (opts.link ? '<button class="l">Link</button><button class="qr">QR</button>' : '') + '<button class="s">Save</button><button class="d danger">Delete</button></span>';
    $('.s', row).onclick = async () => {
      const o = {}; $$('input', row).forEach(i => (o[i.dataset.k] = i.type === 'number' ? +i.value : i.value));
      const { error } = await db.from(table).update(o).eq('id', r.id); toast(error ? error.message : 'Saved ✓');
    };
    if (opts.link) $('.l', row).onclick = () => { const u = new URL('index.html', location.href); u.searchParams.set('e', EV.slug); const g = k => $(`[data-k="${k}"]`, row)?.value; u.searchParams.set('guest', g('full_name')); if (g('full_name_am')) u.searchParams.set('guest_am', g('full_name_am')); u.searchParams.set('id', r.id); u.searchParams.set('seats', g('seats') || 1); navigator.clipboard.writeText(u.href); toast('Invitation link copied ✓'); };
    if (opts.link) $('.qr', row).onclick = () => { const v = k => $(`[data-k="${k}"]`, row)?.value; openQr({ id: r.id, full_name: v('full_name'), full_name_am: v('full_name_am'), seats: +v('seats') || 1 }); };
    $('.d', row).onclick = async () => {
      if (!confirm('Delete this item?')) return;
      if (bucket) await db.storage.from(bucket).remove([decodeURIComponent(r.url.split('/' + bucket + '/')[1])]);
      await db.from(table).delete().eq('id', r.id); grid(table, el, cols, opts); showCounts();
    };
    el.append(row);
  });
}
// ---- Uploads: photos are compressed in the browser; size and count limits are checked here and again in the database ----
// size: 'big' (hero / intro, up to 450 KB), 'small' (gallery / couple, up to 280 KB); none = a song (5 MB max)
async function upload(bucket, original, size) {
  let file = original;
  if (bucket === 'music') {
    if (!/^audio\//.test(file.type)) throw new Error('Please choose an audio file (MP3 or M4A)');
    if (file.size > 5 * MB) throw new Error(`"${file.name}" is ${(file.size / MB).toFixed(1)} MB — songs must be 5 MB or less`);
  } else file = await shrinkImage(original, size === 'big' ? 1920 : 1400, size === 'big' ? 450 * 1024 : 280 * 1024);
  const path = `${EID}/${Date.now()}-${file.name.replace(/[^\w.-]/g, '_')}`;
  const { error } = await db.storage.from(bucket).upload(path, file, { cacheControl: '31536000' });
  if (error) throw error;
  return db.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
const LIMITS = () => ({ hero: EV.max_hero ?? 5, gallery: EV.max_gallery ?? 7, music: EV.max_music ?? 2 });
async function countOf(kind) {
  let q = db.from(kind === 'music' ? 'music_tracks' : 'photos').select('id', { count: 'exact', head: true }).eq('event_id', EID);
  if (kind !== 'music') q = q.eq('section', kind);
  return (await q).count || 0;
}
async function showCounts() {
  const L = LIMITS(), [h, g, m] = await Promise.all([countOf('hero'), countOf('gallery'), countOf('music')]);
  $('#cHero').textContent = `${h} / ${L.hero}`; $('#cGal').textContent = `${g} / ${L.gallery}`; $('#cMus').textContent = `${m} / ${L.music}`;
}
async function uploadMany(input, bucket, makeRow, reload, kind) {
  const files = [...input.files]; input.value = '';
  const left = Math.max(0, LIMITS()[kind] - await countOf(kind));
  if (files.length > left) toast(left ? `Limit: only ${left} more allowed — uploading the first ${left}` : `Limit reached (${LIMITS()[kind]}). Delete one first.`);
  for (const f of files.slice(0, left)) {
    try { await db.from(makeRow.table).insert({ ...makeRow(await upload(bucket, f, kind === 'hero' ? 'big' : 'small'), f), event_id: EID }); }
    catch (x) { toast(x.message); }
  }
  reload();
}

const loadPhotos = () => {
  showCounts();
  grid('photos', $('#heroList'), [['focus', 'number', 30], ['sort_order', 'number']], { order: 'sort_order', bucket: 'photos', img: true, filter: ['section', 'hero'] });
  grid('photos', $('#photoList'), [['caption_en'], ['caption_am'], ['focus', 'number', 30], ['sort_order', 'number']], { order: 'sort_order', bucket: 'photos', img: true, filter: ['section', 'gallery'] });
};
const loadMusic = () => { showCounts(); return grid('music_tracks', $('#musicList'), [['title'], ['sort_order', 'number']], { order: 'sort_order', bucket: 'music' }); };
const loadGuests = async () => {
  await grid('guests', $('#guestList'), [['full_name'], ['full_name_am'], ['phone'], ['group_name'], ['seats', 'number'], ['status']], { link: true });
  filterGuests();
  const r = await db.from('guests').select('seats').eq('event_id', EID), d = r.data || [];
  $('#gCount').textContent = `${d.length} guests · ${d.reduce((n, g) => n + (g.seats || 1), 0)} seats`;
};
const filterGuests = () => { const q = $('#gq').value.toLowerCase(); $$('#guestList .row:not(.head)').forEach(r => (r.hidden = !$$('input', r).map(i => i.value).join(' ').toLowerCase().includes(q))); };
$('#gq').oninput = filterGuests;
$('#gExport').onclick = async () => { const r = await db.from('guests').select('*').eq('event_id', EID).order('created_at'); dl('guests.csv', ['name_en', 'name_am', 'phone', 'group', 'seats', 'status'], (r.data || []).map(g => [g.full_name, g.full_name_am, g.phone, g.group_name, g.seats, g.status])); };
$('#bulkBtn').onclick = async () => {
  const rows = $('#bulk').value.split('\n').map(l => l.split('|').map(x => x.trim())).filter(p => p[0] || p[1]).map(p => ({ event_id: EID, full_name: p[0] || p[1], full_name_am: p[1] || null, phone: p[2] || null }));
  if (!rows.length) return toast('Nothing to import');
  const { error } = await db.from('guests').insert(rows);
  if (error) return toast(error.message);
  $('#bulk').value = ''; toast(`${rows.length} guests imported ✓`); loadGuests();
};

const photoRow = url => ({ url }); photoRow.table = 'photos';
const musicRow = (url, f) => ({ url, title: f.name.replace(/\.[^.]+$/, '') }); musicRow.table = 'music_tracks';
$('#photoFile').onchange = e => uploadMany(e.target, 'photos', photoRow, loadPhotos, 'gallery');
const heroRow = url => ({ url, section: 'hero' }); heroRow.table = 'photos';
$('#heroFile').onchange = e => uploadMany(e.target, 'photos', heroRow, loadPhotos, 'hero');
$('#musicFile').onchange = e => uploadMany(e.target, 'music', musicRow, loadMusic, 'music');
$('#guestForm').onsubmit = async e => {
  e.preventDefault(); const f = new FormData(e.target);
  const full_name_am = f.get('full_name_am').trim(), full_name = f.get('full_name').trim() || full_name_am;
  if (!full_name) return toast('Enter a guest name');
  const { error } = await db.from('guests').insert({ event_id: EID, full_name, full_name_am: full_name_am || null });
  if (error) return toast(error.message);
  e.target.reset(); loadGuests();
};

// ---- CSV download (BOM so Excel shows Amharic correctly) ----
function dl(name, head, rows) {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = '\ufeff' + [head.join(','), ...rows.map(r => r.map(q).join(','))].join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = name; a.click();
}

// ---- RSVPs ----
let rsvps = [];
const ATT = { yes: 'Attending', maybe: 'Maybe', no: 'Declined' };
async function loadRsvps() { const r = await db.from('rsvps').select('*').eq('event_id', EID).order('created_at', { ascending: false }); rsvps = r.data || []; drawRsvps(); }
function drawRsvps() {
  const n = a => rsvps.filter(r => r.attending === a).reduce((s, r) => s + r.number_of_guests, 0);
  $('#sum').textContent = `Attending: ${n('yes')} people · Maybe: ${n('maybe')} · Declined: ${rsvps.filter(r => r.attending === 'no').length} replies`;
  const q = $('#rq').value.toLowerCase(), f = $('#rf').value;
  const list = rsvps.filter(r => (!f || r.attending === f) && (r.full_name + ' ' + (r.message || '')).toLowerCase().includes(q));
  $('#rsvpList').innerHTML = '<table><tr><th>Name</th><th>Reply</th><th>Guests</th><th>Message</th><th>Date</th><th></th></tr>' +
    list.map(r => `<tr><td>${esc(r.full_name)}</td><td><span class="badge ${r.attending}">${ATT[r.attending]}</span></td><td>${r.number_of_guests}</td><td>${esc(r.message || '')}</td><td>${new Date(r.created_at).toLocaleDateString()}</td><td><button class="danger" data-id="${r.id}">✕</button></td></tr>`).join('') + '</table>';
  $$('#rsvpList button').forEach(b => (b.onclick = async () => { if (confirm('Delete reply?')) { await db.from('rsvps').delete().eq('id', b.dataset.id); loadRsvps(); loadStats(); } }));
}
$('#rq').oninput = drawRsvps; $('#rf').onchange = drawRsvps;
$('#csv').onclick = () => dl('rsvps.csv', ['name', 'reply', 'guests', 'message', 'date'], rsvps.map(r => [r.full_name, r.attending, r.number_of_guests, r.message, r.created_at]));

// ---- Overview ----
async function loadStats() {
  const [g, r, s] = await Promise.all([db.from('guests').select('*').eq('event_id', EID), db.from('rsvps').select('*').eq('event_id', EID), db.from('settings').select('wedding_date').eq('event_id', EID).single()]);
  const guests = g.data || [], rs = r.data || [], d = s.data?.wedding_date;
  const sum = a => rs.filter(x => x.attending === a).reduce((n, x) => n + x.number_of_guests, 0);
  const replied = new Set(rs.map(x => x.full_name.trim().toLowerCase()));
  const pending = guests.filter(x => ![x.full_name, x.full_name_am].some(v => v && replied.has(v.trim().toLowerCase())));
  const days = d ? Math.max(0, Math.ceil((new Date(d) - Date.now()) / 864e5)) : '—';
  $('#stats').innerHTML = [[days, 'Days to go'], [guests.length, 'Guests on list'], [rs.length, 'Replies received'], [sum('yes'), 'People attending'], [sum('maybe'), 'Maybe'], [rs.filter(x => x.attending === 'no').length, 'Declined']]
    .map(([n, l]) => `<div class="stat"><b>${n}</b><span>${l}</span></div>`).join('');
  $('#pending').innerHTML = guests.length
    ? `<h3 class="grp">Not replied yet (${pending.length})</h3><div class="chips">${pending.map(x => `<span>${esc(x.full_name)}</span>`).join('') || '<em>Everyone has replied 🎉</em>'}</div>`
    : '<p class="lead">Add your guests in the Guests tab to see who has not replied yet.</p>';
}
$('#copyGeneral').onclick = () => { navigator.clipboard.writeText((() => { const u = new URL('index.html', location.href); u.searchParams.set('e', EV.slug); return u.href; })()); toast('Link copied ✓'); };

// ---- Guest QR passes ----
function guestUrl(g) { const u = new URL('index.html', location.href); u.searchParams.set('e', EV.slug); u.searchParams.set('guest', g.full_name); if (g.full_name_am) u.searchParams.set('guest_am', g.full_name_am); u.searchParams.set('id', g.id); u.searchParams.set('seats', g.seats || 1); return u.href; }
const passOf = g => passCanvas({ name: g.full_name_am && g.full_name_am !== g.full_name ? g.full_name + ' · ' + g.full_name_am : g.full_name, seats: g.seats || 1, title: [SET.couple_name_1, SET.couple_name_2].filter(Boolean).join(' & '), sub: SET.venue_name || '', id: g.id });
let qrGuest = null;
async function openQr(g) { qrGuest = g; await document.fonts?.ready; $('#qrHold').replaceChildren(passOf(g)); $('#qrModal').hidden = false; }
$('#qrDl').onclick = () => { const a = document.createElement('a'); a.href = $('#qrHold canvas').toDataURL('image/png'); a.download = 'pass-' + (qrGuest.full_name || 'guest').replace(/\W+/g, '_') + '.png'; a.click(); };
$('#qrCopy').onclick = () => { navigator.clipboard.writeText(guestUrl(qrGuest)); toast('Invitation link copied ✓'); };
$('#qrClose').onclick = () => ($('#qrModal').hidden = true);
$('#qrModal').onclick = e => { if (e.target.id === 'qrModal') $('#qrModal').hidden = true; };
$('#printAll').onclick = async () => {
  const r = await db.from('guests').select('*').eq('event_id', EID).order('created_at'), list = r.data || []; if (!list.length) return toast('No guests yet');
  await document.fonts?.ready;
  $('#printArea').innerHTML = list.map(g => `<div class="pcard"><img alt="" src="${passOf(g).toDataURL('image/png')}"></div>`).join('');
  setTimeout(() => print(), 300);
};

// ---- Check-in scanner (entrance / dinner) ----
let scanner = null, lastScan = '', lastAt = 0;
$('#scanBtn').onclick = async () => {
  if (scanner) { await scanner.stop().catch(() => {}); scanner = null; $('#scanBtn').textContent = 'Start camera'; return; }
  scanner = new Html5Qrcode('reader');
  try { await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: 240 }, handleScan); $('#scanBtn').textContent = 'Stop camera'; }
  catch (e) { toast('Camera error: ' + e); scanner = null; }
};
$('#manualBtn').onclick = () => { handleScan($('#manual').value.trim(), true); $('#manual').value = ''; };
const showScan = (kind, title, sub) => { $('#scanResult').innerHTML = `<div class="scan ${kind}"><b>${esc(title)}</b><span>${esc(sub)}</span></div>`; navigator.vibrate?.(kind === 'ok' ? 80 : [120, 60, 120]); };
async function handleScan(text, force) {
  const now = Date.now(); if (!force && text === lastScan && now - lastAt < 3500) return; lastScan = text; lastAt = now;
  const id = (text.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i) || [])[0];
  if (!id) return showScan('bad', 'Not a valid pass', text.slice(0, 40));
  const col = $('#scanMode').value, label = col === 'dinner_at' ? 'Dinner' : 'Entrance';
  const { data: g, error } = await db.from('guests').select('*').eq('event_id', EID).eq('id', id).maybeSingle();
  if (error || !g) return showScan('bad', 'Guest not found', error ? error.message : '');
  if (g[col]) return showScan('warn', g.full_name + ' — already used', `${label} was scanned ${new Date(g[col]).toLocaleString()}`);
  const { error: e2 } = await db.from('guests').update({ [col]: new Date().toISOString() }).eq('id', id);
  if (e2) return showScan('bad', e2.message, '');
  showScan('ok', g.full_name, `${label} ✓ · ${g.seats || 1} seat(s)`); loadScanStats();
}
async function loadScanStats() {
  const r = await db.from('guests').select('*').eq('event_id', EID), gs = r.data || [];
  const seats = a => a.reduce((n, g) => n + (g.seats || 1), 0), inn = gs.filter(g => g.checked_in_at), din = gs.filter(g => g.dinner_at);
  $('#scanStats').innerHTML = `<div class="stats"><div class="stat"><b>${inn.length}/${gs.length}</b><span>Checked in</span></div><div class="stat"><b>${seats(inn)}</b><span>People inside</span></div><div class="stat"><b>${din.length}</b><span>Dinner passes used</span></div></div><h3 class="grp">Recent check-ins</h3>` +
    (inn.sort((a, b) => b.checked_in_at.localeCompare(a.checked_in_at)).slice(0, 8).map(g => `<div class="row"><span>${esc(g.full_name)} · ${new Date(g.checked_in_at).toLocaleTimeString()}</span><button data-undo="${g.id}">Undo</button></div>`).join('') || '<p class="lead">Nobody yet.</p>');
  $$('[data-undo]').forEach(b => (b.onclick = async () => { await db.from('guests').update({ checked_in_at: null }).eq('id', b.dataset.undo); loadScanStats(); }));
}

// ---- Photos sent by guests ----
async function loadGuestPhotos() {
  const r = await db.from('guest_photos').select('*').eq('event_id', EID).order('created_at', { ascending: false }), list = r.data || [];
  $('#gpSum').textContent = r.error ? r.error.message : `${list.length} / ${EV.max_guest_photos ?? 60} photos${list.length ? '' : ' — none yet. Turn sharing on in Details > Display.'}`;
  $('#gpGrid').innerHTML = list.map(p => `<figure><a href="${esc(p.url)}" target="_blank" rel="noopener"><img loading="lazy" src="${esc(p.url)}" alt=""></a><figcaption>${esc(p.guest_name || '')}<br><small>${new Date(p.created_at).toLocaleString()}</small></figcaption><button class="danger" data-id="${p.id}" data-u="${esc(p.url)}">Delete</button></figure>`).join('');
  $$('#gpGrid button').forEach(b => (b.onclick = async () => {
    if (!confirm('Delete this photo?')) return;
    await db.storage.from('guest-photos').remove([decodeURIComponent(b.dataset.u.split('/guest-photos/')[1])]);
    await db.from('guest_photos').delete().eq('id', b.dataset.id); loadGuestPhotos();
  }));
}

initToolbar(); boot();
