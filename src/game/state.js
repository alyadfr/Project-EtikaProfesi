import { TRANSFER, createTrip, defaultTrip, validTrip } from './routes.js'

export const characters = [
  { id: 'bona', name: 'Bona', origin: 'Batak', color: '#b3202f' },
  { id: 'aisyah', name: 'Aisyah', origin: 'Melayu', color: '#2f8f83' },
  { id: 'meiling', name: 'Meiling', origin: 'Tionghoa', color: '#c8372d' },
  { id: 'dika', name: 'Dika', origin: 'Jawa', color: '#9a6a2e' },
  { id: 'kavita', name: 'Kavita', origin: 'Tamil', color: '#e9822b' },
]

export const scenes = {
  startStop: { number: 3, title: 'Halte Awal' },
  firstRide: { number: 4, title: 'Dalam Bus Pertama' },
  terminal: { number: 5, title: 'Terminal Lapangan Merdeka' },
  transfer: { number: 6, title: 'Informasi Transit' },
  queueSecond: { number: 7, title: 'Antrean Bus Kedua' },
  secondRide: { number: 8, title: 'Dalam Bus Kedua' },
  destination: { number: 9, title: 'Halte Tujuan' },
  result: { number: 10, title: 'Penilaian' },
}

export const scenario = {
  id: 'medan-v4',
  transfer: TRANSFER,
  boardingX: 62,
  queueCount: 3,
  maxScore: 100,
}

// Area jalan dalam persen layar. Karakter bebas ke mana saja selama masih terlihat.
export const area = { minX: 3, maxX: 97, minY: 30, maxY: 100, stepX: 4, stepY: 4 }
const spawn = { startStop: { x: 20, y: 81 }, queueSecond: { x: 30, y: 84 } }

export const queueX = (ahead) => 63 - ahead * 8
export const queueY = 84
const inQueue = (status) => ['joining', 'waiting', 'ready'].includes(status)

const durations = {
  waitingFirst: 1100, waitingSecond: 750, arrivingBus: 1350, boarding: 950,
  departing: 900, moving: 4600, braking: 1300, doorsOpening: 650,
  alighting: 1100, joining: 750, waiting: 1260,
}
// rewards hanya penanda tahap yang sudah dilewati, skor cuma berkurang dari modal 100.
const rewards = { firstArrival: 0, boardSecond: 0, secondArrival: 0, finish: 0 }
const penalties = { boardFirstEarly: -25, queueEarly: -25, cutQueue: -25, firstBellEarly: -20, secondBellEarly: -20, spamBell: -20 }
const queueCodes = ['boardFirstEarly', 'queueEarly', 'cutQueue']
const expectedRewards = {
  startStop: [], firstRide: [], terminal: ['firstArrival'], transfer: ['firstArrival'],
  queueSecond: ['firstArrival'], secondRide: ['firstArrival', 'boardSecond'],
  destination: ['firstArrival', 'boardSecond', 'secondArrival'], result: Object.keys(rewards),
}
const actions = new Set(['timer', 'pause', 'resume', 'move', 'board', 'bell', 'alight', 'showTransfer', 'continueTransfer', 'join', 'finish'])
const arrivalScenes = new Set(['terminal', 'destination'])

export function getCharacter(id) {
  return characters.find((character) => character.id === id)
}

export function getScore(session) {
  const raw = Object.values(session.events).reduce((sum, points) => sum + points, 0)
  return Math.max(0, Math.min(scenario.maxScore, scenario.maxScore + raw))
}

export function isLost(session) {
  return getScore(session) === 0
}

// Kesalahan disimpan sebagai 'm01.kode' supaya bisa berulang dan urutannya tetap.
const mistakeCode = (key) => /^m\d\d\.(\w+)$/.exec(key)?.[1]

export function getMistakes(session) {
  return Object.keys(session.events).sort().map(mistakeCode).filter(Boolean)
}

export const isQueueMistake = (code) => queueCodes.includes(code)

export function getAssessment(session) {
  const mistakes = getMistakes(session)
  const queue = mistakes.filter(isQueueMistake).length
  const bell = mistakes.length - queue
  const score = getScore(session)
  return { queue: Math.max(0, 100 - queue * 25), route: 100, bell: Math.max(0, 100 - bell * 25), stars: score === 100 ? 3 : score >= 60 ? 2 : 1 }
}

export function motionLength(phase, status) {
  const key = status === 'waitingBus' ? (phase === 'startStop' ? 'waitingFirst' : 'waitingSecond') : status
  return Object.hasOwn(durations, key) ? durations[key] : 0
}

function step(session, status, details = {}) {
  return { ...session, progress: { ...details, status, leftMs: motionLength(session.phase, status) } }
}

function enter(session, phase, status, details) {
  const next = { ...session, phase, progress: null }
  return status ? step(next, status, details) : next
}

export function createSession(characterId, id, now, trip = createTrip()) {
  if (!getCharacter(characterId)) return null
  return enter({
    id, characterId, trip, scenarioId: scenario.id, schemaVersion: 3, revision: 0,
    paused: false, events: {}, activeMs: 0,
    createdAt: now, updatedAt: now, completedAt: null,
  }, 'startStop', 'waitingBus', { ...spawn.startStop })
}

