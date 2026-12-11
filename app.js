import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, signOut
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {
  getFirestore, collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc,
  query, where, orderBy, limit, onSnapshot, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const app = initializeApp({
  apiKey: 'AIzaSyArPNSLAVd6TBCX20jt7bXScaqAQlXsk34',
  authDomain: 'wish-site-f3d1e.firebaseapp.com',
  projectId: 'wish-site-f3d1e',
  storageBucket: 'wish-site-f3d1e.firebasestorage.app',
  messagingSenderId: '358067683',
  appId: '1:358067683:web:f271cfda655d7ab8e5c4d6'
});
const auth = getAuth(app);
const db = getFirestore(app);

const CATS = ['Furniture', 'Kitchen', 'Home appliances', 'Laptops', 'Mobiles', 'PC', 'Accessories', 'Stationery', 'Sports', 'Bikes', 'Luxury', 'Gold', 'Cars'];
const CURRENCIES = ['USD', 'INR', 'GBP', 'EUR', 'CAD', 'AUD'];
const TILE = ['#9EC5FF', '#FFD23F', '#7AE7C7', '#FF9F7A', '#C9A7FF', '#FF8FC7'];
const TO_USD = { USD: 1, INR: 0.012, GBP: 1.27, EUR: 1.08, CAD: 0.73, AUD: 0.66 };
const usd = w => (w.price || 0) * (TO_USD[w.currency] ?? 1);

const S = {
  screen: 'feed', user: null, profile: null, authReady: false,
  wishes: [], profiles: {}, cat: 'All', country: '', city: '', max: 0, q: '', sort: 'new',
  sel: null, signup: false, msg: '', err: '',
  myWishes: [], myGifts: [], chats: [], chatId: null, messages: [], storeNote: false
};
let unsubMessages = null;
let unsubChats = null;

const $app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tile = id => TILE[[...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0) % TILE.length];
const money = w => { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: w.currency || 'USD', maximumFractionDigits: 0 }).format(w.price); } catch { return w.price + ' ' + (w.currency || ''); } };
const storeOf = link => {
  try {
    const h = new URL(link).hostname.replace(/^www\./, '');
    if (/(^|\.)amazon\./.test(h) || h === 'amzn.to') return 'Amazon';
    if (h.endsWith('throne.com')) return 'Throne';
    return h;
  } catch { return 'Store'; }
};
const privateStore = s => s === 'Amazon' || s === 'Throne';
const needsAddr = w => w.needsAddress ?? !privateStore(w.store);
const LEVELS = [[0, 'Quark', '#FFF3C4'], [1, 'Atom', '#9EC5FF'], [5, 'Star', '#FFD23F'], [20, 'Galaxy', '#C9A7FF'], [50, 'Big Bang', '#FF5FA2']];
const levelOf = n => { let i = 0; LEVELS.forEach((l, j) => { if (n >= l[0]) i = j; }); return { i, name: LEVELS[i][1], color: LEVELS[i][2], next: LEVELS[i + 1] }; };
const LV_ICON = [
  '<svg class="lv" viewBox="0 0 40 40"><circle class="lv-bob" cx="20" cy="20" r="7" fill="#FF5FA2" stroke="#1C1B22" stroke-width="2.5"/></svg>',
  '<svg class="lv" viewBox="0 0 40 40"><g class="lv-spin"><g transform="rotate(35 20 20)"><ellipse cx="20" cy="20" rx="17" ry="6.5" fill="none" stroke="#1C1B22" stroke-width="2"/><circle cx="37" cy="20" r="3.5" fill="#FFD23F" stroke="#1C1B22" stroke-width="1.5"/></g></g><g class="lv-spin2"><g transform="rotate(-35 20 20)"><ellipse cx="20" cy="20" rx="17" ry="6.5" fill="none" stroke="#1C1B22" stroke-width="2"/><circle cx="3" cy="20" r="3.5" fill="#7AE7C7" stroke="#1C1B22" stroke-width="1.5"/></g></g><circle cx="20" cy="20" r="5" fill="#FF5FA2" stroke="#1C1B22" stroke-width="2"/></svg>',
  '<svg class="lv" viewBox="0 0 40 40"><path class="lv-twinkle" d="M20 4l4.5 10 10.5 1-8 7.5 2.5 11L20 28l-9.5 5.5 2.5-11-8-7.5 10.5-1z" fill="#FFD23F" stroke="#1C1B22" stroke-width="2.2" stroke-linejoin="round"/></svg>',
  '<svg class="lv" viewBox="0 0 40 40"><g class="lv-spin"><path d="M20 20c0-6 8-8 12-3M20 20c0 6-8 8-12 3M20 20c6 0 8 8 3 12M20 20c-6 0-8-8-3-12" fill="none" stroke="#7B4DFF" stroke-width="3" stroke-linecap="round"/></g><circle cx="20" cy="20" r="4" fill="#FFD23F" stroke="#1C1B22" stroke-width="2"/></svg>',
  '<svg class="lv" viewBox="0 0 40 40"><g class="lv-burst" stroke="#1C1B22" stroke-width="2.5" stroke-linecap="round"><path d="M20 2v7M20 31v7M2 20h7M31 20h7M7 7l5 5M28 28l5 5M33 7l-5 5M12 28l-5 5"/></g><circle class="lv-pulse" cx="20" cy="20" r="7" fill="#FF5FA2" stroke="#1C1B22" stroke-width="2.5"/></svg>'
];
const nameOf = uid => S.profiles[uid] ? '@' + S.profiles[uid].username : '@someone';
const maskContacts = t => t
  .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[hidden]')
  .replace(/(\+?\d[\d\s().-]{6,}\d)/g, '[hidden]');

