let S = {}, photos = [], heroPics = [], tracks = [], idx = 0, slideIdx = 0, slideTimer;
const QS = new URLSearchParams(location.search), GUEST = QS.get('guest'), GUEST_AM = QS.get('guest_am'), GID = QS.get('id'), GSEATS = +QS.get('seats') || 1;
const SLUG = QS.get('e') || 'main'; let EID = null, EV = null;   // which wedding (?e=link-name)
const tx = k => (lang === 'am' && S[k + '_am']) || S[k] || '';          // translated field with fallback
const pick = k => S[k + '_' + lang] || S[k + '_en'] || '';
const nameHtml = n => { const [a, ...r] = (n || '').trim().split(/\s+/); return `<b>${esc(a || '')}</b><small>${esc(r.join(' '))}</small>`; };
const toast = m => { const e = $('#toast'); e.textContent = m; e.hidden = false; setTimeout(() => (e.hidden = true), 2200); };

function render() {
  $$('.n1').forEach(e => (e.innerHTML = nameHtml(tx('couple_name_1'))));
  $$('.n2').forEach(e => (e.innerHTML = nameHtml(tx('couple_name_2'))));
  $$('[data-f]').forEach(e => (e.textContent = tx(e.dataset.f)));
  $$('[data-l]').forEach(e => (e.textContent = pick(e.dataset.l)));
  $('#guestName').textContent = (lang === 'am' && GUEST_AM) || GUEST || t('guest');
  const d = S.wedding_date && new Date(S.wedding_date);
  $$('.date').forEach(e => (e.textContent = S['date_text_' + lang] || (d ? d.toLocaleString(lang === 'am' ? 'am-ET' : 'en-US', { dateStyle: 'full', timeStyle: 'short' }) : '')));
  $('#story').hidden = !pick('story'); $('#scripture').hidden = !pick('scripture');
  $('#map').href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent((S.venue_name || '') + ' ' + (S.venue_address || ''));
  const sch = S['schedule_' + lang]?.length ? S['schedule_' + lang] : S.schedule_en || [];
  $('#tl').innerHTML = sch.map(e => { const ti = e.title || e.time || '', tm = e.title ? e.time : ''; return `<li class="reveal"><time>${esc(tm)}</time><div><h3>${esc(ti)}</h3><p>${esc(e.desc)}</p></div></li>`; }).join('');
  $('#rail').innerHTML = photos.map(p => `<figure class="card" style="--img:url('${esc(p.url)}');--pos:50% ${p.focus ?? 30}%"><img loading="lazy" decoding="async" src="${esc(p.url)}" alt=""><figcaption>${esc(p['caption_' + lang] || p.caption_en || '')}</figcaption></figure>`).join('');
  $('#gallery').hidden = !photos.length;
  [1, 2].forEach(n => { const u = S['couple_photo_' + n], el = $('#p' + n), im = $('img', el); el.style.setProperty('--img', u ? `url("${u}")` : 'none'); el.style.setProperty('--pos', S['couple_photo_' + n + '_pos'] || '50% 30%'); im.hidden = !u; if (u) im.src = u; });
  $('#couple').hidden = !(S.couple_photo_1 || S.couple_photo_2);
  const gm = S.guest_upload, canUp = EV?.status === 'active' && (gm === 'anyone' || gm === 'guests'), needLink = gm === 'guests' && !GID;
  $('#share-photos').hidden = !(canUp || S.photo_group_link);
  $('#gpPick').hidden = !canUp || needLink; $('#gpNameBox').hidden = !canUp || needLink || !!GID;
  $('#gpMsg').textContent = canUp && needLink ? t('shareNeedLink') : '';
  const gl = $('#gpGroup'); gl.hidden = !S.photo_group_link; gl.href = S.photo_group_link || '#';
  tick(); observe(); buildDots(); calLinks();
}
function tick() {
  if (!S.wedding_date) return;
  const ms = Math.max(0, new Date(S.wedding_date) - Date.now()) / 1000;
  if (ms <= 0) { $('#count').innerHTML = `<p class="lead">${t('done')}</p>`; return; }
  const v = [ms / 86400, (ms % 86400) / 3600, (ms % 3600) / 60, ms % 60].map(Math.floor);
  $('#count').innerHTML = ['d', 'h', 'm', 's'].map((k, i) => `<div><b>${String(v[i]).padStart(2, '0')}</b><span>${t(k)}</span></div>`).join('');
}
function observe() {
  const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('in')), { threshold: 0.15 });
  $$('.reveal:not(.in)').forEach(e => io.observe(e));
}

