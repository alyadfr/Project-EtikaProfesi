import { upgradeSession, validateSession } from './state.js'

export class SessionConflict extends Error {}

let databasePromise

function database() {
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open('flowbus', 1)
      request.onupgradeneeded = () => {
        const db = request.result
        db.createObjectStore('sessions', { keyPath: 'id' })
        const events = db.createObjectStore('scoreEvents', { keyPath: ['sessionId', 'code'] })
        events.createIndex('bySession', 'sessionId')
        db.createObjectStore('slot', { keyPath: 'id' })
      }
      request.onsuccess = () => {
        const db = request.result
        db.onversionchange = () => { db.close(); databasePromise = undefined }
        resolve(db)
      }
      request.onerror = () => reject(request.error)
      request.onblocked = () => reject(new Error('Penyimpanan sedang dipakai tab lain.'))
    })
  }
  return databasePromise
}

function read(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function transact(mode, callback) {
  const db = await database()
  const tx = db.transaction(['sessions', 'scoreEvents', 'slot'], mode)
  const done = new Promise((resolve, reject) => {
    tx.oncomplete = resolve
    tx.onabort = () => reject(tx.error ?? new Error('Penyimpanan dibatalkan.'))
  })
  done.catch(() => {})
  try {
    const value = await callback(tx.objectStore('sessions'), tx.objectStore('scoreEvents'), tx.objectStore('slot'))
    await done
    return value
  } catch (error) {
    try { tx.abort() } catch { /* Already closed. */ }
    throw error
  }
}

const emptySlot = () => ({ id: 'device', active: null, last: null })

async function restore(sessions, events, id) {
  if (typeof id !== 'string') return null
  const [session, scoreItems] = await Promise.all([read(sessions.get(id)), read(events.index('bySession').getAll(id))])
  if (!session) return null
  return upgradeSession({ ...session, events: Object.fromEntries(scoreItems.map(({ code, points }) => [code, points])) })
}

export function readSessions() {
  return transact('readonly', async (sessions, events, slots) => {
    const slot = await read(slots.get('device')) ?? emptySlot()
    const [active, last] = await Promise.all([
      restore(sessions, events, slot.active),
      restore(sessions, events, slot.last),
    ])
    const validActive = validateSession(active) && active.phase !== 'result' ? active : null
    const validLast = validateSession(last) && last.phase === 'result' ? last : null
    return {
      active: validActive,
      last: validLast,
      invalid: Boolean(slot.active && !validActive),
      version: { id: slot.active ?? null, revision: active?.revision ?? null },
    }
  })
}

function save(sessions, events, session, previousEvents = {}) {
  const { events: entries, ...row } = session
  sessions.put(row)
  for (const [code, points] of Object.entries(entries)) {
    if (!Object.hasOwn(previousEvents, code)) events.add({ sessionId: session.id, code, points })
  }
}

async function remove(sessions, events, id) {
  if (typeof id !== 'string') return
  const keys = await read(events.index('bySession').getAllKeys(id))
  for (const key of keys) events.delete(key)
  sessions.delete(id)
}

export function startSession(session, expected) {
  return transact('readwrite', async (sessions, events, slots) => {
    const slot = await read(slots.get('device')) ?? emptySlot()
    if (slot.active !== expected.id) throw new SessionConflict()
    if (typeof slot.active === 'string') {
      const active = await read(sessions.get(slot.active))
      if ((active?.revision ?? null) !== expected.revision) throw new SessionConflict()
      await remove(sessions, events, slot.active)
    }
    save(sessions, events, session)
    slots.put({ ...slot, active: session.id })
  })
}

export function commitSession(previous, next) {
  return transact('readwrite', async (sessions, events, slots) => {
    const slot = await read(slots.get('device')) ?? emptySlot()
    const stored = await read(sessions.get(previous.id))
    // Cek revisi supaya aksi dari tab lama tidak menimpa progres terbaru.
    if (slot.active !== previous.id || stored?.revision !== previous.revision) throw new SessionConflict()
    save(sessions, events, next, previous.events)
    if (next.phase === 'result') {
      await remove(sessions, events, slot.last)
      slots.put({ ...slot, active: null, last: next.id })
    }
  })
}
