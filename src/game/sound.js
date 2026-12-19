// Pengatur suara FlowBus. Ganti file di public/sounds/ untuk memakai musikmu sendiri,
// atau ubah nama/ekstensi di objek `files` di bawah.
const base = import.meta.env.BASE_URL + 'sounds/'
const files = { home: 'home.mp3', play: 'play.mp3', win: 'win.mp3', lose: 'lose.mp3' }
const loops = new Set(['home', 'play'])
const volume = { home: 0.45, play: 0.35, win: 0.8, lose: 0.8 }

const tracks = {}
let current = null     // nama track latar yang sedang dipilih
let muted = false
let unlocked = false

try { muted = localStorage.getItem('flowbus-muted') === '1' } catch { /* storage diblokir */ }

function track(name) {
  if (!tracks[name]) {
    const audio = new Audio(base + files[name])
    audio.loop = loops.has(name)
    audio.volume = volume[name]
    audio.preload = 'auto'
    tracks[name] = audio
  }
  return tracks[name]
}

function tryPlay(audio) {
  audio.play().catch(() => { /* diblokir browser sampai pemain klik; ditangani unlock() */ })
}

// Browser memblokir suara sebelum ada interaksi pertama. Setelah klik/tombol pertama, putar lagi.
function unlock() {
  if (unlocked) return
  unlocked = true
  window.removeEventListener('pointerdown', unlock)
  window.removeEventListener('keydown', unlock)
  if (current && !muted) tryPlay(track(current))
}
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', unlock)
  window.addEventListener('keydown', unlock)
}

export function isMuted() { return muted }

export function setMuted(value) {
  muted = value
  try { localStorage.setItem('flowbus-muted', value ? '1' : '0') } catch { /* abaikan */ }
  Object.values(tracks).forEach((audio) => { if (muted) audio.pause() })
  if (!muted && current) tryPlay(track(current))
}

function stopAll(except) {
  for (const [name, audio] of Object.entries(tracks)) {
    if (name !== except) { audio.pause(); audio.currentTime = 0 }
  }
}

// Musik latar: 'home' | 'play' | null (hening). Memanggil dengan track yang sama tidak mengulang dari awal.
export function playMusic(name) {
  if (current === name) { if (name && !muted && track(name).paused) tryPlay(track(name)); return }
  current = name
  stopAll(name)
  if (name && !muted) tryPlay(track(name))
}

export function pauseMusic() { if (current) track(current).pause() }
export function resumeMusic() { if (current && !muted) tryPlay(track(current)) }

// Efek sekali putar: 'win' | 'lose'. Musik latar dihentikan.
export function playResult(name) {
  current = null
  stopAll(name)
  const audio = track(name)
  audio.currentTime = 0
  if (!muted) tryPlay(audio)
}