// ---- Background slideshow (fixed behind every section) ----
function renderHero() {
  const list = heroPics.map(p => ({ url: p.url, pos: `50% ${p.focus ?? 30}%` }));
  if (!list.length && S.hero_photo) list.push({ url: S.hero_photo, pos: S.hero_photo_pos || '50% 30%' });
  if (!list.length && photos[0]) list.push({ url: photos[0].url, pos: `50% ${photos[0].focus ?? 30}%` });
  $('#bg').hidden = !list.length; document.body.classList.toggle('has-bg', list.length > 0);
  $('#slides').innerHTML = list.map((x, i) => `<div class="slide" data-u="${esc(x.url)}" style="${i ? '' : `--img:url('${esc(x.url)}');`}--pos:${esc(x.pos)}"></div>`).join('');
  setTimeout(() => $$('#slides .slide').forEach(s => s.style.setProperty('--img', `url('${s.dataset.u}')`)), 2500);
  $('#pager').innerHTML = list.length > 1 ? list.map(() => '<i></i>').join('') : '';
  clearInterval(slideTimer); showSlide(0, false);
  if (list.length > 1) slideTimer = setInterval(() => showSlide(slideIdx + 1), 5500);
}
function showSlide(i, animate = true) {
  const sl = $$('#slides .slide'); if (!sl.length) return;
  slideIdx = (i + sl.length) % sl.length;
  sl.forEach((e, k) => e.classList.toggle('on', k === slideIdx));
  $$('#pager i').forEach((e, k) => e.classList.toggle('on', k === slideIdx));
  if (animate) { const f = $('#frame'); f.classList.remove('flip'); void f.offsetWidth; f.classList.add('flip'); }
}
// ---- Flowers in the corners of every section ----
$$('section, #cover').forEach(sec => sec.insertAdjacentHTML('beforeend', '<svg class="flora tl" aria-hidden="true"><use href="#floral"/></svg><svg class="flora br" aria-hidden="true"><use href="#floral"/></svg>'));

// ---- Photo slider ----
const rail = $('#rail');
const step = () => (rail.querySelector('.card')?.offsetWidth || 260) + 20;
$('#prev').onclick = () => rail.scrollBy({ left: -step(), behavior: 'smooth' });
$('#next').onclick = () => rail.scrollBy({ left: step(), behavior: 'smooth' });

// ---- Music ----
const au = new Audio();
function load(n) { if (!tracks.length) return; idx = (n + tracks.length) % tracks.length; au.src = tracks[idx].url; $('#mt').textContent = tracks[idx].title; }
au.onplay = () => { $('#pp').textContent = '❚❚'; $('#player').classList.add('playing'); };
au.onpause = () => { $('#pp').textContent = '▶'; $('#player').classList.remove('playing'); };
au.onended = () => { load(idx + 1); au.play(); };
$('#pp').onclick = () => (au.paused ? au.play().catch(() => {}) : au.pause());
$('#nx').onclick = () => { load(idx + 1); au.play(); };
$('#pv').onclick = () => { load(idx - 1); au.play(); };

// ---- Cover ----
$('#open').onclick = () => {
  document.body.classList.remove('lock'); $('#cover').classList.add('gone');
  if (S.music_autoplay && tracks.length) au.play().catch(() => {});
  setTimeout(() => ($('#cover').hidden = true), 1000);
};

// ---- RSVP ----
const gn = $('#gn');
$('#gm').onclick = () => (gn.value = Math.max(0, +gn.value - 1));
$('#gp').onclick = () => (gn.value = Math.min(20, +gn.value + 1));
$('#rsvpForm').onchange = e => { if (e.target.name === 'attending') $('#guestsRow').hidden = e.target.value === 'no'; };
$('#rsvpForm').onsubmit = async e => {
  e.preventDefault(); const f = new FormData(e.target), btn = $('button.btn', e.target), att = f.get('attending');
  btn.disabled = true;
  const { error } = await db.from('rsvps').insert({ event_id: EID, full_name: f.get('full_name'), attending: att, number_of_guests: att === 'no' ? 0 : +f.get('number_of_guests'), message: f.get('message') });
  btn.disabled = false;
  if (error) return ($('#rsvpMsg').textContent = error.message);
  e.target.hidden = true; $('#done').hidden = false; confetti();
};
function confetti() {
  for (let i = 0; i < 46; i++) {
    const c = document.createElement('i'); c.className = 'confetti';
    c.style.cssText = `left:${Math.random() * 100}vw;background:${['var(--ac)', '#fff', '#e8c4a0', '#c97b84'][i % 4]};animation-delay:${Math.random() * 0.6}s;animation-duration:${2 + Math.random() * 1.6}s`;
    document.body.append(c); setTimeout(() => c.remove(), 4400);
  }
}

