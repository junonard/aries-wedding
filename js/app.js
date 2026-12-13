let S = {}, photos = [], heroPics = [], tracks = [], idx = 0, slideIdx = 0, slideTimer;
const QS = new URLSearchParams(location.search), GUEST = QS.get('guest'), GUEST_AM = QS.get('guest_am');
const tx = k => (lang === 'am' && S[k + '_am']) || S[k] || '';  // translated field with fallback
const pick = k => S[k + '_' + lang] || S[k + '_en'] || '';
const nameHtml = n => { const [a, ...r] = (n || '').trim().split(/\s+/); return `<b>${esc(a || '')}</b><small>${esc(r.join(' '))}</small>`; };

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
  $('#rail').innerHTML = photos.map(p => `<figure class="card"><img loading="lazy" decoding="async" src="${esc(p.url)}" style="object-position:50% ${p.focus ?? 30}%" alt=""><figcaption>${esc(p['caption_' + lang] || p.caption_en || '')}</figcaption></figure>`).join('');
  $('#gallery').hidden = !photos.length;
[1, 2].forEach(n => { const u = S['couple_photo_' + n], el = $('#p' + n); el.style.backgroundImage = u ? `url("${u}")` : ''; el.style.backgroundPosition = S['couple_photo_' + n + '_pos'] || '50% 30%'; });
  $('#couple').hidden = !(S.couple_photo_1 || S.couple_photo_2);
  tick(); observe(); fit();
}
function tick() {
  if (!S.wedding_date) return;
  const ms = Math.max(0, new Date(S.wedding_date) - Date.now()) / 1000;
  const v = [ms / 86400, (ms % 86400) / 3600, (ms % 3600) / 60, ms % 60].map(Math.floor);
  $('#count').innerHTML = ['d', 'h', 'm', 's'].map((k, i) => `<div><b>${String(v[i]).padStart(2, '0')}</b><span>${t(k)}</span></div>`).join('');
}
// Safety net: if a section's content is taller than the screen, shrink that content to fit
function fit() {
  $$('section').forEach(sec => {
    if (sec.hidden) return;
    const kids = [...sec.children].filter(c => getComputedStyle(c).position !== 'absolute'); kids.forEach(c => (c.style.zoom = ''));
    const cs = getComputedStyle(sec), gap = parseFloat(cs.rowGap) || 0;
    const have = sec.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const need = kids.reduce((n, c) => n + c.getBoundingClientRect().height, 0) + gap * (kids.length - 1);
    if (need > have) kids.forEach(c => (c.style.zoom = Math.max(0.55, (have / need) * 0.97)));
  });
}
function observe() {
  const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('in')), { threshold: 0.15 });
  $$('.reveal:not(.in)').forEach(e => io.observe(e));
}

// ---- Hero slideshow: crossfade + the frame pulses in sync ----
function renderHero() {
  const list = heroPics.map(p => ({ url: p.url, pos: `50% ${p.focus ?? 30}%` }));
  if (!list.length && S.hero_photo) list.push({ url: S.hero_photo, pos: S.hero_photo_pos || '50% 30%' });
  if (!list.length && photos[0]) list.push({ url: photos[0].url, pos: `50% ${photos[0].focus ?? 30}%` });
  $('#heroImg').hidden = !list.length; $('#hero').classList.toggle('has-bg', list.length > 0);
  $('#slides').innerHTML = list.map(x => `<div class="slide" style="background-image:url('${esc(x.url)}');background-position:${esc(x.pos)}"></div>`).join('');
  $('#pager').innerHTML = list.length > 1 ? list.map(() => '<i></i>').join('') : '';
  clearInterval(slideTimer); showSlide(0, false);
  if (list.length > 1) slideTimer = setInterval(() => showSlide(slideIdx + 1), 5000);
}
function showSlide(i, animate = true) {
  const sl = $$('#slides .slide'); if (!sl.length) return;
  slideIdx = (i + sl.length) % sl.length;
  sl.forEach((e, k) => e.classList.toggle('on', k === slideIdx));
  $$('#pager i').forEach((e, k) => e.classList.toggle('on', k === slideIdx));
  if (animate) { const f = $('#heroImg'); f.classList.remove('flip'); void f.offsetWidth; f.classList.add('flip'); }
}
// ---- Flowers in the corners of every section ----
$$('section, #cover').forEach(sec => sec.insertAdjacentHTML('beforeend', '<svg class="flora tl" aria-hidden="true"><use href="#floral"/></svg><svg class="flora br" aria-hidden="true"><use href="#floral"/></svg>'));

// ---- Photo slider: arrows scroll one card ----
const rail = $('#rail');
const step = () => (rail.querySelector('.card')?.offsetWidth || 260) + 20;
$('#prev').onclick = () => rail.scrollBy({ left: -step(), behavior: 'smooth' });
$('#next').onclick = () => rail.scrollBy({ left: step(), behavior: 'smooth' });

// ---- Music ----
const au = new Audio();
function load(n) { if (!tracks.length) return; idx = (n + tracks.length) % tracks.length; au.src = tracks[idx].url; $('#mt').textContent = tracks[idx].title; }
au.onplay = () => ($('#pp').textContent = '❚❚'); au.onpause = () => ($('#pp').textContent = '▶');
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
$('#rsvpForm').onsubmit = async e => {
  e.preventDefault(); const f = new FormData(e.target);
  const { error } = await db.from('rsvps').insert({ full_name: f.get('full_name'), attending: f.get('attending'), number_of_guests: +f.get('number_of_guests'), message: f.get('message') });
  $('#rsvpMsg').textContent = error ? error.message : t('thanks');
  if (!error) e.target.reset();
};

(async () => {
  initToolbar(render);
  if (GUEST) $('[name=full_name]').value = GUEST;
  const [s, p, m] = await Promise.all([
    db.from('settings').select('*').eq('id', 1).single(),
    db.from('photos').select('*').order('sort_order').order('created_at'),
    db.from('music_tracks').select('*').order('sort_order')
  ]);
  [['settings', s], ['photos', p], ['music', m]].forEach(([n, r]) => r.error && console.warn('Supabase', n, r.error.message));
  S = s.data || {}; const all = p.data || []; photos = all.filter(x => x.section !== 'hero'); heroPics = all.filter(x => x.section === 'hero'); tracks = m.data || [];
  if (!localStorage.theme) setTheme(THEMES[S.active_theme_index] || THEMES[0]);
  document.title = [S.couple_name_1, S.couple_name_2].filter(Boolean).join(' & ') || document.title;
  $('#player').hidden = !tracks.length; load(0); render(); renderHero(); setInterval(tick, 1000);
})();
window.addEventListener('resize', fit);
document.fonts && document.fonts.ready.then(fit);