function record(session, event) {
  if (Object.hasOwn(session.events, event)) return session
  return { ...session, events: { ...session.events, [event]: rewards[event] ?? penalties[event] } }
}

export function getDelay(session) {
  return session?.paused ? 0 : session?.progress?.leftMs ?? 0
}

export function isRide(phase) {
  return phase === 'firstRide' || phase === 'secondRide'
}

function advanceMotion(session) {
  const { phase, progress } = session
  switch (progress.status) {
    case 'waitingBus':
      return step(session, 'arrivingBus', progress)
    case 'arrivingBus':
      return step(session, phase === 'startStop' ? 'busReady' : 'notJoined', progress)
    case 'joining':
      return step(session, progress.ahead ? 'waiting' : 'ready', progress)
    case 'waiting': {
      const ahead = progress.ahead - 1
      return step(session, ahead > 0 ? 'waiting' : 'ready', { ...progress, ahead: Math.max(0, ahead) })
    }
    case 'boarding':
      return phase === 'startStop' ? enter(session, 'firstRide', 'departing') : enter(record(session, 'boardSecond'), 'secondRide', 'departing')
    case 'departing':
      return step(session, 'moving')
    case 'moving':
      return step(session, 'approaching')
    case 'braking': {
      const first = phase === 'firstRide'
      return enter(record(session, first ? 'firstArrival' : 'secondArrival'), first ? 'terminal' : 'destination', 'doorsOpening')
    }
    case 'doorsOpening':
      return step(session, 'arrived')
    case 'alighting':
      return step(session, 'outside')
    default:
      return session
  }
}

function progressClock(session, elapsedMs) {
  if (session.paused || !Number.isFinite(elapsedMs) || elapsedMs < 1) return session
  let remaining = Math.floor(elapsedMs)
  let next = { ...session, activeMs: session.activeMs + remaining }
  // Gunakan sisa waktu saat dua langkah animasi selesai dalam satu panggilan.
  while (getDelay(next) > 0 && remaining >= getDelay(next)) {
    const advanced = advanceMotion(next)
    if (advanced === next) break
    remaining -= getDelay(next)
    next = advanced
  }
  return remaining && getDelay(next)
    ? { ...next, progress: { ...next.progress, leftMs: Math.max(1, next.progress.leftMs - remaining) } }
    : next
}

export function applyAction(session, action, elapsed, now) {
  if (!session || session.phase === 'result' || !actions.has(action?.type)) return { session }
  if (session.paused ? action.type !== 'resume' : action.type === 'resume') return { session }
  let next = progressClock(session, elapsed)
  let message = ''
  const progress = next.progress
  const status = progress?.status

  function mistake(code) {
    const key = 'm' + String(getMistakes(next).length + 1).padStart(2, '0') + '.' + code
    next = { ...next, events: { ...next.events, [key]: penalties[code] } }
  }

  switch (action.type) {
    case 'timer':
      if (!getDelay(session)) return { session }
      break
    case 'pause':
      next = { ...next, paused: true }
      break
    case 'resume':
      next = { ...next, paused: false }
      break
    case 'move': {
      const { dx = 0, dy = 0 } = action
      if (!spawn[next.phase] || status === 'boarding' || ![-1, 0, 1].includes(dx) || ![-1, 0, 1].includes(dy) || (!dx && !dy)) return { session }
      const queued = inQueue(status)
      const from = queued ? { x: queueX(progress.ahead), y: queueY } : progress
      const x = Math.max(area.minX, Math.min(area.maxX, from.x + dx * area.stepX))
      const y = Math.max(area.minY, Math.min(area.maxY, from.y + dy * area.stepY))
      if (!queued && x === progress.x && y === progress.y) return { session }
      // Berjalan saat mengantre berarti keluar dari barisan.
      next = queued ? step(next, 'notJoined', { ahead: progress.ahead, x, y }) : { ...next, progress: { ...progress, x, y } }
      // Menyerobot: melewati orang paling belakang yang masih mengantre.
      if (next.phase === 'queueSecond' && progress.ahead > 0 && x > queueX(progress.ahead - 1) + 1) {
        // Dihitung sekali setiap kali melewati batas, bukan tiap langkah.
        if (queued || progress.x <= queueX(progress.ahead - 1) + 1) mistake('cutQueue')
      }
      break
    }
    case 'board':
      if (status === 'boarding') return { session }
      if (next.phase === 'startStop' && action.door === next.trip.firstDoor) {
        if (status !== 'busReady' || progress.x < scenario.boardingX) {
          mistake('boardFirstEarly')
          break
        }
      } else if (next.phase === 'queueSecond' && action.door === next.trip.secondDoor) {
        if (['waitingBus', 'arrivingBus'].includes(status)) return { session, message: 'Tunggu sampai K5 berhenti di halte.' }
        if (status === 'notJoined') return { session, message: 'Pilih Antre untuk masuk ke barisan.' }
        if (status !== 'ready') {
          mistake('queueEarly')
          break
        }
      } else {
        return { session }
      }
      next = step(next, 'boarding', progress)
      break
    case 'bell':
      if (!isRide(next.phase)) return { session }
      if (status === 'braking') {
        mistake('spamBell')
        break
      }
      if (status !== 'approaching') {
        mistake(next.phase === 'firstRide' ? 'firstBellEarly' : 'secondBellEarly')
        break
      }
      next = step(next, 'braking')
      break
    case 'alight':
      if (!arrivalScenes.has(next.phase) || status !== 'arrived') return { session }
      next = step(next, 'alighting')
      break
    case 'showTransfer':
      if (next.phase !== 'terminal' || status !== 'outside') return { session }
      next = enter(next, 'transfer')
      break
    case 'continueTransfer':
      if (next.phase !== 'transfer') return { session }
      next = enter(next, 'queueSecond', 'waitingBus', { ahead: scenario.queueCount, ...spawn.queueSecond })
      break
    case 'join':
      if (next.phase !== 'queueSecond' || status !== 'notJoined') return { session }
      next = step(next, 'joining', progress)
      break
    case 'finish':
      if (next.phase !== 'destination' || status !== 'outside') return { session }
      next = enter({ ...record(next, 'finish'), completedAt: now }, 'result')
      break
  }
  if (next.phase !== 'result' && isLost(next)) {
    next = enter({ ...next, paused: false, completedAt: now }, 'result')
  }
  return { session: next === session ? session : { ...next, updatedAt: now, revision: session.revision + 1 }, message }
}

