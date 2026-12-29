const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const HEART = 'M12 21C5 15.5 2 12 2 8a5 5 0 0 1 10-1.8A5 5 0 0 1 22 8c0 4-3 7.5-10 13z';

$('name').textContent = $('printerName').textContent = CONFIG.name;
document.title = CONFIG.name;
document.documentElement.style.setProperty('--pose', CONFIG.secondsPerPose + 's');

/* ---------- screen helpers ---------- */

function show({ title, body = '', actions = [], link = '', song = false }) {
  $('title').textContent = title;
  $('body').textContent = body;
  $('link').textContent = link;
  $('song').classList.toggle('off', !song);
  $('actions').replaceChildren(...actions.map(([label, onClick], i) => {
    const b = document.createElement('button');
    b.textContent = label;
    if (i === 0) b.className = 'main';
    b.onclick = () => onClick(b);
    return b;
  }));
}

const picture = (src) => Object.assign(new Image(), { src, alt: '' });

// halves: { host: [4 photos] | null, guest: [4 photos] | null }
function drawStrip({ host, guest }) {
  $('printer').hidden = true;
  $('strip').hidden = false;
  $('strip').classList.remove('developing');
  $('strip').replaceChildren(...[0, 1, 2, 3].map((i) => {
    const frame = document.createElement('div');
    frame.className = 'frame';
    for (const photos of [host, guest]) {
      const half = document.createElement('div');
      half.className = 'half';
      half.dataset.name = CONFIG.name;
      if (photos) half.append(picture(photos[i]));
      frame.append(half);
    }
    return frame;
  }));
}

/* ---------- filters ---------- */

// Each look is a list of steps, applied in order. Add, remove or tweak looks here.
const FILTERS = {
  color: { name: 'Color', steps: [] },
  bw: { name: 'B&W', steps: [['grayscale', 1], ['contrast', 1.15]] },
  noir: { name: 'Noir', steps: [['grayscale', 1], ['brightness', 0.9], ['contrast', 1.65]] },
  soft: { name: 'Soft', steps: [['grayscale', 1], ['contrast', 0.8], ['brightness', 1.18]] },
  sepia: { name: 'Sepia', steps: [['sepia', 0.85], ['contrast', 1.08]] },
  film: { name: 'Film', steps: [['sepia', 0.3], ['saturate', 1.4], ['contrast', 1.08]] },
  faded: { name: 'Faded', steps: [['saturate', 0.6], ['contrast', 0.78], ['brightness', 1.15]] },
  pop: { name: 'Pop', steps: [['saturate', 1.8], ['contrast', 1.2]] },
};

// The same maths browsers use for CSS filters. Done by hand because Safari
// can't apply CSS filters to a canvas.
const saturation = (s) => [
  0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s,
  0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s,
  0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s,
];
const MATRIX = {
  saturate: saturation,
  grayscale: (v) => saturation(1 - v),
  sepia: (v) => {
    const s = 1 - v;
    return [
      0.393 + 0.607 * s, 0.769 - 0.769 * s, 0.189 - 0.189 * s,
      0.349 - 0.349 * s, 0.686 + 0.314 * s, 0.168 - 0.168 * s,
      0.272 - 0.272 * s, 0.534 - 0.534 * s, 0.131 + 0.869 * s,
    ];
  },
};

// Applies a look, plus a little film grain, to one area of a canvas.
function applyFilter(ctx, key, x, y, w, h) {
  const { steps } = FILTERS[key];
  if (!steps.length) return;
  const data = ctx.getImageData(x, y, w, h), d = data.data;
  for (const [fn, v] of steps) {
    const m = MATRIX[fn]?.(v);
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (m) {
        d[i] = m[0] * r + m[1] * g + m[2] * b;
        d[i + 1] = m[3] * r + m[4] * g + m[5] * b;
        d[i + 2] = m[6] * r + m[7] * g + m[8] * b;
      } else {
        const shift = fn === 'contrast' ? 127.5 * (1 - v) : 0; // otherwise brightness
        d[i] = r * v + shift;
        d[i + 1] = g * v + shift;
        d[i + 2] = b * v + shift;
      }
    }
  }
  for (let i = 0; i < d.length; i += 4) {
    const grain = (Math.random() - 0.5) * 16;
    d[i] += grain;
    d[i + 1] += grain;
    d[i + 2] += grain;
  }
  ctx.putImageData(data, x, y);
}

