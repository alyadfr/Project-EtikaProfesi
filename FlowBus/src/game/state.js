export const characters = [
  { id: 'carmen', name: 'Carmen' },
  { id: 'jaemin', name: 'Jaemin' },
  { id: 'keonho', name: 'Keonho' },
  { id: 'stella', name: 'Stella' },
  { id: 'chenle', name: 'Chenle' },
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
  id: 'medan-v2',
  firstBus: 'K6',
  secondBus: 'K5',
  transfer: 'Lapangan Merdeka',
  destination: 'Tembung',
  firstDoor: 1,
  secondDoor: 3,
  boardingPosition: 4,
  endOfPath: 4,
  queueCount: 3,
  maxScore: 320,
}

const durations = {
  waitingFirst: 1100, waitingSecond: 750, arrivingBus: 1350, boarding: 950,
  departing: 900, moving: 4600, braking: 1300, doorsOpening: 650,
  alighting: 1100, joining: 750, waiting: 1260,
}
const rewards = { firstArrival: 80, boardSecond: 80, secondArrival: 80, finish: 80 }
const penalties = { boardFirstEarly: -10, queueEarly: -10, firstBellEarly: -10, secondBellEarly: -10 }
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
  return Math.max(0, Math.min(scenario.maxScore, raw))
}

export function getAssessment(session) {
  const queue = Number(Object.hasOwn(session.events, 'boardFirstEarly')) + Number(Object.hasOwn(session.events, 'queueEarly'))
  const bell = Number(Object.hasOwn(session.events, 'firstBellEarly')) + Number(Object.hasOwn(session.events, 'secondBellEarly'))
  return { queue: 100 - queue * 25, route: 100, bell: 100 - bell * 25, stars: Math.max(1, 5 - queue - bell) }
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

export function createSession(characterId, id, now) {
  if (!getCharacter(characterId)) return null
  return enter({
    id, characterId, scenarioId: scenario.id, schemaVersion: 2, revision: 0,
    paused: false, events: {}, activeMs: 0,
    createdAt: now, updatedAt: now, completedAt: null,
  }, 'startStop', 'waitingBus', { position: 0 })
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
      return step(session, 'waiting', progress)
    case 'waiting': {
      const ahead = progress.ahead - 1
      return step(session, ahead ? 'waiting' : 'ready', { ahead })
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

  function mistake(code, feedback) {
    const penalized = record(next, code)
    message = penalized === next ? feedback : feedback + ' −10 poin.'
    next = penalized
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
      if (next.phase !== 'startStop' || status === 'boarding' || ![-1, 1].includes(action.direction)) return { session }
      const position = Math.max(0, Math.min(scenario.endOfPath, progress.position + action.direction))
      if (position === progress.position) return { session }
      next = { ...next, progress: { ...progress, position } }
      break
    }
    case 'board':
      if (status === 'boarding') return { session }
      if (next.phase === 'startStop' && action.door === scenario.firstDoor) {
        if (status !== 'busReady' || progress.position < scenario.boardingPosition) {
          mistake('boardFirstEarly', 'Tunggu K6 berhenti dan berjalan sampai ke pintu depan.')
          break
        }
      } else if (next.phase === 'queueSecond' && action.door === scenario.secondDoor) {
        if (['waitingBus', 'arrivingBus'].includes(status)) return { session, message: 'Tunggu sampai K5 berhenti di halte.' }
        if (status === 'notJoined') return { session, message: 'Pilih Antre untuk masuk ke barisan.' }
        if (status !== 'ready') {
          mistake('queueEarly', 'Tunggu giliran. Masih ada penumpang di depan.')
          break
        }
      } else {
        return { session }
      }
      next = step(next, 'boarding', progress)
      break
    case 'bell':
      if (!isRide(next.phase) || status === 'braking') return { session }
      if (status !== 'approaching') {
        mistake(next.phase === 'firstRide' ? 'firstBellEarly' : 'secondBellEarly', 'Tunggu hingga bus mendekati halte.')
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
      next = enter(next, 'queueSecond', 'waitingBus', { ahead: scenario.queueCount })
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
  return { session: next === session ? session : { ...next, updatedAt: now, revision: session.revision + 1 }, message }
}

function validProgress(phase, progress) {
  if (phase === 'transfer' || phase === 'result') return progress === null
  if (!progress || !Number.isInteger(progress.leftMs) || progress.leftMs < 0) return false
  const { status, leftMs } = progress
  const limit = motionLength(phase, status)
  const timed = limit > 0 && leftMs > 0 && leftMs <= limit
  if (phase === 'startStop') {
    return Number.isInteger(progress.position) && progress.position >= 0 && progress.position <= scenario.endOfPath &&
      (status === 'busReady' ? leftMs === 0 : ['waitingBus', 'arrivingBus', 'boarding'].includes(status) && timed)
  }
  if (phase === 'queueSecond') {
    if (!Number.isInteger(progress.ahead) || progress.ahead < 0 || progress.ahead > scenario.queueCount) return false
    if (status === 'notJoined') return progress.ahead === scenario.queueCount && !leftMs
    if (status === 'ready') return !progress.ahead && !leftMs
    if (status === 'boarding') return !progress.ahead && timed
    if (status === 'waiting') return progress.ahead > 0 && timed
    return ['waitingBus', 'arrivingBus', 'joining'].includes(status) && progress.ahead === scenario.queueCount && timed
  }
  if (arrivalScenes.has(phase)) {
    return ['arrived', 'outside'].includes(status) ? !leftMs : ['doorsOpening', 'alighting'].includes(status) && timed
  }
  return status === 'approaching' ? !leftMs : ['departing', 'moving', 'braking'].includes(status) && timed
}

export function upgradeSession(session) {
  if (session?.schemaVersion !== 1) return session
  let progress = session.progress
  if (!progress && arrivalScenes.has(session.phase)) progress = { status: 'outside', leftMs: 0 }
  const limit = motionLength(session.phase, progress?.status)
  if (limit && progress.leftMs > limit) progress = { ...progress, leftMs: limit }
  return { ...session, schemaVersion: 2, progress }
}

export function validateSession(session) {
  if (!session || typeof session.id !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(session.id) ||
      session.scenarioId !== scenario.id || session.schemaVersion !== 2 || !getCharacter(session.characterId) ||
      !Object.hasOwn(scenes, session.phase) || typeof session.paused !== 'boolean' ||
      !Number.isSafeInteger(session.revision) || session.revision < 0 ||
      !Number.isSafeInteger(session.activeMs) || session.activeMs < 0 ||
      !Number.isFinite(Date.parse(session.createdAt)) || !Number.isFinite(Date.parse(session.updatedAt)) ||
      (session.phase === 'result' ? !Number.isFinite(Date.parse(session.completedAt)) : session.completedAt !== null) ||
      !session.events || typeof session.events !== 'object' || Array.isArray(session.events) ||
      !validProgress(session.phase, session.progress)) return false
  const entries = Object.entries(session.events)
  const required = expectedRewards[session.phase]
  return required.every((name) => session.events[name] === rewards[name]) &&
    entries.every(([name, value]) => (required.includes(name) && value === rewards[name]) ||
      (Object.hasOwn(penalties, name) && value === penalties[name]))
}