// ---- Guests send photos to the couple ----
$('#gpFile').onchange = async e => {
  const files = [...e.target.files].slice(0, 5); e.target.value = ''; if (!files.length) return;
  const msg = $('#gpMsg');
  for (const [i, f] of files.entries()) {
    msg.textContent = `${t('shareSending')} ${i + 1}/${files.length}…`;
    try {
      const small = await shrinkImage(f, 1600, 300 * 1024);
      const path = `${EID}/${GID || 'anon'}/${crypto.randomUUID()}.jpg`;
      const up = await db.storage.from('guest-photos').upload(path, small, { contentType: 'image/jpeg', cacheControl: '31536000' });
      if (up.error) throw up.error;
      const url = db.storage.from('guest-photos').getPublicUrl(path).data.publicUrl;
      const ins = await db.from('guest_photos').insert({ event_id: EID, guest_id: GID || null, guest_name: $('#gpName').value, url });
      if (ins.error) throw ins.error;
    } catch (x) { msg.textContent = /row-level|policy|Unauthorized/i.test(x.message) ? t('shareDenied') : x.message; return; }
  }
  msg.textContent = t('shareDone'); confetti();
};

// ---- Guest pass (QR) ----
async function openPass() {
  await document.fonts?.ready;
  const d = S.wedding_date && new Date(S.wedding_date);
  const c = passCanvas({ name: (lang === 'am' && GUEST_AM) || GUEST || '', seats: GSEATS, id: GID,
    title: [tx('couple_name_1'), tx('couple_name_2')].filter(Boolean).join(' & '),
    sub: S['date_text_' + lang] || (d ? d.toLocaleDateString(lang === 'am' ? 'am-ET' : 'en-US', { dateStyle: 'long' }) : '') });
  $('#passHold').replaceChildren(c); $('#passModal').hidden = false;
}
$('#passBtn').hidden = !GID; $('#myPass').hidden = !GID;
$('#passBtn').onclick = openPass; $('#myPass').onclick = openPass;
$('#passX').onclick = () => ($('#passModal').hidden = true);
$('#passModal').onclick = e => { if (e.target.id === 'passModal') $('#passModal').hidden = true; };
$('#passDl').onclick = () => { const a = document.createElement('a'); a.href = $('#passHold canvas').toDataURL('image/png'); a.download = 'invitation-pass.png'; a.click(); };

// ---- Section dots + scroll progress ----
const secLabel = s => s.dataset.label || s.querySelector('h2:not(.sub)')?.textContent || s.querySelector('.eyebrow')?.textContent || s.id;
let curSec = 'hero';
const markDot = () => $$('#dots button').forEach(b => b.classList.toggle('on', b.dataset.s === curSec));
function buildDots() {
  $('#dots').innerHTML = $$('section:not([hidden])').map(s => `<button data-s="${s.id}" data-tip="${esc(secLabel(s))}" aria-label="${esc(secLabel(s))}"></button>`).join('');
  markDot();
}
$('#dots').onclick = e => { const b = e.target.closest('button'); if (b) $('#' + b.dataset.s).scrollIntoView({ behavior: 'smooth' }); };
const secIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { curSec = e.target.id; document.body.classList.toggle('deep', curSec !== 'hero'); markDot(); } }), { rootMargin: '-45% 0px -45% 0px' });
$$('section').forEach(s => secIO.observe(s));
addEventListener('scroll', () => { const h = document.documentElement; $('#progress').style.width = (h.scrollTop / (h.scrollHeight - h.clientHeight || 1)) * 100 + '%'; }, { passive: true });

// ---- Add to calendar (event assumed to last 4 hours) ----
function calLinks() {
  if (!S.wedding_date) return;
  const st = new Date(S.wedding_date), en = new Date(+st + 4 * 36e5), f = x => x.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const ic = x => x.replace(/[,;\\]/g, '\\$&');
  const title = [tx('couple_name_1'), tx('couple_name_2')].filter(Boolean).join(' & ') + (lang === 'am' ? ' — ሠርግ' : ' — Wedding');
  const where = [tx('venue_name'), tx('venue_address')].filter(Boolean).join(', ');
  $('#gcal').href = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(title) + '&dates=' + f(st) + '/' + f(en) + '&location=' + encodeURIComponent(where);
  $('#ics').onclick = () => {
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:' + Date.now() + '@wedding', 'DTSTAMP:' + f(new Date()), 'DTSTART:' + f(st), 'DTEND:' + f(en), 'SUMMARY:' + ic(title), 'LOCATION:' + ic(where), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'wedding.ics'; a.click();
  };
}
// ---- Share ----
$('#share').onclick = async () => {
  const url = location.origin + location.pathname + '?e=' + SLUG;
  try { if (navigator.share) await navigator.share({ title: document.title, url }); else { await navigator.clipboard.writeText(url); toast(t('copied')); } } catch {}
};