// Adds the row of filter buttons above the main buttons.
function showFilters(onChoose) {
  const row = document.createElement('div');
  row.className = 'filters';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'Filters');
  for (const [key, { name }] of Object.entries(FILTERS)) {
    const b = document.createElement('button');
    b.textContent = name;
    b.dataset.filter = key;
    b.setAttribute('aria-pressed', key === 'color');
    b.onclick = () => {
      [...row.children].forEach((el) => el.setAttribute('aria-pressed', el === b));
      onChoose(key);
    };
    row.append(b);
  }
  $('actions').prepend(row);
}

/* ---------- music ---------- */

let stopMusic = () => {};

function jingle() {
  const ctx = new AudioContext();
  const out = ctx.createGain();
  out.gain.value = 0.16;
  out.connect(ctx.destination);
  const note = (midi, at, len, type, vol) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, at + len);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + len);
  };
  const beat = 0.27;
  const tune = [76, 79, 84, 79, 81, 77, 72, 77, 74, 77, 83, 79, 84, 0, 79, 0];
  const bass = [48, 53, 55, 48];
  const total = CONFIG.secondsPerPose * 4 + 3;
  for (let i = 0; i * beat < total; i++) {
    const at = ctx.currentTime + 0.05 + i * beat;
    const n = tune[i % 16];
    if (n) { note(n, at, 0.9, 'sine', 0.7); note(n + 12, at, 0.4, 'sine', 0.2); }
    if (i % 2 === 0) note(bass[Math.floor((i % 16) / 4)], at, 0.5, 'triangle', 0.8);
  }
  return () => {
    out.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6);
    setTimeout(() => ctx.close(), 800);
  };
}

function startMusic() {
  if (!CONFIG.song) { stopMusic = jingle(); return; }
  const audio = new Audio(CONFIG.song);
  audio.currentTime = CONFIG.songStartsAt;
  audio.play().catch((e) => console.warn('Could not play the song:', e));
  stopMusic = () => audio.pause();
}

/* ---------- camera ---------- */

async function openCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('The camera only works on a secure (https) address. Open this page over https and try again.');
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    const video = document.createElement('video');
    video.muted = video.playsInline = true;
    video.srcObject = stream;
    await video.play();
    return video;
  } catch (e) {
    if (e.name === 'NotAllowedError') throw new Error('Camera access is blocked. Allow it in your browser’s address bar, then try again.');
    if (e.name === 'NotFoundError') throw new Error('No camera found. Plug one in or open this page on your phone.');
    throw new Error('The camera didn’t start. Close other apps that might be using it, then try again.');
  }
}

// Crops to one half of a frame and mirrors to match the preview. Stays in color.
function snap(video) {
  const W = 480, H = 540;
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const x = c.getContext('2d');
  const scale = Math.max(W / video.videoWidth, H / video.videoHeight);
  const w = video.videoWidth * scale, h = video.videoHeight * scale;
  x.translate(W, 0);
  x.scale(-1, 1);
  x.drawImage(video, (W - w) / 2, (H - h) / 2, w, h);
  return c.toDataURL('image/jpeg', 0.9);
}

// Runs all four poses. side: 0 = left (host), 1 = right (guest).
async function takePhotos(video, side) {
  const photos = [];
  const frames = [...$('strip').children];
  const bars = [...$('bars').children];
  bars.forEach((b) => (b.className = ''));
  startMusic();
  try {
    for (let i = 0; i < 4; i++) {
      const frame = frames[i], half = frame.children[side], other = frame.children[1 - side];
      const tag = Object.assign(document.createElement('span'), { className: 'tag', textContent: `${i + 1}/4` });
      const count = Object.assign(document.createElement('span'), { className: 'count' });
      half.append(video);
      video.play();
      if (!other.firstChild) other.classList.add('guide');
      frame.append(tag, count);
      $('line').textContent = CONFIG.lines[i];
      bars[i].className = 'now';

      for (let n = 3; n > 0; n--) {
        count.textContent = n;
        await sleep(CONFIG.secondsPerPose * 1000 / 3);
      }

      photos.push(snap(video));
      half.replaceChildren(picture(photos[i]));
      other.classList.remove('guide');
      tag.remove();
      count.remove();
      bars[i].className = 'on';
      frame.classList.add('flash');
      if (side === 1 && i === 0) {
        frame.insertAdjacentHTML('beforeend', `<svg class="heart" viewBox="0 0 24 24"><path d="${HEART}"/></svg>`);
      }
    }
    await sleep(700);
  } finally {
    video.srcObject.getTracks().forEach((t) => t.stop());
    stopMusic();
  }
  return photos;
}

