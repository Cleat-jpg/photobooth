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

// Crops to one half of a frame, mirrors to match the preview, turns black and white.
function snap(video) {
  const W = 480, H = 540;
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const x = c.getContext('2d', { willReadFrequently: true });
  const scale = Math.max(W / video.videoWidth, H / video.videoHeight);
  const w = video.videoWidth * scale, h = video.videoHeight * scale;
  x.translate(W, 0);
  x.scale(-1, 1);
  x.drawImage(video, (W - w) / 2, (H - h) / 2, w, h);
  const img = x.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const grey = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    d[i] = d[i + 1] = d[i + 2] = (grey - 128) * 1.15 + 128 + (Math.random() - 0.5) * 16;
  }
  x.putImageData(img, 0, 0);
  return c.toDataURL('image/jpeg', 0.85);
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

async function composeStrip(host, guest) {
  const FW = 960, FH = 540, PAD = 36, GAP = 22;
  const c = Object.assign(document.createElement('canvas'), { width: FW + PAD * 2, height: FH * 4 + GAP * 3 + PAD * 2 });
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 4; i++) {
    const y = PAD + i * (FH + GAP);
    for (const [k, src] of [host[i], guest[i]].entries()) {
      const img = picture(src);
      await img.decode();
      x.drawImage(img, PAD + k * FW / 2, y, FW / 2, FH);
    }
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
  const composed = composeStrip(host, guest);
  $('strip').classList.add('developing');
  await sleep(1800);
  $('print').src = await composed;
  $('strip').hidden = true;
  $('printer').hidden = false;
  await sleep(4200);
  show({
    title: 'Your strip\nis ready',
    body: 'Two places, one strip. Save it before the link expires.',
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
    history.pushState(null, '', HOME + '?b=' + id);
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
    actions: [['Start', async (button) => {
      button.disabled = true;
      let video;
      try { video = await openCamera(); } catch (e) {
        button.disabled = false;
        $('body').textContent = e.message;
        return;
      }
      show({ title: 'Your half\nis waiting', song: true });
      guestSave(id, host, await takePhotos(video, 1));
    }]],
  });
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