// Kind-words guard: unkind messages are swapped for a friendly note, labeled as sent by Yoink
const RUDE = /\b(stupid|dumb|idiot|ugly|trash|garbage|junk|crap|cheap(skate)?|useless|worst|hate|loser|pathetic|lame|shit\w*|f+u+c+k\w*|fck|wtf|bitch\w*|bastard|asshole|dick|moron|retard\w*|kill yourself|kys|shut up|stfu|scam\w*|disgusting|ewww*)\b/i;
const isRude = t => { const c = t.replace(/[^a-z\s']/gi, ' '); return RUDE.test(c) || RUDE.test(c.replace(/(.)\1+/g, '$1')); };
const KIND_FROM_RECEIVER = ['Thank you so much for this spark! It really made my day.', 'This was such a sweet surprise. Thank you, truly!', 'I can\'t believe a stranger did this for me. Thank you!'];
const KIND_FROM_GIVER = ['Hope it brings you a little joy! Enjoy your spark.', 'It was a happy yoink. Enjoy it!', 'So glad I could send this your way. Have fun with it!'];
const pick = a => a[Math.floor(Math.random() * a.length)];

function set(p) { Object.assign(S, p); render(); }
function go(screen, extra = {}) {
  if (screen !== 'messages' && unsubMessages) { unsubMessages(); unsubMessages = null; }
  set({ screen, msg: '', err: '', storeNote: false, ...extra });
  window.scrollTo(0, 0);
  if (screen === 'feed') loadFeed();
  if (screen === 'profile') loadMine();
}
function needSignIn(next) {
  if (!S.user) { go('signin', { msg: 'Sign in first to ' + next + '.' }); return true; }
  if (!S.profile) { go('setup'); return true; }
  return false;
}

async function loadProfiles(uids) {
  const missing = [...new Set(uids)].filter(u => u && !(u in S.profiles));
  await Promise.all(missing.map(async u => {
    const d = await getDoc(doc(db, 'users', u));
    S.profiles[u] = d.exists() ? d.data() : null;
  }));
}

async function loadFeed() {
  try {
    const snap = await getDocs(query(collection(db, 'wishes'), orderBy('createdAt', 'desc'), limit(80)));
    const wishes = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(w => w.status !== 'granted');
    await loadProfiles(wishes.map(w => w.ownerId));
    set({ wishes });
  } catch (e) { set({ err: 'Could not load sparks: ' + e.message }); }
}

async function loadMine() {
  if (!S.user) return;
  const uid = S.user.uid;
  const [a, b] = await Promise.all([
    getDocs(query(collection(db, 'wishes'), where('ownerId', '==', uid))),
    getDocs(query(collection(db, 'wishes'), where('buyerId', '==', uid)))
  ]);
  const myWishes = a.docs.map(d => ({ id: d.id, ...d.data() }));
  const myGifts = b.docs.map(d => ({ id: d.id, ...d.data() }));
  await loadProfiles([...myWishes.map(w => w.buyerId), ...myGifts.map(w => w.ownerId)]);
  set({ myWishes, myGifts });
}

function watchChats() {
  if (unsubChats) unsubChats();
  if (!S.user) return;
  unsubChats = onSnapshot(query(collection(db, 'chats'), where('members', 'array-contains', S.user.uid)), async snap => {
    const chats = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    await loadProfiles(chats.flatMap(c => c.members));
    S.chats = chats;
    if (S.screen === 'messages') render();
  });
}

function openChat(id) {
  if (unsubMessages) unsubMessages();
  S.chatId = id; S.messages = [];
  unsubMessages = onSnapshot(query(collection(db, 'chats', id, 'messages'), orderBy('at', 'asc')), snap => {
    S.messages = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    render();
    const box = document.getElementById('thread');
    if (box) box.scrollTop = box.scrollHeight;
  }, e => set({ err: e.message }));
  render();
}

// ---------- Views ----------
function feed() {
  const countries = [...new Set(S.wishes.map(w => w.country).filter(Boolean))].sort();
  const city = S.city.trim().toLowerCase();
  const q = S.q.trim().toLowerCase();
  const list = S.wishes.filter(w =>
    (S.cat === 'All' || w.category === S.cat) &&
    (!S.max || usd(w) < S.max) &&
    (!S.country || w.country === S.country) &&
    (!city || (w.areaLabel || '').toLowerCase().includes(city)) &&
    (!q || [w.title, w.note, w.category, w.areaLabel, w.country].join(' ').toLowerCase().includes(q)));
  if (S.sort === 'low') list.sort((a, b) => usd(a) - usd(b));
  if (S.sort === 'high') list.sort((a, b) => usd(b) - usd(a));
  const prices = [[0, 'Any price'], [10, 'Under $10'], [25, 'Under $25']];
  return `<section style="display:flex;flex-wrap:wrap;align-items:center;gap:28px;margin-bottom:40px">
<div style="flex:999 1 520px;min-width:0">
<h1 style="margin:0 0 18px;font-size:clamp(40px,7vw,72px);line-height:1;letter-spacing:-1px">Tiny wishes.<br>Endless <span class="sticker">possibilities</span>.</h1>
<p style="margin:0;font-size:19px;font-weight:700;max-width:560px">Post a little wish. A stranger might yoink it for you.</p>
</div>
<div style="flex:1 1 240px;display:flex;justify-content:center">
<svg class="qk" viewBox="0 0 240 240" role="img" aria-label="Little quarks floating"><circle cx="60" cy="70" r="12" fill="#FF5FA2" stroke="#1C1B22" stroke-width="2.5"><animateMotion dur="7s" begin="-0.0s" repeatCount="indefinite" path="M0,0 C20,-25 40,5 15,20 C-5,35 -30,10 0,0"/></circle><circle cx="150" cy="50" r="9" fill="#FFD23F" stroke="#1C1B22" stroke-width="2.5"><animateMotion dur="8.5s" begin="-0.9s" repeatCount="indefinite" path="M0,0 C-25,15 -10,40 15,25 C35,10 20,-20 0,0"/></circle><circle cx="195" cy="120" r="13" fill="#9EC5FF" stroke="#1C1B22" stroke-width="2.5"><animateMotion dur="6.5s" begin="-1.8s" repeatCount="indefinite" path="M0,0 C15,25 -20,35 -25,10 C-30,-15 -5,-25 0,0"/></circle><circle cx="110" cy="135" r="10" fill="#7AE7C7" stroke="#1C1B22" stroke-width="2.5"><animateMotion dur="9s" begin="-2.7s" repeatCount="indefinite" path="M0,0 C-20,-20 10,-40 25,-15 C35,5 10,20 0,0"/></circle><circle cx="45" cy="165" r="9" fill="#C9A7FF" stroke="#1C1B22" stroke-width="2.5"><animateMotion dur="7.5s" begin="-3.6s" repeatCount="indefinite" path="M0,0 C20,-25 40,5 15,20 C-5,35 -30,10 0,0"/></circle><circle cx="165" cy="190" r="11" fill="#FF5FA2" stroke="#1C1B22" stroke-width="2.5"><animateMotion dur="10s" begin="-4.5s" repeatCount="indefinite" path="M0,0 C-25,15 -10,40 15,25 C35,10 20,-20 0,0"/></circle><circle cx="95" cy="210" r="8" fill="#FFD23F" stroke="#1C1B22" stroke-width="2.5"><animateMotion dur="6s" begin="-5.4s" repeatCount="indefinite" path="M0,0 C15,25 -20,35 -25,10 C-30,-15 -5,-25 0,0"/></circle><circle cx="205" cy="40" r="7" fill="#7AE7C7" stroke="#1C1B22" stroke-width="2.5"><animateMotion dur="8s" begin="-6.3s" repeatCount="indefinite" path="M0,0 C-20,-20 10,-40 25,-15 C35,5 10,20 0,0"/></circle></svg>
</div></section>
<div class="card" style="display:flex;flex-direction:column;gap:14px;padding:20px;margin-bottom:36px">
<div class="row"><label class="lbl" for="f-q">Search</label>
<input id="f-q" data-change="q" value="${esc(S.q)}" placeholder="Try: books, plant, headphones…" class="pill" style="flex:1 1 260px;padding:0 16px;font-weight:700">
<label for="f-sort" class="sr">Sort</label>
<select id="f-sort" data-change="sort" class="pill" style="padding:0 12px">
${[['new', 'Newest'], ['low', 'Lowest price'], ['high', 'Highest price']].map(([v, l]) => `<option value="${v}" ${S.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
<div class="row"><span class="lbl">Price</span>${prices.map(([v, l]) => `<button class="pill ${S.max === v ? 'on' : ''}" data-max="${v}">${l}</button>`).join('')}</div>
<div class="row"><span class="lbl">Category</span>${['All', ...CATS].map(c => `<button class="pill ${c === S.cat ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>
<div class="row"><label class="lbl" for="f-country">Where</label>
<select id="f-country" data-change="country" class="pill" style="padding:0 12px">
<option value="">Anywhere in the world</option>${countries.map(c => `<option ${c === S.country ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
<label for="f-city" class="sr">City</label>
<input id="f-city" data-change="city" value="${esc(S.city)}" placeholder="City, e.g. Chicago" class="pill" style="padding:0 14px;font-weight:700"></div>
</div>
<p class="muted" style="margin:0 0 16px;font-size:15px;font-weight:700">${list.length} ${list.length === 1 ? 'spark' : 'sparks'}</p>
${list.length ? `<div class="grid">${list.map(w => `<button class="card wish" data-open="${w.id}">
<div class="tile" style="background:${tile(w.id)};height:180px;font-size:26px">${w.photo ? `<img src="${esc(w.photo)}" alt="">` : esc(w.category)}<span class="price">${esc(money(w))}</span></div>
<div style="padding:16px;display:flex;flex-direction:column;gap:8px;width:100%">
<span style="font-family:'Fredoka',sans-serif;font-weight:600;font-size:21px;line-height:1.2">${esc(w.title)}</span>
<span style="font-size:14px;font-weight:700;color:#4A4654">${esc(nameOf(w.ownerId))} · ${esc(w.areaLabel)}</span>
<span class="badge" style="align-self:flex-start">${esc(w.store)}</span>
${w.status === 'bought' ? '<span class="badge" style="align-self:flex-start;background:#FFD6E8">Someone yoinked this</span>' : '<span class="cta">Yoink it!</span>'}
</div></button>`).join('')}</div>`
    : `<p class="card muted" style="padding:40px;text-align:center;font-weight:700">${S.wishes.length ? 'No quarks here. Try another filter.' : 'No quarks floating here yet. Be the first!'}</p>`}`;
}

function wishView() {
  const w = S.sel;
  if (!w) return '<p>Loading…</p>';
  const mine = S.user && S.user.uid === w.ownerId;
  const iBought = S.user && w.buyerId === S.user.uid;
  let action = '';
  if (w.status === 'open' && !mine) {
    action = `<div class="row" style="gap:12px"><a class="btn" style="min-height:52px;font-size:17px" href="${esc(w.link)}" target="_blank" rel="noopener noreferrer">Yoink it on ${esc(w.store)}</a>
<button class="btn ghost" style="min-height:48px;font-size:16px" data-act="bought">I bought this</button></div>
${!needsAddr(w) ? `<p class="note" style="margin:0">Bought it? Tap "I bought this" so they know a secret gift is on the way.</p>`
      : `<div style="padding:14px 16px;border-radius:12px;background:#FFF1C9;color:#4A3500;display:flex;flex-direction:column;gap:10px">
<strong>Address may be needed</strong>
<span style="font-size:15px">This store asks the buyer for a delivery address. Ask ${esc(nameOf(w.ownerId))} in a private chat. They choose whether to share it.</span>
<button class="btn dark" style="align-self:flex-start" data-act="askaddr">Ask for their address</button></div>`}`;
  } else if (w.status === 'bought' && iBought) {
    action = `<div style="padding:16px;border-radius:12px;background:#FFE9F2"><strong>You marked this as bought. Thank you!</strong><br><span style="font-size:15px;color:#4A4636">When ${esc(nameOf(w.ownerId))} confirms it arrived, a thank-you chat opens.</span></div>`;
  } else if (w.status === 'bought' && mine) {
    action = `<div style="padding:16px;border-radius:12px;background:#FFE9F2;display:flex;flex-direction:column;gap:10px"><strong>${esc(nameOf(w.buyerId))} says they bought this.</strong>
<div class="row"><button class="btn" data-act="received">It arrived</button><button class="btn ghost" data-act="notreceived">It never came</button></div></div>`;
  } else if (w.status === 'bought') {
    action = `<p class="badge" style="align-self:flex-start;background:#FFE9F2">Someone already yoinked this</p>`;
  } else if (w.status === 'granted') {
    action = `<p class="badge" style="align-self:flex-start;background:#DFF3E5">Spark granted</p>`;
  } else if (mine) {
    action = `<p class="muted" style="margin:0">This is your spark. It's out there for others to see.</p>`;
  }
  return `<section style="display:flex;flex-wrap:wrap;gap:32px">
<div class="tile card" style="background:${tile(w.id)};height:380px;flex:1 1 360px;font-size:40px;box-shadow:6px 6px 0 #1C1B22">${w.photo ? `<img src="${esc(w.photo)}" alt="${esc(w.title)}">` : esc(w.category)}</div>
<div style="flex:999 1 420px;min-width:0;display:flex;flex-direction:column;gap:14px">
<button class="link" data-go="feed" style="align-self:flex-start;min-height:44px;font-size:15px">← Back to sparks</button>
<h1 style="margin:0;font-size:42px;line-height:1.05">${esc(w.title)}</h1>
<p style="margin:0;font-size:22px;font-weight:700">${esc(money(w))} <span class="badge" style="vertical-align:middle">${esc(w.store)}</span></p>
<p class="muted" style="margin:0">Sparked by ${esc(nameOf(w.ownerId))} · ${esc(w.areaLabel)}</p>
${w.note ? `<p class="card" style="margin:0;font-size:17px;line-height:1.55;padding:16px;border-radius:12px">"${esc(w.note)}"</p>` : ''}
${action}
${!mine ? `<p class="note" style="margin:0"><button class="link" style="font-size:13px;text-decoration:underline;font-weight:400" data-act="report">Report this spark</button></p>` : ''}
</div></section>`;
}

function postView() {
  const p = S.profile || {};
  return `<section style="max-width:640px">
<h1 style="margin:0 0 6px;font-size:44px">Send a <span class="sticker">spark</span></h1>
<p style="margin:14px 0 24px;font-weight:700">Little things count: gel pens, a plant, your favorite snack.</p>
<form id="post-form" class="card" style="display:flex;flex-direction:column;gap:18px;padding:24px;box-shadow:6px 6px 0 #1C1B22">
<label class="f">What's your spark?<input name="title" required maxlength="100" placeholder="e.g. A chess clock"></label>
<label class="f">Link to it on Amazon or Throne<input name="link" type="url" required placeholder="https://…"></label>
<p class="note" style="margin:-8px 0 0">For now, Yoink takes Amazon and Throne links. More stores coming later.</p>
<label class="f">Photo (optional)<input name="photo" type="file" accept="image/*"></label>
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px">
<label class="f">Price<input name="price" type="number" min="1" step="any" required></label>
<label class="f">Currency<select name="currency">${CURRENCIES.map(c => `<option>${c}</option>`).join('')}</select></label></div>
<label class="f">Category<select name="category">${CATS.map(c => `<option>${c}</option>`).join('')}</select></label>
<label class="f">Why you'd love it (optional)<textarea name="note" rows="3" maxlength="500"></textarea></label>
<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px">
<label class="f">Country<input name="country" required value="${esc(p.country || '')}"></label>
<label class="f">City<input name="city" value="${esc(p.city || '')}"></label>
<label class="f">Neighborhood<input name="hood" placeholder="optional"></label></div>
<fieldset style="border:0;padding:0;margin:0;display:flex;flex-direction:column;gap:8px">
<legend style="font-weight:800;font-size:14px;margin-bottom:8px">How much of your area to show</legend>
<label class="row"><input type="radio" name="area" value="hood"> City and neighborhood</label>
<label class="row"><input type="radio" name="area" value="city" checked> City only</label>
<label class="row"><input type="radio" name="area" value="country"> Just the country</label></fieldset>
${S.err ? `<p style="margin:0;color:#B3261E;font-weight:700">${esc(S.err)}</p>` : ''}
<button class="btn" style="min-height:52px;font-size:17px">Send it</button>
</form></section>`;
}

function setupView() {
  const p = S.profile || {};
  return `<section style="max-width:480px;margin:0 auto">
<h1 style="margin:0 0 6px;font-size:36px">${S.profile ? 'Edit your profile' : 'Pick a username'}</h1>
<p class="muted" style="margin:0 0 24px">This is the only name others see.</p>
<form id="setup-form" class="card" style="display:flex;flex-direction:column;gap:16px;padding:24px">
<label class="f">Username<input name="username" required minlength="3" maxlength="30" pattern="[A-Za-z0-9_.]+" value="${esc(p.username || '')}" placeholder="letters, numbers, _ or ."></label>
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px">
<label class="f">Country<input name="country" value="${esc(p.country || '')}"></label>
<label class="f">City<input name="city" value="${esc(p.city || '')}"></label></div>
<fieldset style="border:0;padding:0;margin:0;display:flex;flex-direction:column;gap:8px">
<legend style="font-weight:600;font-size:14px;margin-bottom:8px">Who can see you</legend>
<label class="row"><input type="radio" name="vis" value="anonymous" ${(p.visibility || 'anonymous') === 'anonymous' ? 'checked' : ''}> Anonymous: username only</label>
<label class="row"><input type="radio" name="vis" value="partial" ${p.visibility === 'partial' ? 'checked' : ''}> Show my city on my profile</label>
</fieldset>
${S.err ? `<p style="margin:0;color:#B3261E">${esc(S.err)}</p>` : ''}
<button class="btn" style="min-height:48px;font-size:16px">Save</button>
</form></section>`;
}

function profileView() {
  if (!S.user) return signinView();
  const p = S.profile || {};
  const row = (w, extra) => `<button class="card" data-open="${w.id}" style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:16px 20px;border-radius:12px;text-align:left;color:#1C1B22"><strong>${esc(w.title)}</strong><span class="muted">${esc(money(w))} · ${esc(w.store)} · ${extra(w)}</span></button>`;
  const status = w => w.status === 'open' ? 'open' : w.status === 'bought' ? '<span style="color:#8A4B00;font-weight:600">bought, confirm it</span>' : '<span style="color:#1E7A46;font-weight:600">granted</span>';
  return `<section style="display:flex;flex-direction:column;gap:20px;max-width:760px">
<div class="card" style="display:flex;flex-wrap:wrap;align-items:center;gap:18px;padding:24px">
<div aria-hidden="true" style="width:72px;height:72px;border-radius:50%;background:#FBD3E4;display:flex;align-items:center;justify-content:center;font-family:'Fredoka';font-size:28px;font-weight:700;color:#D81B60">${esc((p.username || '?')[0].toUpperCase())}</div>
<div style="flex:1 1 240px;display:flex;flex-direction:column;gap:4px">
<h1 style="margin:0;font-size:30px">@${esc(p.username)}</h1>
<span class="muted">${p.visibility === 'partial' && p.city ? esc(p.city) : 'Anonymous profile'}</span>
<span class="muted" style="font-size:14px">${S.myWishes.filter(w => w.status === 'granted').length} sparks granted · ${S.myGifts.length} gifts given</span>
</div>
<div class="row"><button class="btn ghost" data-go="setup">Edit profile</button><button class="btn ghost" data-act="signout">Sign out</button></div></div>
<h2 style="margin:8px 0 0;font-size:24px">My sparks</h2>
${S.myWishes.length ? S.myWishes.map(w => row(w, status)).join('') : '<p class="muted" style="margin:0">No sparks yet. <button class="link" data-go="post">Send one</button></p>'}
<h2 style="margin:8px 0 0;font-size:24px">Gifts I gave</h2>
${S.myGifts.length ? S.myGifts.map(w => row(w, x => 'to ' + esc(nameOf(x.ownerId)))).join('') : '<p class="muted" style="margin:0">None yet.</p>'}
</section>`;
}

function messagesView() {
  if (!S.user) return signinView();
  const uid = S.user.uid;
  const other = c => c.members.find(m => m !== uid);
  const cur = S.chats.find(c => c.id === S.chatId);
  return `<section style="display:flex;flex-wrap:wrap;gap:20px">
<div style="flex:1 1 260px;display:flex;flex-direction:column;gap:8px">
<h1 style="margin:0 0 8px;font-size:30px">Messages</h1>
${S.chats.length ? S.chats.map(c => `<button data-chat="${c.id}" class="card" style="text-align:left;padding:14px 16px;border-radius:12px;color:#1C1B22;${c.id === S.chatId ? 'background:#FBD3E4;border-color:#FBD3E4' : ''}"><strong>${esc(c.wishTitle)}</strong><br><span class="muted" style="font-size:14px">${c.kind === 'address' ? 'Address request' : 'Thank-you'} · with ${esc(nameOf(other(c)))}</span></button>`).join('')
      : '<p class="muted">A chat opens here after a gift is confirmed.</p>'}
</div>
<div class="card" style="flex:999 1 480px;min-width:0;display:flex;flex-direction:column;overflow:hidden;min-height:420px">
${cur ? `<div style="padding:16px 20px;border-bottom:1px solid #F3DDE6;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px"><strong>${cur.kind === 'address' ? 'Address request' : 'Thank-you chat'} · ${esc(cur.wishTitle)}</strong><button class="link" data-act="reportchat">Report</button></div>
${cur.kind === 'address' && cur.members[0] === uid ? '<p style="margin:0;padding:10px 20px;background:#FFF1C9;color:#4A3500;font-size:14px">Only share your address if you feel safe doing so. You can say no, or ask them to pick an item from Amazon instead.</p>' : ''}
<div id="thread" style="padding:20px;display:flex;flex-direction:column;gap:12px;flex:1;overflow-y:auto;max-height:55vh">
${S.messages.map(m => `<div class="bubble" style="align-self:${m.from === uid ? 'flex-end;background:#D81B60;color:#fff' : 'flex-start;background:#FBEAF1'}">${esc(m.text)}${m.kind ? '<div style="font-size:11px;opacity:.75;margin-top:4px">💌 kept kind by Yoink</div>' : ''}</div>`).join('') || '<p class="muted">Say thanks!</p>'}</div>
<form id="msg-form" style="padding:14px 20px;border-top:1px solid #F3DDE6;display:flex;flex-direction:column;gap:6px">
<label for="msg" class="note">Keep it kind. Contact details are hidden automatically.</label>
<div style="display:flex;gap:10px"><input id="msg" name="text" maxlength="1000" autocomplete="off" placeholder="Write a message" style="flex:1;min-height:44px;padding:0 12px;border:1px solid #E3BFCE;border-radius:10px"><button class="btn dark">Send</button></div></form>`
      : '<p class="muted" style="padding:24px">Pick a chat.</p>'}
</div></section>`;
}

function signinView() {
  const up = S.signup;
  return `<section style="max-width:440px;margin:0 auto">
<h1 style="margin:0 0 6px;font-size:36px">${up ? 'Create your profile' : 'Sign in'}</h1>
<p class="muted" style="margin:0 0 24px">${S.msg ? esc(S.msg) : up ? 'Takes 30 seconds.' : 'Welcome back.'}</p>
<div class="card" style="display:flex;flex-direction:column;gap:16px;padding:24px">
<button class="btn ghost" style="min-height:48px;font-size:16px" data-act="google">Continue with Google</button>
<div class="row" style="justify-content:center"><span class="note">or with email</span></div>
<form id="email-form" style="display:flex;flex-direction:column;gap:14px">
<label class="f">Email<input name="email" type="email" required autocomplete="email"></label>
<label class="f">Password<input name="password" type="password" required minlength="6" autocomplete="${up ? 'new-password' : 'current-password'}"></label>
${S.err ? `<p style="margin:0;color:#B3261E">${esc(S.err)}</p>` : ''}
<button class="btn" style="min-height:48px;font-size:16px">${up ? 'Create profile' : 'Sign in'}</button></form>
${!up ? '<button class="link" style="align-self:center;font-size:14px" data-act="reset">Forgot password?</button>' : ''}
<p class="muted" style="margin:0;font-size:14px;text-align:center">${up ? 'Already have a profile?' : 'New here?'} <button class="link" data-act="toggle">${up ? 'Sign in' : 'Create a profile'}</button></p>
<p class="muted" style="margin:6px 0 0;font-size:13px;text-align:center">By joining you agree to the <button class="link" data-go="rules">Rules</button> and <button class="link" data-go="privacy">Privacy</button>. 18+ only.</p>
</div></section>`;
}

function legalPage(title, html) {
  return `<section class="card" style="max-width:760px;margin:0 auto;padding:28px;line-height:1.6">
<h1 style="margin:0 0 6px;font-size:34px">${title}</h1><p class="muted" style="margin:0 0 18px;font-size:14px">Last updated December 2026</p>${html}
<p style="margin-top:22px"><button class="btn" data-go="feed">Back to sparks</button></p></section>`;
}
function rulesView() {
  return legalPage('Yoink rules', `
<p>Yoink is a fun place where people post small wishes and strangers can gift them. Keep it light and kind.</p>
<h3>Sparks</h3><ul>
<li>Post only things you really want. No fake wishes, no reselling.</li>
<li>Links must go to Amazon or Throne.</li>
<li>Nothing illegal, unsafe, adult, hateful, or a weapon, drug, or alcohol item.</li>
<li>Asking for cash, gift cards, or money transfers isn't allowed.</li></ul>
<h3>Gifting</h3><ul>
<li>Gifts are just for fun. No one owes anyone anything, before or after.</li>
<li>You buy directly from Amazon or Throne. Yoink never handles money or addresses.</li>
<li>Tap "I bought this" only after you have actually ordered it.</li></ul>
<h3>Chat</h3><ul>
<li>Be kind. Unkind messages are automatically replaced with a friendly note marked "kept kind by Yoink".</li>
<li>Phone numbers and emails are hidden automatically. Don't try to move people off the site.</li>
<li>Never pressure anyone for an address, photos, or personal details.</li></ul>
<h3>Reports</h3><p>Use "Report" on any spark or chat. We may remove sparks or accounts that break these rules, without notice.</p>
<p>You must be 18 or older to use Yoink.</p>`);
}
function privacyView() {
  return legalPage('Privacy', `
<p>Yoink is a small personal project. Here is exactly what it keeps and why.</p>
<h3>What we store</h3><ul>
<li><b>Account:</b> your email (or Google sign-in) to log you in. It is never shown to other users.</li>
<li><b>Profile:</b> the username, city, and country you choose.</li>
<li><b>Sparks:</b> what you post, including any photo and the store link.</li>
<li><b>Chats and reports:</b> messages in thank-you chats, and reports you file.</li></ul>
<h3>What we don't do</h3><ul>
<li>We never see or store payment details or home addresses. Purchases happen on Amazon or Throne under their own privacy policies.</li>
<li>We don't sell your data or show ads inside Yoink.</li></ul>
<h3>Where it lives</h3><p>Data is stored with Google Firebase (US). The site is hosted on GitHub Pages.</p>
<h3>Your choices</h3><p>You can delete your sparks anytime. To delete your account and data, email <a class="link" href="mailto:rahulia73@gmail.com">rahulia73@gmail.com</a> and it will be removed.</p>`);
}

function render() {
  if (!S.authReady) { $app.innerHTML = '<p class="muted" style="font-weight:700">Gathering quarks…</p>'; return; }
  const views = { feed, wish: wishView, post: postView, setup: setupView, profile: profileView, messages: messagesView, signin: signinView, rules: rulesView, privacy: privacyView };
  $app.innerHTML = (views[S.screen] || feed)() + (S.toast ? `<p class="toast">${esc(S.toast)}</p>` : '');
  document.getElementById('n-signin').textContent = S.user ? 'Sign out' : 'Log in / Sign up';
  document.getElementById('n-signin').dataset.go = S.user ? '' : 'signin';
  document.getElementById('n-signin').dataset.act = S.user ? 'signout' : '';
  ['feed', 'messages', 'profile', 'signin'].forEach(n => document.getElementById('n-' + n).classList.toggle('on', S.screen === n || (n === 'feed' && S.screen === 'wish')));
}

// ---------- Actions ----------
const errText = e => ({
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/email-already-in-use': 'That email already has a profile. Try signing in.',
  'auth/weak-password': 'Use at least 6 characters.',
  'auth/popup-closed-by-user': 'Sign-in window closed.',
  'permission-denied': 'Not allowed.'
}[e.code] || e.message);

async function openWish(id) {
  const d = await getDoc(doc(db, 'wishes', id));
  if (!d.exists()) return go('feed');
  const w = { id: d.id, ...d.data() };
  await loadProfiles([w.ownerId, w.buyerId]);
  go('wish', { sel: w });
}

async function act(a) {
  const w = S.sel;
  try {
    if (a === 'google') { await signInWithPopup(auth, new GoogleAuthProvider()); }
    if (a === 'toggle') set({ signup: !S.signup, err: '' });
    if (a === 'signout') { await signOut(auth); go('feed'); }
    if (a === 'reset') {
      const email = document.querySelector('#email-form [name=email]').value;
      if (!email) return set({ err: 'Type your email above first.' });
      await sendPasswordResetEmail(auth, email); set({ err: '', msg: 'Password reset email sent.' });
    }
    if (a === 'bought') {
      if (needSignIn('mark a gift')) return;
      await updateDoc(doc(db, 'wishes', w.id), { status: 'bought', buyerId: S.user.uid, boughtAt: serverTimestamp() });
      await openWish(w.id);
      flash('Boom! A quark just turned into a big bang.');
    }
    if (a === 'received') {
      await updateDoc(doc(db, 'wishes', w.id), { status: 'granted', grantedAt: serverTimestamp() });
      await setDoc(doc(db, 'chats', w.id), { wishId: w.id, kind: 'thanks', members: [S.user.uid, w.buyerId], wishTitle: w.title, createdAt: serverTimestamp() });
      go('messages'); openChat(w.id);
    }
    if (a === 'askaddr') {
      if (needSignIn('ask for an address')) return;
      const id = w.id + '_' + S.user.uid;
      const ref = doc(db, 'chats', id);
      let exists = false;
      try { exists = (await getDoc(ref)).exists(); } catch { exists = false; }
      if (!exists) {
        await setDoc(ref, { wishId: w.id, kind: 'address', members: [w.ownerId, S.user.uid], wishTitle: w.title, createdAt: serverTimestamp() });
        await addDoc(collection(db, 'chats', id, 'messages'), { from: S.user.uid, text: `Hi! I'd love to yoink "${w.title}" for you. ${w.store} needs a delivery address. Would you like to share one here? No pressure, you can say no.`, at: serverTimestamp() });
      }
      go('messages'); openChat(id);
    }
    if (a === 'notreceived') {
      await updateDoc(doc(db, 'wishes', w.id), { status: 'open', buyerId: null, boughtAt: null });
      await openWish(w.id);
    }
    if (a === 'report' || a === 'reportchat') {
      if (needSignIn('report')) return;
      await addDoc(collection(db, 'reports'), { by: S.user.uid, wishId: a === 'report' ? w.id : null, chatId: a === 'reportchat' ? S.chatId : null, at: serverTimestamp() });
      flash('Report sent. Thanks for keeping the site safe.');
    }
  } catch (e) { set({ err: errText(e) }); }
}

async function shrinkPhoto(file) {
  if (!file || !file.size) return null;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    for (const [max, q] of [[560, 0.72], [440, 0.6], [340, 0.5]]) {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const data = c.toDataURL('image/jpeg', q);
      if (data.length < 150000) return data;
    }
    return null;
  } finally { URL.revokeObjectURL(url); }
}

function flash(t) { set({ toast: t }); setTimeout(() => set({ toast: '' }), 4000); }

document.addEventListener('click', e => {
  const t = e.target.closest('[data-go],[data-act],[data-open],[data-cat],[data-chat],[data-max]');
  if (!t) return;
  if (t.dataset.act) { e.preventDefault(); return act(t.dataset.act); }
  if (t.dataset.go) {
    const g = t.dataset.go;
    if (g === 'post' && needSignIn('send a spark')) return;
    if ((g === 'profile' || g === 'messages') && !S.user) return go('signin', { msg: 'Sign in to see this.' });
    return go(g);
  }
  if (t.dataset.open) return openWish(t.dataset.open);
  if (t.dataset.cat) return set({ cat: t.dataset.cat });
  if (t.dataset.max !== undefined) return set({ max: Number(t.dataset.max) });
  if (t.dataset.chat) return openChat(t.dataset.chat);
});

document.addEventListener('change', e => {
  const k = e.target.dataset.change;
  if (k) set({ [k]: e.target.value });
});

document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, v = Object.fromEntries(new FormData(f));
  try {
    if (f.id === 'email-form') {
      if (S.signup) await createUserWithEmailAndPassword(auth, v.email, v.password);
      else await signInWithEmailAndPassword(auth, v.email, v.password);
    }
    if (f.id === 'setup-form') {
      await setDoc(doc(db, 'users', S.user.uid), {
        username: v.username.trim(), visibility: v.vis, city: v.city.trim(), country: v.country.trim(),
        createdAt: S.profile?.createdAt || serverTimestamp()
      });
      S.profile = (await getDoc(doc(db, 'users', S.user.uid))).data();
      S.profiles[S.user.uid] = S.profile;
      go('profile');
    }
    if (f.id === 'post-form') {
      let link;
      try { link = new URL(v.link); } catch { return set({ err: 'That link doesn\'t look right.' }); }
      if (link.protocol !== 'https:') return set({ err: 'Use a secure https:// link.' });
      if (!privateStore(storeOf(link.href))) return set({ err: 'For now, Yoink only takes Amazon or Throne links. More stores coming later!' });
      const btn = f.querySelector('button.btn');
      if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }
      let photo = null;
      try { photo = await shrinkPhoto(v.photo); } catch { photo = null; }
      const area = v.area === 'country' ? v.country : v.area === 'hood' && v.hood ? `${v.city} · ${v.hood}` : (v.city || v.country);
      await addDoc(collection(db, 'wishes'), {
        ownerId: S.user.uid, status: 'open', title: v.title.trim(), link: link.href, store: storeOf(link.href), needsAddress: !privateStore(storeOf(link.href)),
        price: Number(v.price), currency: v.currency, category: v.category, note: v.note.trim(),
        country: v.country.trim(), areaLabel: area.trim(), createdAt: serverTimestamp(),
        ...(photo ? { photo } : {})
      });
      flash('Your quark is out in the universe!');
      go('feed');
    }
    if (f.id === 'msg-form') {
      const text = maskContacts(v.text.trim());
      if (!text) return;
      f.reset();
      if (isRude(text)) {
        const cur = S.chats.find(c => c.id === S.chatId);
        const iAmReceiver = cur && cur.members[0] === S.user.uid;
        await addDoc(collection(db, 'chats', S.chatId, 'messages'), { from: S.user.uid, text: pick(iAmReceiver ? KIND_FROM_RECEIVER : KIND_FROM_GIVER), kind: true, at: serverTimestamp() });
        flash('That one sounded unkind, so Yoink sent a kind note instead 💗');
        return;
      }
      await addDoc(collection(db, 'chats', S.chatId, 'messages'), { from: S.user.uid, text, at: serverTimestamp() });
    }
  } catch (err) { set({ err: errText(err) }); }
});

onAuthStateChanged(auth, async user => {
  S.user = user; S.authReady = true;
  S.profile = null;
  if (user) {
    const d = await getDoc(doc(db, 'users', user.uid));
    S.profile = d.exists() ? d.data() : null;
    if (S.profile) S.profiles[user.uid] = S.profile;
    watchChats();
    if (!S.profile) return go('setup');
    if (S.screen === 'signin' || S.screen === 'setup') return go('feed');
  } else {
    if (unsubChats) unsubChats();
    S.chats = [];
  }
  render();
});

render();
loadFeed();