/* ---------- finished strip ---------- */

async function composeStrip(host, guest, key) {
  const FW = 960, FH = 540, PAD = 36, GAP = 22;
  const c = Object.assign(document.createElement('canvas'), { width: FW + PAD * 2, height: FH * 4 + GAP * 3 + PAD * 2 });
  const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff';
  x.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 4; i++) {
    const y = PAD + i * (FH + GAP);
    for (const [k, src] of [host[i], guest[i]].entries()) {
      const img = picture(src);
      await img.decode();
      x.drawImage(img, PAD + k * FW / 2, y, FW / 2, FH);
    }
    applyFilter(x, key, PAD, y, FW, FH); // before the heart, so it stays red
  }
  const size = 76 / 24;
  x.translate(c.width / 2 - 38, PAD + FH / 2 - 38);
  x.scale(size, size);
  x.fillStyle = '#d3142b';
  x.fill(new Path2D(HEART));
  return c.toDataURL('image/jpeg', 0.92);
}

async function printStrip(host, guest) {
  show({ title: 'Printing\nyour strip' });
  drawStrip({ host, guest });
  const looks = {}; // finished strips by filter, so switching back is instant
  const strip = (key) => (looks[key] ||= composeStrip(host, guest, key));
  strip('color');
  $('strip').classList.add('developing');
  await sleep(1800);
  $('print').src = await strip('color');
  $('strip').hidden = true;
  $('printer').hidden = false;
  await sleep(4200);
  show({
    title: 'Your strip\nis ready',
    body: 'Pick a filter, then save it before the link expires.',
    actions: [
      ['Save the strip', () => {
        const a = document.createElement('a');
        a.href = $('print').src;
        a.download = `${CONFIG.name.replace(/\s+/g, '-')}-strip.jpg`;
        a.click();
      }],
      ['Start a new one', () => { history.pushState(null, '', HOME); hostStart(); }],
    ],
  });
  let chosen;
  showFilters(async (key) => {
    chosen = key;
    const src = await strip(key);
    if (chosen === key) $('print').src = src;
  });
}

/* ---------- database (Supabase) ---------- */

const HOME = location.pathname; // on GitHub Pages the site lives in a subfolder
const DB = CONFIG.supabaseUrl.trim().replace(/\/+$/, '');
const KEY = CONFIG.supabaseKey.trim();

