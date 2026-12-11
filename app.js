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
const TILE = ['#FFD6E7', '#F9C9DD', '#FFDCD1', '#FBE3EE', '#EED9F7', '#FFE0C2', '#FBD3E4', '#FCE4D6'];

const S = {
  screen: 'feed', user: null, profile: null, authReady: false,
  wishes: [], profiles: {}, cat: 'All', country: '', city: '',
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
const nameOf = uid => S.profiles[uid] ? '@' + S.profiles[uid].username : '@someone';
const maskContacts = t => t
  .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[hidden]')
  .replace(/(\+?\d[\d\s().-]{6,}\d)/g, '[hidden]');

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
    const snap = await getDocs(query(collection(db, 'wishes'), orderBy('createdAt', 'desc'), limit(200)));
    const wishes = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(w => w.status !== 'granted');
    await loadProfiles(wishes.map(w => w.ownerId));
    set({ wishes });
  } catch (e) { set({ err: 'Could not load dreams: ' + e.message }); }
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
  const list = S.wishes.filter(w =>
    (S.cat === 'All' || w.category === S.cat) &&
    (!S.country || w.country === S.country) &&
    (!city || (w.areaLabel || '').toLowerCase().includes(city)));
  return `<h1 style="margin:0 0 8px;font-size:44px;line-height:1.05">Dream it. Get yoinked.</h1>
<p class="muted" style="margin:0 0 28px;font-size:17px;max-width:620px">Big or tiny, every dream counts. A $5 candle is just as welcome as a new bike. Spot one you like? Yoink it for them on Amazon or Throne. Addresses always stay private.</p>
<div class="card" style="display:flex;flex-direction:column;gap:14px;padding:18px;margin-bottom:28px">
<div class="row"><label class="lbl" for="f-country">Country</label>
<select id="f-country" data-change="country" style="min-height:40px;border-radius:999px;padding:0 14px;border:1.5px solid #EBC9D7;background:#fff">
<option value="">All countries</option>${countries.map(c => `<option ${c === S.country ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
<label for="f-city" class="lbl" style="width:auto;margin-left:8px">City</label>
<input id="f-city" data-change="city" value="${esc(S.city)}" placeholder="e.g. Chicago" style="min-height:40px;border-radius:999px;padding:0 14px;border:1.5px solid #EBC9D7"></div>
<div class="row"><span class="lbl">Category</span>${['All', ...CATS].map(c => `<button class="pill ${c === S.cat ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>
</div>
<p class="muted" style="margin:0 0 14px;font-size:14px">${list.length} ${list.length === 1 ? 'dream' : 'dreams'}</p>
${list.length ? `<div class="grid">${list.map(w => `<button class="card wish" data-open="${w.id}">
<div class="tile" style="background:${tile(w.id)};height:150px;font-size:22px">${esc(w.category)}</div>
<div style="padding:16px;display:flex;flex-direction:column;gap:6px;width:100%">
<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span class="badge">${esc(w.store)}</span><strong style="font-size:17px">${esc(money(w))}</strong></div>
<span style="font-weight:600;font-size:17px;line-height:1.3">${esc(w.title)}</span>
<span class="muted" style="font-size:14px">${esc(nameOf(w.ownerId))} · ${esc(w.areaLabel)}</span>
${w.status === 'bought' ? '<span class="badge" style="align-self:flex-start;background:#FFE9F2">Someone bought this</span>' : ''}
${needsAddr(w) && w.status === 'open' ? '<span class="badge" style="align-self:flex-start;background:#FFF1C9;color:#6B4A00">Address may be needed</span>' : ''}</div></button>`).join('')}</div>`
    : `<p class="card muted" style="padding:40px;text-align:center;border-style:dashed">No dreams here yet. ${S.wishes.length ? 'Try another filter.' : 'Be the first!'}</p>`}`;
}

function wishView() {
  const w = S.sel;
  if (!w) return '<p>Loading…</p>';
  const mine = S.user && S.user.uid === w.ownerId;
  const iBought = S.user && w.buyerId === S.user.uid;
  let action = '';
  if (w.status === 'open' && !mine) {
    action = `<div class="row" style="gap:10px"><a class="btn" style="min-height:48px;font-size:16px;display:inline-flex;align-items:center;text-decoration:none" href="${esc(w.link)}" target="_blank" rel="noopener noreferrer">Buy on ${esc(w.store)}</a>
<button class="btn ghost" style="min-height:48px;font-size:16px" data-act="bought">I bought this</button></div>
${!needsAddr(w) ? `<p class="note" style="margin:0">${esc(w.store)} ships to the dreamer's private address. You won't see it.</p>`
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
    action = `<p class="badge" style="align-self:flex-start;background:#FFE9F2">Someone already bought this</p>`;
  } else if (w.status === 'granted') {
    action = `<p class="badge" style="align-self:flex-start;background:#DFF3E5">Dream granted</p>`;
  } else if (mine) {
    action = `<p class="muted" style="margin:0">This is your dream. It's live for others to see.</p>`;
  }
  return `<section style="display:flex;flex-wrap:wrap;gap:32px">
<div class="tile" style="background:${tile(w.id)};height:360px;flex:1 1 360px;border-radius:20px;font-size:40px">${esc(w.category)}</div>
<div style="flex:999 1 420px;min-width:0;display:flex;flex-direction:column;gap:14px">
<button class="link" data-go="feed" style="align-self:flex-start;min-height:44px;font-size:15px">← Back to dreams</button>
<h1 style="margin:0;font-size:38px;line-height:1.1">${esc(w.title)}</h1>
<p style="margin:0;font-size:22px;font-weight:700">${esc(money(w))} <span class="badge" style="vertical-align:middle">${esc(w.store)}</span></p>
<p class="muted" style="margin:0">Dreamed by ${esc(nameOf(w.ownerId))} · ${esc(w.areaLabel)}</p>
${w.note ? `<p class="card" style="margin:0;font-size:17px;line-height:1.55;padding:16px;border-radius:12px">"${esc(w.note)}"</p>` : ''}
${action}
${!mine ? `<p class="note" style="margin:0"><button class="link" style="font-size:13px;text-decoration:underline;font-weight:400" data-act="report">Report this dream</button></p>` : ''}
</div></section>`;
}

function postView() {
  const p = S.profile || {};
  return `<section style="max-width:640px">
<h1 style="margin:0 0 6px;font-size:38px">Let's get dreamy</h1>
<p class="muted" style="margin:0 0 24px">Little things count too: gel pens, a plant, your favorite snack. Your address is never shown here.</p>
<form id="post-form" class="card" style="display:flex;flex-direction:column;gap:18px;padding:24px">
<label class="f">What are you dreaming of?<input name="title" required maxlength="100" placeholder="e.g. A chess clock"></label>
<label class="f">Link to the item on Amazon or Throne<input name="link" type="url" required placeholder="https://… your Amazon wishlist item or Throne item"></label>
<p class="note" style="margin:-8px 0 0">For now, Yoink takes Amazon and Throne links only. Both ship to you without showing your address. More stores coming later.</p>
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px">
<label class="f">Price<input name="price" type="number" min="1" step="any" required></label>
<label class="f">Currency<select name="currency">${CURRENCIES.map(c => `<option>${c}</option>`).join('')}</select></label></div>
<label class="f">Category<select name="category">${CATS.map(c => `<option>${c}</option>`).join('')}</select></label>
<label class="f">Why you want it (optional)<textarea name="note" rows="3" maxlength="500"></textarea></label>
<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px">
<label class="f">Country<input name="country" required value="${esc(p.country || '')}"></label>
<label class="f">City<input name="city" value="${esc(p.city || '')}"></label>
<label class="f">Neighborhood<input name="hood" placeholder="optional"></label></div>
<fieldset style="border:0;padding:0;margin:0;display:flex;flex-direction:column;gap:8px">
<legend style="font-weight:600;font-size:14px;margin-bottom:8px">How much of your area to show</legend>
<label class="row"><input type="radio" name="area" value="hood"> City and neighborhood</label>
<label class="row"><input type="radio" name="area" value="city" checked> City only</label>
<label class="row"><input type="radio" name="area" value="country"> Just the country</label></fieldset>
${S.err ? `<p style="margin:0;color:#B3261E">${esc(S.err)}</p>` : ''}
<button class="btn" style="min-height:48px;font-size:16px">Share my dream</button>
</form></section>`;
}

function setupView() {
  const p = S.profile || {};
  return `<section style="max-width:480px;margin:0 auto">
<h1 style="margin:0 0 6px;font-size:36px">${S.profile ? 'Edit your profile' : 'Pick a username'}</h1>
<p class="muted" style="margin:0 0 24px">This is the only name others see. Your email always stays private.</p>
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
<span class="muted" style="font-size:14px">${S.myWishes.filter(w => w.status === 'granted').length} dreams granted · ${S.myGifts.length} gifts given</span></div>
<div class="row"><button class="btn ghost" data-go="setup">Edit profile</button><button class="btn ghost" data-act="signout">Sign out</button></div></div>
<h2 style="margin:8px 0 0;font-size:24px">My dreams</h2>
${S.myWishes.length ? S.myWishes.map(w => row(w, status)).join('') : '<p class="muted" style="margin:0">No dreams yet. <button class="link" data-go="post">Share one</button></p>'}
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
${S.messages.map(m => `<div class="bubble" style="align-self:${m.from === uid ? 'flex-end;background:#D81B60;color:#fff' : 'flex-start;background:#FBEAF1'}">${esc(m.text)}</div>`).join('') || '<p class="muted">Say thanks!</p>'}</div>
<form id="msg-form" style="padding:14px 20px;border-top:1px solid #F3DDE6;display:flex;flex-direction:column;gap:6px">
<label for="msg" class="note">Phone numbers, emails and addresses are hidden automatically.</label>
<div style="display:flex;gap:10px"><input id="msg" name="text" maxlength="1000" autocomplete="off" placeholder="Write a message" style="flex:1;min-height:44px;padding:0 12px;border:1px solid #E3BFCE;border-radius:10px"><button class="btn dark">Send</button></div></form>`
      : '<p class="muted" style="padding:24px">Pick a chat.</p>'}
</div></section>`;
}

function signinView() {
  const up = S.signup;
  return `<section style="max-width:440px;margin:0 auto">
<h1 style="margin:0 0 6px;font-size:36px">${up ? 'Create your profile' : 'Sign in'}</h1>
<p class="muted" style="margin:0 0 24px">${S.msg ? esc(S.msg) : up ? 'Your email stays private.' : 'Welcome back.'}</p>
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
</div></section>`;
}

function render() {
  if (!S.authReady) { $app.innerHTML = '<p class="muted">Loading…</p>'; return; }
  const views = { feed, wish: wishView, post: postView, setup: setupView, profile: profileView, messages: messagesView, signin: signinView };
  $app.innerHTML = (views[S.screen] || feed)() + (S.toast ? `<p class="toast">${esc(S.toast)}</p>` : '');
  document.getElementById('n-signin').textContent = S.user ? 'Sign out' : 'Sign in';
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

function flash(t) { set({ toast: t }); setTimeout(() => set({ toast: '' }), 4000); }

document.addEventListener('click', e => {
  const t = e.target.closest('[data-go],[data-act],[data-open],[data-cat],[data-chat]');
  if (!t) return;
  if (t.dataset.act) { e.preventDefault(); return act(t.dataset.act); }
  if (t.dataset.go) {
    const g = t.dataset.go;
    if (g === 'post' && needSignIn('share a dream')) return;
    if ((g === 'profile' || g === 'messages') && !S.user) return go('signin', { msg: 'Sign in to see this.' });
    return go(g);
  }
  if (t.dataset.open) return openWish(t.dataset.open);
  if (t.dataset.cat) return set({ cat: t.dataset.cat });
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
      if (!privateStore(storeOf(link.href))) return set({ err: 'For now, Yoink only takes Amazon or Throne links, so your address stays private. More stores coming later!' });
      const area = v.area === 'country' ? v.country : v.area === 'hood' && v.hood ? `${v.city} · ${v.hood}` : (v.city || v.country);
      await addDoc(collection(db, 'wishes'), {
        ownerId: S.user.uid, status: 'open', title: v.title.trim(), link: link.href, store: storeOf(link.href), needsAddress: !privateStore(storeOf(link.href)),
        price: Number(v.price), currency: v.currency, category: v.category, note: v.note.trim(),
        country: v.country.trim(), areaLabel: area.trim(), createdAt: serverTimestamp()
      });
      flash('Your dream is live!');
      go('feed');
    }
    if (f.id === 'msg-form') {
      const text = maskContacts(v.text.trim());
      if (!text) return;
      f.reset();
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