function validProgress(phase, progress) {
  if (phase === 'transfer' || phase === 'result') return progress === null
  if (!progress || !Number.isInteger(progress.leftMs) || progress.leftMs < 0) return false
  const { status, leftMs } = progress
  const limit = motionLength(phase, status)
  const timed = limit > 0 && leftMs > 0 && leftMs <= limit
  const onScreen = Number.isInteger(progress.x) && progress.x >= area.minX && progress.x <= area.maxX &&
    Number.isInteger(progress.y) && progress.y >= area.minY && progress.y <= area.maxY
  if (phase === 'startStop') {
    return onScreen &&
      (status === 'busReady' ? leftMs === 0 : ['waitingBus', 'arrivingBus', 'boarding'].includes(status) && timed)
  }
  if (phase === 'queueSecond') {
    if (!onScreen || !Number.isInteger(progress.ahead) || progress.ahead < 0 || progress.ahead > scenario.queueCount) return false
    if (status === 'notJoined') return !leftMs
    if (status === 'ready') return !progress.ahead && !leftMs
    if (status === 'boarding') return !progress.ahead && timed
    if (status === 'waiting') return progress.ahead > 0 && timed
    if (status === 'joining') return timed
    return ['waitingBus', 'arrivingBus'].includes(status) && progress.ahead === scenario.queueCount && timed
  }
  if (arrivalScenes.has(phase)) {
    return ['arrived', 'outside'].includes(status) ? !leftMs : ['doorsOpening', 'alighting'].includes(status) && timed
  }
  return status === 'approaching' ? !leftMs : ['departing', 'moving', 'braking'].includes(status) && timed
}

export function upgradeSession(session) {
  if (session?.schemaVersion === 2) return { ...session, schemaVersion: 3, trip: defaultTrip }
  if (session?.schemaVersion !== 1) return session
  let progress = session.progress
  if (!progress && arrivalScenes.has(session.phase)) progress = { status: 'outside', leftMs: 0 }
  const limit = motionLength(session.phase, progress?.status)
  if (limit && progress.leftMs > limit) progress = { ...progress, leftMs: limit }
  return { ...session, schemaVersion: 3, trip: defaultTrip, progress }
}

export function validateSession(session) {
  if (!session || typeof session.id !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(session.id) ||
      session.scenarioId !== scenario.id || session.schemaVersion !== 3 || !validTrip(session.trip) || !getCharacter(session.characterId) ||
      !Object.hasOwn(scenes, session.phase) || typeof session.paused !== 'boolean' ||
      !Number.isSafeInteger(session.revision) || session.revision < 0 ||
      !Number.isSafeInteger(session.activeMs) || session.activeMs < 0 ||
      !Number.isFinite(Date.parse(session.createdAt)) || !Number.isFinite(Date.parse(session.updatedAt)) ||
      (session.phase === 'result' ? !Number.isFinite(Date.parse(session.completedAt)) : session.completedAt !== null) ||
      !session.events || typeof session.events !== 'object' || Array.isArray(session.events) ||
      !validProgress(session.phase, session.progress)) return false
  const entries = Object.entries(session.events)
  // Pemain yang kalah berhenti di tengah jalan, jadi tahapnya boleh belum lengkap.
  const lost = session.phase === 'result' && isLost(session)
  const required = lost ? [] : expectedRewards[session.phase]
  return required.every((name) => session.events[name] === rewards[name]) &&
    entries.every(([name, value]) => ((lost || required.includes(name)) && value === rewards[name]) ||
      (Object.hasOwn(penalties, mistakeCode(name) ?? '') && value === penalties[mistakeCode(name)]))
}