// Calls one of the functions created by setup.sql.
async function db(name, args) {
  const res = await fetch(`${DB}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    console.error('Database error', res.status, data);
    throw Object.assign(new Error('Database error'), { status: res.status });
  }
  return data;
}

const notSaved = (e) => e.status
  ? 'Your photos are still here, but the database didn’t accept them. If this is your site, check the setup steps in the README.'
  : 'Your photos are still here, but they couldn’t be uploaded. Check your connection.';

// Remembers which booths were made in this browser, so reopening your own link
// shows "your half is ready" and doesn't ask you to pose as your friend.
const mine = {
  list() { try { return JSON.parse(localStorage.getItem('myBooths')) || []; } catch { return []; } },
  add(id) { try { localStorage.setItem('myBooths', JSON.stringify([...this.list(), id].slice(-50))); } catch {} },
};

/* ---------- host: first half ---------- */

let waitingFor = null; // booth the host's page is watching

function hostStart() {
  waitingFor = null;
  drawStrip({});
  show({
    title: '4 poses\n1 song\n2 cities',
    body: 'Take your half of the strip, then send it to a friend to fill in theirs.',
    actions: [['Start', hostShoot]],
  });
}

async function hostShoot(button) {
  waitingFor = null;
  button.disabled = true;
  let video;
  try { video = await openCamera(); } catch (e) {
    button.disabled = false;
    $('body').textContent = e.message;
    return;
  }
  drawStrip({});
  show({ title: '4 poses\n1 song\n2 cities', song: true });
  hostSave(await takePhotos(video, 0));
}

async function hostSave(photos) {
  show({ title: 'Saving\nyour half' });
  try {
    const id = await db('create_booth', { p_photos: photos });
    mine.add(id);
    history.pushState(null, '', `${HOME}?b=${id}`);
    hostReady(id, photos);
  } catch (e) {
    show({
      title: 'Not saved\nyet',
      body: notSaved(e),
      actions: [['Try again', () => hostSave(photos)], ['Retake', hostShoot]],
    });
  }
}

async function hostReady(id, photos) {
  const link = `${location.origin}${HOME}?b=${id}`;
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  drawStrip({ host: photos });
  show({
    title: 'Your half\nis ready',
    body: local
      ? 'This is a test link. It only opens on this computer until you put the site online.'
      : 'Send this link to your friend. They’ll see the pose you left them and add their own. Keep this page open to see it print.',
    actions: [['Send the link', (b) => sendLink(link, b)], ['Retake', hostShoot]],
    link,
  });

  waitingFor = id;
  while (waitingFor === id) {
    await sleep(5000);
    if (waitingFor !== id) return;
    const booth = await db('get_booth', { p_id: id }).catch(() => null);
    if (booth?.guest && waitingFor === id) {
      waitingFor = null;
      printStrip(booth.host, booth.guest);
    }
  }
}

async function sendLink(link, button) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: CONFIG.name, text: 'Your half is waiting', url: link }); return; } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(link);
    button.textContent = 'Link copied';
  } catch {
    getSelection().selectAllChildren($('link'));
    button.textContent = 'Copy it below';
  }
  setTimeout(() => (button.textContent = 'Send the link'), 2000);
}

/* ---------- guest: second half ---------- */

function guestStart(id, host) {
  drawStrip({ host });
  show({
    title: 'Your half\nis waiting',
    body: 'Your friend already posed. Match them, 4 photos, one after another.',
    actions: [['Start', (button) => guestShoot(id, host, button)]],
  });
}

async function guestShoot(id, host, button) {
  button.disabled = true;
  let video;
  try { video = await openCamera(); } catch (e) {
    button.disabled = false;
    $('body').textContent = e.message;
    return;
  }
  show({ title: 'Your half\nis waiting', song: true });
  guestSave(id, host, await takePhotos(video, 1));
}

async function guestSave(id, host, photos) {
  show({ title: 'Saving\nyour half' });
  try {
    // Returns false if someone else finished this booth first. This person still gets their own strip.
    await db('add_guest', { p_id: id, p_photos: photos });
  } catch (e) {
    show({
      title: 'Not saved\nyet',
      body: notSaved(e),
      actions: [['Try again', () => guestSave(id, host, photos)]],
    });
    return;
  }
  printStrip(host, photos);
}

/* ---------- start ---------- */

async function open() {
  if (!DB || !KEY) {
    drawStrip({});
    return show({ title: 'Almost\nready', body: 'Add your Supabase URL and key to config.js to switch the booth on. The steps are in the README.' });
  }
  const id = new URLSearchParams(location.search).get('b');
  if (!id) return hostStart();
  drawStrip({});
  show({ title: 'Opening\nthe booth' });
  try {
    const booth = await db('get_booth', { p_id: id });
    if (!booth) return boothGone();
    const { host, guest } = booth;
    if (guest) printStrip(host, guest);
    else if (mine.list().includes(id)) hostReady(id, host);
    else guestStart(id, host);
  } catch {
    show({
      title: 'Couldn’t open\nthe booth',
      body: 'Check your connection and try again.',
      actions: [['Try again', open]],
    });
  }
}

function boothGone() {
  show({
    title: 'This booth\nis gone',
    body: 'The link may be mistyped or expired.',
    actions: [['Start a new one', () => { history.pushState(null, '', HOME); hostStart(); }]],
  });
}
window.addEventListener('popstate', () => location.reload());
open();
