const db = supabase.createClient(CFG.URL, CFG.KEY);
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const THEME_COLORS = { midnight: ['#0c1b2e', '#c9a45c'], rose: ['#fbf3ef', '#b5707a'], sage: ['#f2f3ea', '#7a8f63'], wine: ['#260d16', '#d4a373'], sand: ['#f5ecdf', '#b5603c'] };
const THEMES = Object.keys(THEME_COLORS);
const UI = {
  en: { invited: 'You are invited to our wedding', dear: 'Dear', guest: 'Guest', open: 'Open invitation', with: 'Together with our families', couple: 'The Couple', groom: 'The Groom', bride: 'The Bride',
    story: 'Our Story', schedule: 'The Day', gallery: 'Our Moments', venue: 'The Venue', rsvp: 'Kindly Reply', rsvpSub: 'Let us know if you can celebrate with us',
    d: 'Days', h: 'Hours', m: 'Minutes', s: 'Seconds', name: 'Full name', yes: 'Joyfully accept', no: 'Regretfully decline', maybe: 'Not sure yet',
    guests: 'Number of guests', msg: 'A message for the couple', send: 'Send reply', thanks: 'Thank you! Your reply was received.', map: 'Open in Maps', bye: 'With love & gratitude', gcal: 'Google Calendar', ics: 'Apple / Outlook', share: 'Share invitation', copied: 'Link copied', done: 'We are married! Thank you for celebrating with us.', pass: 'My pass', passT: 'Your invitation pass', passH: 'Show this QR code at the entrance and at dinner.', dl: 'Download', close: 'Close', rsvpClosed: 'RSVPs are now closed. Thank you for celebrating with us!', shareT: 'Share Your Photos', shareH: 'Send your favourite moments from the celebration straight to the couple.', sharePick: 'Choose photos', shareSending: 'Sending', shareDone: 'Thank you! Your photos were sent to the couple. 💛', shareGroup: 'Join our Telegram photo group', shareNeedLink: 'Open your personal invitation link to share photos.', shareDenied: 'Photo sharing is not available right now.' },
  am: { invited: 'ወደ ሠርጋችን በክብር ተጋብዘዋል', dear: 'ውድ', guest: 'እንግዳችን', open: 'ግብዣውን ይክፈቱ', with: 'ከቤተሰቦቻችን ጋር', couple: 'ጥንዶቹ', groom: 'ሙሽራው', bride: 'ሙሽሪት',
    story: 'ታሪካችን', schedule: 'የዕለቱ ፕሮግራም', gallery: 'ትውስታዎቻችን', venue: 'የሠርጉ ቦታ', rsvp: 'ምላሽ ይስጡን', rsvpSub: 'ከእኛ ጋር ለመደሰት መምጣትዎን ያሳውቁን',
    d: 'ቀን', h: 'ሰዓት', m: 'ደቂቃ', s: 'ሰከንድ', name: 'ሙሉ ስም', yes: 'በደስታ እመጣለሁ', no: 'አልመጣም', maybe: 'ገና አልወሰንኩም',
    guests: 'የእንግዶች ብዛት', msg: 'ለጥንዶቹ መልእክት', send: 'ምላሽ ላክ', thanks: 'እናመሰግናለን! ምላሽዎ ደርሶናል።', map: 'በካርታ ክፈት', bye: 'በፍቅር እና በምስጋና', gcal: 'ጎግል ካሌንደር', ics: 'አፕል / አውትሉክ', share: 'ግብዣውን አጋራ', copied: 'ሊንኩ ተቀድቷል', done: 'ተጋብተናል! ደስታችንን ስለተጋራችሁ እናመሰግናለን።', pass: 'የእኔ መግቢያ ካርድ', passT: 'የግብዣ መግቢያ ካርድዎ', passH: 'ይህን QR ኮድ በመግቢያው እና በእራት ጊዜ ያሳዩ።', dl: 'አውርድ', close: 'ዝጋ', rsvpClosed: 'ምላሽ መቀበል ተዘግቷል። ደስታችንን ስለተጋራችሁ እናመሰግናለን!', shareT: 'ፎቶዎችዎን ያጋሩ', shareH: 'ከበዓሉ የሚወዷቸውን ጊዜያት በቀጥታ ለጥንዶቹ ይላኩ።', sharePick: 'ፎቶ ይምረጡ', shareSending: 'በመላክ ላይ', shareDone: 'እናመሰግናለን! ፎቶዎችዎ ለጥንዶቹ ተልከዋል። 💛', shareGroup: 'የቴሌግራም የፎቶ ቡድናችንን ይቀላቀሉ', shareNeedLink: 'ፎቶ ለማጋራት የግል የግብዣ ሊንክዎን ይክፈቱ።', shareDenied: 'ፎቶ ማጋራት አሁን አይገኝም።' }
};
let lang = localStorage.lang || 'en';
const t = k => UI[lang][k] || k;
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

