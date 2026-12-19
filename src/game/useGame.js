import { useCallback, useEffect, useRef, useState } from 'react'
import { applyAction, createSession, getDelay } from './state.js'
import { commitSession, readSessions, SessionConflict, startSession } from './sessions.js'

const blankVersion = { id: null, revision: null }
const initial = {
  screen: 'home', active: null, last: null, version: blankVersion, invalid: false,
  ready: false, transient: false, busy: false, message: '',
}

const noSave = 'Progres sesi ini tidak tersimpan setelah halaman ditutup.'
const stale = 'Progres berubah di tab lain. Silakan lanjutkan dari beranda.'

export function useGame() {
  const [state, setState] = useState(initial)
  const current = useRef(initial)
  const clockStart = useRef(0)

  const update = useCallback((patch) => {
    current.current = { ...current.current, ...patch }
    setState(current.current)
  }, [])

  useEffect(() => {
    let mounted = true
    readSessions().then((stored) => {
      if (mounted) update({ ...stored, ready: true })
    }).catch(() => {
      if (mounted) update({ ready: true, transient: true, message: noSave })
    })
    return () => { mounted = false }
  }, [update])

  const recover = useCallback(async (fallback) => {
    try {
      const stored = await readSessions()
      update({ ...stored, screen: 'home', busy: false, message: stale })
    } catch {
      update({ ...fallback, busy: false, transient: true, message: noSave })
    }
  }, [update])

  const begin = useCallback(async (id) => {
    const state = current.current
    if (state.busy || !state.ready) return
    const session = createSession(id, crypto.randomUUID(), new Date().toISOString())
    if (!session) return
    update({ busy: true, message: '' })
    let transient = state.transient
    if (!transient) {
      try {
        await startSession(session, state.version)
      } catch (error) {
        if (error instanceof SessionConflict) {
          await recover({ screen: 'characters' })
          return
        }
        transient = true
      }
    }
    clockStart.current = performance.now()
    update({
      screen: 'playing', active: session, invalid: false, busy: false, transient,
      version: { id: session.id, revision: 0 }, message: transient ? noSave : '',
    })
  }, [recover, update])

  const dispatch = useCallback(async (action, options = {}) => {
    const state = current.current
    if (!state.active || state.busy) return
    const starting = Boolean(options.open)
    const now = performance.now()
    const elapsed = starting || state.active.paused ? 0 : Math.max(0, now - clockStart.current)
    const { session, message } = applyAction(state.active, action, elapsed, new Date().toISOString())
    if (session === state.active) {
      if (options.home) update({ screen: 'home', message: '' })
      else if (starting) {
        clockStart.current = now
        update({ screen: 'playing', message: '' })
      } else if (message) update({ message })
      return
    }

    update({ busy: true })
    let transient = state.transient
    if (!transient) {
      try {
        await commitSession(state.active, session)
      } catch (error) {
        if (error instanceof SessionConflict) {
          await recover({ screen: 'home' })
          return
        }
        transient = true
      }
    }
    clockStart.current = now
    const finished = session.phase === 'result'
    update({
      screen: finished ? 'result' : options.home ? 'home' : 'playing',
      active: finished ? null : session,
      last: finished ? session : state.last,
      version: finished ? blankVersion : { id: session.id, revision: session.revision },
      busy: false, transient, message: message || (transient && !state.transient ? noSave : ''),
    })
  }, [recover, update])

  useEffect(() => {
    const delay = getDelay(state.active)
    if (state.screen !== 'playing' || state.busy || !delay || document.hidden) return
    const elapsed = performance.now() - clockStart.current
    const timer = setTimeout(() => { void dispatch({ type: 'timer' }) }, Math.max(1, Math.ceil(delay - elapsed)))
    return () => clearTimeout(timer)
  }, [state.active, state.busy, state.screen, dispatch])

  useEffect(() => {
    function pauseWhenHidden() {
      const game = current.current
      if (document.hidden && game.screen === 'playing' && game.active && !game.active.paused && !game.busy) {
        void dispatch({ type: 'pause' })
      }
    }
    document.addEventListener('visibilitychange', pauseWhenHidden)
    // Cek lagi jika pemain pindah tab ketika progres masih disimpan.
    const check = document.hidden && state.screen === 'playing' && !state.busy
      ? setTimeout(pauseWhenHidden, 0)
      : null
    return () => {
      document.removeEventListener('visibilitychange', pauseWhenHidden)
      clearTimeout(check)
    }
  }, [state.screen, state.busy, dispatch])

  function show(screen) {
    if (!current.current.busy) update({ screen, message: '' })
  }

  return { state, begin, dispatch, show }
}