// ---- Gallery: drag with the mouse + click to open the lightbox ----
let drag = null, moved = false, lbi = 0;
rail.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') { drag = { x: e.clientX, left: rail.scrollLeft }; moved = false; } });
addEventListener('pointermove', e => {
  if (!drag) return; const dx = e.clientX - drag.x;
  if (Math.abs(dx) > 5) { moved = true; rail.style.scrollSnapType = 'none'; rail.style.scrollBehavior = 'auto'; }
  if (moved) rail.scrollLeft = drag.left - dx;
});
addEventListener('pointerup', () => { if (drag) { drag = null; rail.style.scrollSnapType = ''; rail.style.scrollBehavior = ''; } });
rail.addEventListener('click', e => { if (moved) { moved = false; return; } const c = e.target.closest('.card'); if (c) openLb($$('.card', rail).indexOf(c)); });
const lb = $('#lb');
function openLb(i) {
  lbi = (i + photos.length) % photos.length;
  $('#lbimg').src = photos[lbi].url; $('#lbcap').textContent = photos[lbi]['caption_' + lang] || photos[lbi].caption_en || '';
  lb.hidden = false; document.body.classList.add('lock');
}
const closeLb = () => { lb.hidden = true; document.body.classList.remove('lock'); };
lb.onclick = e => { if (e.target === lb || e.target.id === 'lbx') closeLb(); };
$('#lbp').onclick = () => openLb(lbi - 1); $('#lbn').onclick = () => openLb(lbi + 1);
addEventListener('keydown', e => { if (lb.hidden) return; if (e.key === 'Escape') closeLb(); if (e.key === 'ArrowLeft') openLb(lbi - 1); if (e.key === 'ArrowRight') openLb(lbi + 1); });

// ---- Tilt on the groom / bride cards ----
$$('.pic').forEach(p => {
  p.onmousemove = e => { const r = p.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5; p.style.transform = `perspective(700px) rotateY(${x * 10}deg) rotateX(${-y * 10}deg) translateY(-6px)`; };
  p.onmouseleave = () => (p.style.transform = '');
});

(async () => {
  initToolbar(render);
  if (GUEST) { $('[name=full_name]').value = GUEST; $('#gpName').value = GUEST; }
  if (GID) gn.value = GSEATS;
  const evr = await db.from('events').select('*').eq('slug', SLUG).maybeSingle();
  if (!evr.data) { $('#cover').hidden = true; $('#na').hidden = false; return; }   // unknown or unpublished link
  EV = evr.data; EID = EV.id;
  const [s, p, m] = await Promise.all([
    db.from('settings').select('*').eq('event_id', EID).maybeSingle(),
    db.from('photos').select('*').eq('event_id', EID).order('sort_order').order('created_at'),
    db.from('music_tracks').select('*').eq('event_id', EID).order('sort_order')
  ]);
  [['settings', s], ['photos', p], ['music', m]].forEach(([n, r]) => r.error && console.warn('Supabase', n, r.error.message));
  S = s.data || {}; const all = p.data || []; photos = all.filter(x => x.section !== 'hero'); heroPics = all.filter(x => x.section === 'hero'); tracks = m.data || [];
  if (EV.status !== 'active') { $('#rsvpForm').hidden = true; $('#rsvpClosed').hidden = false; $('#rsvp > .lead').hidden = true; }   // archived: RSVPs closed
  if (!localStorage.font && S.default_font) setFont(S.default_font);
  if (S.accent_color) { const r = document.documentElement.style; r.setProperty('--ac', S.accent_color); r.setProperty('--line', S.accent_color + '55'); }
  const cv = S.cover_photo || heroPics[0]?.url;
  if (cv) { const c = $('#coverBg'); c.style.setProperty('--img', `url("${cv}")`); c.style.setProperty('--pos', S.cover_photo_pos || '50% 30%'); c.classList.add('on'); }
  document.body.classList.toggle('fit-cover', S.photo_fit === 'cover');
  document.title = [S.couple_name_1, S.couple_name_2].filter(Boolean).join(' & ') || document.title;
  // browser-tab icon: the couple's initials
  const mono = [S.couple_name_1, S.couple_name_2].map(n => (n || '').trim().charAt(0).toUpperCase()).filter(Boolean).join('&amp;');
  if (mono) { const fs = mono.length > 6 ? 19 : 24, svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="31" fill="#0c1b2e"/><circle cx="32" cy="32" r="27" fill="none" stroke="#d9b56a" stroke-width="2"/><text x="32" y="${fs > 20 ? 40 : 38}" font-size="${fs}" font-family="Georgia,serif" font-style="italic" text-anchor="middle" fill="#f4efe6">${mono}</text></svg>`; $('link[rel=icon]').href = 'data:image/svg+xml,' + encodeURIComponent(svg); }
  $('#player').hidden = !tracks.length; load(0); render(); renderHero(); setInterval(tick, 1000);
})();