const FONTS = {
  classic:  { label: 'Classic',  serif: "'Cormorant Garamond','Noto Serif Ethiopic',serif", sans: "'Jost','Noto Sans Ethiopic',sans-serif", script: "'Pinyon Script',cursive", url: '' },
  romantic: { label: 'Romantic', serif: "'Playfair Display','Abyssinica SIL','Noto Serif Ethiopic',serif", sans: "'Lato','Noto Sans Ethiopic',sans-serif", script: "'Great Vibes',cursive", url: 'family=Playfair+Display:ital,wght@0,400;1,400&family=Lato:wght@300;400;700&family=Great+Vibes' },
  modern:   { label: 'Modern',   serif: "'DM Serif Display','Noto Serif Ethiopic',serif", sans: "'DM Sans','Noto Sans Ethiopic',sans-serif", script: "'Allura',cursive", url: 'family=DM+Serif+Display:ital@0;1&family=DM+Sans:wght@300;400;500&family=Allura' },
  elegant:  { label: 'Elegant',  serif: "'Cinzel','Noto Serif Ethiopic',serif", sans: "'Montserrat','Noto Sans Ethiopic',sans-serif", script: "'Parisienne',cursive", url: 'family=Cinzel:wght@400;600&family=Montserrat:wght@300;400;500&family=Parisienne' }
};
function setTheme(n) {   // used by the admin page only
  document.documentElement.dataset.theme = n; localStorage.theme = n;
  $$('[data-th]').forEach(b => b.classList.toggle('on', b.dataset.th === n));
}
function setFont(n) {    // used by the invitation (fonts load only when chosen)
  const f = FONTS[n] || FONTS.classic; n = FONTS[n] ? n : 'classic';
  if (f.url && !document.getElementById('f-' + n)) { const l = document.createElement('link'); l.id = 'f-' + n; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?' + f.url + '&display=swap'; document.head.append(l); }
  const r = document.documentElement.style; r.setProperty('--serif', f.serif); r.setProperty('--sans', f.sans); r.setProperty('--script', f.script);
  localStorage.font = n; $$('[data-font]').forEach(b => b.classList.toggle('on', b.dataset.font === n));
}
function applyUI() {
  document.documentElement.lang = lang;
  $$('[data-i18n]').forEach(e => (e.textContent = t(e.dataset.i18n)));
  $$('[data-lg]').forEach(b => b.classList.toggle('on', b.dataset.lg === lang));
}
// Top-right pill. Invitation (#tb has data-lang): font menu + language. Admin: theme dots.
function initToolbar(onLang) {
  const tb = $('#tb'), pub = !!tb.dataset.lang;
  tb.innerHTML = pub
    ? `<div class="fonts"><button id="fbtn" aria-label="Font style">Aa</button><div id="fmenu" hidden>${Object.entries(FONTS).map(([k, f]) => `<button data-font="${k}" style="font-family:${f.serif}">${f.label}</button>`).join('')}</div></div><div class="lg"><button data-lg="en">EN</button><button data-lg="am">አማ</button></div>`
    : '<div class="dots">' + THEMES.map(n => `<button data-th="${n}" aria-label="${n}" style="background:linear-gradient(135deg,${THEME_COLORS[n][0]} 50%,${THEME_COLORS[n][1]} 50%)"></button>`).join('') + '</div>';
  tb.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'fbtn') { $('#fmenu').hidden = !$('#fmenu').hidden; return; }
    if (b.dataset.font) { setFont(b.dataset.font); $('#fmenu').hidden = true; }
    if (b.dataset.th) setTheme(b.dataset.th);
    if (b.dataset.lg) { lang = localStorage.lang = b.dataset.lg; applyUI(); onLang && onLang(); }
  };
  if (pub) document.addEventListener('click', e => { if (!e.target.closest('.fonts')) $('#fmenu').hidden = true; });
  pub ? setFont(localStorage.font || 'classic') : setTheme(localStorage.theme || THEMES[0]);
  applyUI();
}

