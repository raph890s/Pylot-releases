'use strict';
const API = 'https://svnfgvmmkishkryxtkfx.supabase.co';
const KEY = 'sb_publishable_H09CQdV5DKw4xOVOA24oVw_7tpLr18s';
const STORE = 'pylot-hq-key';
const $ = (id) => document.getElementById(id);
// The icon on the Home Screen has its own storage, so only that copy makes a key.
const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

let busy = false, loadedAt = 0, timer = 0;
// This phone's key: made here on first open, kept here, checked by the server.
function phoneKey() {
  let key = localStorage.getItem(STORE);
  if (!key) {
    key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
    localStorage.setItem(STORE, key);
  }
  return key;
}

async function call(body) {
  const res = await fetch(`${API}/functions/v1/founder-dashboard`, {
    method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ key: phoneKey(), ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error('call'), { code: data.error === 'pair' ? data.code : null });
  return data;
}

const eur = (n) => new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' }).format(n);
const day = (s) => new Date(s + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
function el(tag, cls, ...kids) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids.filter((k) => k !== null && k !== undefined).map((k) => (k instanceof Node ? k : String(k))));
  return e;
}
const stat = (label, value) => el('div', 'card', el('div', 'small muted', label), el('div', 'n', value));
const grid = (...cards) => el('div', 'grid', ...cards);
const row = (title, detail, ...end) => el('li', '', el('div', '', el('b', '', title), el('div', 'small muted', detail)), el('div', 'end', ...end));
function list(title, rows, empty) {
  return el('div', 'card', el('h2', '', title), rows.length ? el('ul', '', ...rows) : el('p', 'small muted', empty));
}
function action(label, name, body) {
  const b = el('button', 'act', label);
  b.type = 'button'; b.setAttribute('aria-label', name);
  b.addEventListener('click', () => load(body, b));
  return b;
}

const SVG = 'http://www.w3.org/2000/svg';
function svg(tag, attrs) {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}
const names = new Intl.DisplayNames(['en'], { type: 'region' });
function map(u) {
  const card = el('div', 'card', el('h2', '', 'Where they are'));
  if (!u.places) { card.append(el('p', 'small muted', 'Couldn’t work out the countries this time. Refresh to try again.')); return card; }
  const W = window.WORLD, on = new Set(u.places.map((p) => p.code)), most = Math.max(1, ...u.places.map((p) => p.users));
  const said = u.places.map((p) => `${names.of(p.code)} ${p.users}`).join(', ') || 'no countries yet';
  if (W) {
    const s = svg('svg', { class: 'map', viewBox: `42 0 310 ${W.h}`, role: 'img', 'aria-label': `World map of users: ${said}` });
    W.shapes.forEach(([code, d]) => s.append(svg('path', on.has(code) ? { d, class: 'on' } : { d })));
    u.places.forEach((p) => { const at = W.dots[p.code]; if (at) s.append(svg('circle', { cx: Math.min(344, Math.max(50, at[0])), cy: at[1], r: (5 + 5 * Math.sqrt(p.users / most) * (most > 1 ? 1 : 0)).toFixed(1) })); });
    card.append(s);
  }
  const lines = u.places.map((p) => el('li', '', el('div', '', names.of(p.code)), el('div', 'end', many(p.users, 'user'))));
  if (u.unplaced) lines.push(el('li', 'muted', el('div', '', 'Unknown'), el('div', 'end', many(u.unplaced, 'user'))));
  card.append(el('ul', '', ...lines), el('p', 'small muted', 'Country of each person’s latest sign-in. A VPN shows the VPN’s country.'));
  return card;
}

