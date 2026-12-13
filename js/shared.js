const db = supabase.createClient(CFG.URL, CFG.KEY);
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const THEME_COLORS = { midnight: ['#0c1b2e', '#c9a45c'], rose: ['#fbf3ef', '#b5707a'], sage: ['#f2f3ea', '#7a8f63'], wine: ['#260d16', '#d4a373'], sand: ['#f5ecdf', '#b5603c'] };
const THEMES = Object.keys(THEME_COLORS);
const UI = {
  en: { invited: 'You are invited to our wedding', dear: 'Dear', guest: 'Guest', open: 'Open invitation', with: 'Together with our families', couple: 'The Couple', groom: 'The Groom', bride: 'The Bride',
    story: 'Our Story', schedule: 'The Day', gallery: 'Our Moments', venue: 'The Venue', rsvp: 'Kindly Reply', rsvpSub: 'Let us know if you can celebrate with us',
    d: 'Days', h: 'Hours', m: 'Minutes', s: 'Seconds', name: 'Full name', yes: 'Joyfully accept', no: 'Regretfully decline', maybe: 'Not sure yet',
    guests: 'Number of guests', msg: 'A message for the couple', send: 'Send reply', thanks: 'Thank you! Your reply was received.', map: 'Open in Maps', bye: 'With love & gratitude', gcal: 'Google Calendar', ics: 'Apple / Outlook', share: 'Share invitation', copied: 'Link copied', done: 'We are married! Thank you for celebrating with us.' },
  am: { invited: 'ወደ ሠርጋችን በክብር ተጋብዘዋል', dear: 'ውድ', guest: 'እንግዳችን', open: 'ግብዣውን ይክፈቱ', with: 'ከቤተሰቦቻችን ጋር', couple: 'ጥንዶቹ', groom: 'ሙሽራው', bride: 'ሙሽሪት',
    story: 'ታሪካችን', schedule: 'የዕለቱ ፕሮግራም', gallery: 'ትውስታዎቻችን', venue: 'የሠርጉ ቦታ', rsvp: 'ምላሽ ይስጡን', rsvpSub: 'ከእኛ ጋር ለመደሰት መምጣትዎን ያሳውቁን',
    d: 'ቀን', h: 'ሰዓት', m: 'ደቂቃ', s: 'ሰከንድ', name: 'ሙሉ ስም', yes: 'በደስታ እመጣለሁ', no: 'አልመጣም', maybe: 'ገና አልወሰንኩም',
    guests: 'የእንግዶች ብዛት', msg: 'ለጥንዶቹ መልእክት', send: 'ምላሽ ላክ', thanks: 'እናመሰግናለን! ምላሽዎ ደርሶናል።', map: 'በካርታ ክፈት', bye: 'በፍቅር እና በምስጋና', gcal: 'ጎግል ካሌንደር', ics: 'አፕል / አውትሉክ', share: 'ግብዣውን አጋራ', copied: 'ሊንኩ ተቀድቷል', done: 'ተጋብተናል! ደስታችንን ስለተጋራችሁ እናመሰግናለን።' }
};
let lang = localStorage.lang || 'en';
const t = k => UI[lang][k] || k;
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function setTheme(n) {
  document.documentElement.dataset.theme = n; localStorage.theme = n;
  $$('[data-th]').forEach(b => b.classList.toggle('on', b.dataset.th === n));
}
function applyUI() {
  document.documentElement.lang = lang;
  $$('[data-i18n]').forEach(e => (e.textContent = t(e.dataset.i18n)));
  $$('[data-lg]').forEach(b => b.classList.toggle('on', b.dataset.lg === lang));
}
// Builds the top-right pill: theme dots (+ language buttons when #tb has data-lang)
function initToolbar(onLang) {
  const tb = $('#tb');
  tb.innerHTML = '<div class="dots">' + THEMES.map(n => `<button data-th="${n}" aria-label="${n}" style="background:linear-gradient(135deg,${THEME_COLORS[n][0]} 50%,${THEME_COLORS[n][1]} 50%)"></button>`).join('') + '</div>' +
    (tb.dataset.lang ? '<div class="lg"><button data-lg="en">EN</button><button data-lg="am">አማ</button></div>' : '');
  tb.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.th) setTheme(b.dataset.th);
    if (b.dataset.lg) { lang = localStorage.lang = b.dataset.lg; applyUI(); onLang && onLang(); }
  };
  setTheme(localStorage.theme || THEMES[0]); applyUI();
}