// ---- QR + pass card (needs the qrcode-generator script) ----
function qrCanvas(text, size = 320, pad = 16) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(), cell = Math.floor((size - pad * 2) / n), s = cell * n + pad * 2;
  const c = document.createElement('canvas'); c.width = c.height = s;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, s, s); x.fillStyle = '#111';
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect(pad + k * cell, pad + r * cell, cell, cell);
  return c;
}
function passCanvas({ name, seats, title, sub, id }) {
  const W = 640, H = 860, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#12263d'); g.addColorStop(1, '#0a121f');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#d9b56a'; x.lineWidth = 2; x.strokeRect(22, 22, W - 44, H - 44); x.lineWidth = 1; x.strokeRect(34, 34, W - 68, H - 68);
  const fit = (txt, font, max) => { let px = max; do { x.font = font.replace('#', px); px -= 2; } while (x.measureText(txt).width > W - 130 && px > 18); };
  x.textAlign = 'center'; x.fillStyle = '#d9b56a'; x.font = '500 22px Jost, sans-serif'; x.fillText('I N V I T A T I O N   P A S S', W / 2, 100);
  x.fillStyle = '#f4efe6'; fit(title, 'italic 300 #px "Cormorant Garamond","Noto Serif Ethiopic",serif', 56); x.fillText(title, W / 2, 175);
  x.fillStyle = '#c9d2dd'; fit(sub, '300 #px Jost,"Noto Sans Ethiopic",sans-serif', 22); x.fillText(sub, W / 2, 218);
  const q = qrCanvas('WED1:' + id, 380, 18); x.drawImage(q, (W - q.width) / 2, 262);
  x.fillStyle = '#f4efe6'; fit(name, 'italic 300 #px "Cormorant Garamond","Noto Serif Ethiopic",serif', 48); x.fillText(name, W / 2, 735);
  x.fillStyle = '#d9b56a'; x.font = '500 22px Jost, sans-serif'; x.fillText(seats + (seats > 1 ? ' SEATS' : ' SEAT'), W / 2, 788);
  return c;
}

// ---- Photo compressor (used by the admin uploads and by guest photo sharing) ----
const MB = 1024 * 1024;
async function shrinkImage(file, max, maxBytes) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Please use a JPG, PNG or WebP photo');
  if (file.size > 25 * MB) throw new Error('This photo is over 25 MB — please choose a smaller one');
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('This photo could not be read'); });
  let dim = Math.min(1, max / Math.max(bmp.width, bmp.height)), q = 0.85, blob;
  for (let i = 0; i < 14; i++) {
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * dim); c.height = Math.round(bmp.height * dim);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
    blob = await new Promise(r => c.toBlob(r, 'image/jpeg', q));
    if (blob.size <= maxBytes) break;
    if (q > 0.6) q -= 0.08; else dim *= 0.85;
  }
  if (blob.size > maxBytes * 1.5) throw new Error('This photo could not be made small enough');
  return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
}