function draw(d) {
  const r = d.referrals, v = d.revenue, u = d.users;
  $('referrals').replaceChildren(
    grid(stat('To pay now', eur(r.due_eur)), stat('Friends joined', r.joined), stat('Paying Pro', r.paying), stat('Paid out so far', eur(r.paid_eur))),
    list('Who to pay', r.due.map((x) => row(x.person, `${x.friend} paid ${eur(x.payment_eur)} on ${day(x.paid_on)}${x.email ? ` · ${x.email}` : ''}`,
      el('div', '', eur(x.share_eur)), action('Mark as paid', `Mark ${eur(x.share_eur)} to ${x.person} as paid`, { action: 'pay', id: x.id }))),
    'Nobody right now. When a friend pays for Pro, whoever invited them shows up here.'),
    list('Everyone’s code', r.people.map((p) => row(p.person, el('span', 'code', p.code + (p.own ? '' : ` · ${p.share_pct}%`)),
      el('div', '', `${p.joined} joined`), el('div', 'small muted', p.paid_eur ? `${eur(p.paid_eur)} paid out` : `${p.paying} paying`))), 'No codes yet.'),
    list('Friends who joined', r.friends.map((f) => row(f.person, `${f.code} · ${day(f.joined_on)} · ${many(f.lessons, 'lesson')}`, f.plan)), 'Nobody has signed up with a code yet.'),
    ...(r.history.length ? [list('Already paid', r.history.map((h) => row(h.person, `Marked paid ${day(h.paid_on)}`,
      el('div', '', eur(h.amount_eur)), action('Undo', `Undo ${eur(h.amount_eur)} to ${h.person}`, { action: 'undo', id: h.id }))), '')] : []),
  );
  const month = new Date(v.month + '-15T12:00:00Z').toLocaleDateString('en-GB', { month: 'long' });
  $('revenue').replaceChildren(
    grid(stat('Revenue so far', eur(v.total_eur)), stat('After Stripe fees', eur(v.net_eur)), stat(`Expected in ${month}`, eur(v.next_eur)), stat('Paying Pro', v.paying)),
    list(`${month}, estimated`, [
      el('li', '', el('div', '', 'Pro renewals'), el('div', 'end', eur(v.next_eur))),
      el('li', '', el('div', '', 'Referral shares to pay out'), el('div', 'end', eur(v.next_shares_eur))),
      el('li', '', el('div', '', el('b', '', 'Left for you'), el('div', 'small muted', 'before Stripe fees')), el('div', 'end', el('b', '', eur(v.next_keep_eur)))),
      el('li', 'small muted', el('div', '', `On a free trial: ${v.trials}. Each one who goes Pro adds ${eur(v.pro_month_eur)} a month.`)),
    ], ''),
    list('Payments', v.payments.map((p) => row(p.person, `${p.kind === 'Pro' ? 'Pro' : 'Question pack'} · ${day(p.paid_on)}${p.refunded ? ' · refunded' : ''}`, eur(p.eur))), 'No payments yet.'),
  );
  $('users').replaceChildren(
    grid(stat('Total users', u.total), stat('Used it in a lesson', u.tried), stat('Active, last 7 days', u.active), stat('On a free trial', u.trials)),
    ...(u.places === undefined ? [] : [map(u)]),
    list('Everyone on Pylot', u.list.map((x) => row(x.person,
      [x.email, `joined ${day(x.joined_on)}`, x.last_lesson ? `last lesson ${day(x.last_lesson)}` : 'no lesson yet', x.trial_ends ? `trial ends ${day(x.trial_ends)}` : null, x.invited_by ? `invited by ${x.invited_by}` : null].filter(Boolean).join(' · '),
      el('div', '', x.plan), el('div', 'small muted', many(x.lessons, 'lesson')), el('div', 'small muted', many(x.questions, 'question')))), 'Nobody yet.'),
    el('p', 'small muted', 'Your own accounts and people who only used the old notes app are left out.'),
  );
  $('updated').textContent = `Updated ${new Date(d.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
  notice(d.stripe_test ? 'Stripe is in test mode on the server, so real payments aren’t showing.' : d.truncated ? 'Only your latest 1,000 payments are counted.' : '');
}
function notice(text) { $('notice').textContent = text; $('notice').hidden = !text; }

function screen(id) { ['install', 'pair', 'app'].forEach((x) => { $(x).hidden = x !== id; }); }

async function load(body = { action: 'view' }, button) {
  if (busy) return;
  busy = true;
  clearTimeout(timer);
  $('refresh').disabled = $('again').disabled = true; $('refresh').textContent = 'Loading…';
  if (button) button.disabled = true;
  try {
    draw(await call(body));
    loadedAt = Date.now();
    screen('app');
  } catch (e) {
    if (e.code) {
      ['referrals', 'revenue', 'users'].forEach((id) => $(id).replaceChildren());
      loadedAt = 0;
      $('pair-text').textContent = 'Link this phone once. Send this code to Claude:';
      $('code').textContent = e.code; $('code').hidden = false;
      screen('pair');
      if (!document.hidden) timer = setTimeout(load, 5000);
    } else if (!loadedAt) {
      $('pair-text').textContent = 'Couldn’t load your numbers. Try again in a minute.';
      $('code').hidden = true;
      screen('pair');
    } else notice(body.action === 'view' ? 'Couldn’t load the latest numbers. Check your connection and refresh.' : 'That may not have saved. Refresh to check.');
    if (button) button.disabled = false;
  }
  busy = false;
  $('refresh').disabled = $('again').disabled = false; $('refresh').textContent = 'Refresh';
}

$('refresh').addEventListener('click', () => load());
$('again').addEventListener('click', () => load());
document.querySelectorAll('nav button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('nav button').forEach((x) => { if (x === b) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
  ['referrals', 'revenue', 'users'].forEach((id) => { $(id).hidden = id !== b.dataset.page; });
  $('title').textContent = b.textContent.trim();
  scrollTo(0, 0);
}));
document.addEventListener('visibilitychange', () => { if (installed && !document.hidden && Date.now() - loadedAt > 60000) load(); });
if (installed) load(); else screen('install');
