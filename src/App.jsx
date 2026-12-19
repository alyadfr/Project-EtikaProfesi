import { useEffect, useRef, useState } from 'react'
import { art, preload } from './assets/art.js'
import { characters, getCharacter, getMistakes, getScore, isLost, isRide, scenes } from './game/state.js'
import { CabinScene, CharacterScene, HomeScene, ResultScene, RouteStrip, StreetScene, TransferScene } from './components/Scenes.jsx'
import { useGame } from './game/useGame.js'
import Dialog from './components/Dialog.jsx'
import { getInstruction, getStageAction, popups } from './game/instructions.js'
import { isMuted, pauseMusic, playMusic, playResult, resumeMusic, setMuted } from './game/sound.js'
import './App.css'

function GameScene({ session, walking, direction, dispatch }) {
  if (isRide(session.phase)) return <CabinScene session={session} onRing={() => dispatch({ type: 'bell' })} />
  if (session.phase === 'transfer') return <TransferScene session={session} />
  if (session.phase === 'result') return <ResultScene session={session} />
  return <StreetScene session={session} walking={walking} direction={direction} onAction={dispatch} />
}

function StageButton({ button, dispatch, busy }) {
  if (!button) return null
  const { label, action, disabled, highlight } = button
  return (
    <button type="button" className={'game-button' + (highlight ? ' game-button--alert' : '')}
      disabled={Boolean(disabled || busy)} onClick={() => dispatch(action)}
    >{label}</button>
  )
}

function App() {
  const { state, begin, dispatch, show } = useGame()
  const { screen, active, last, busy, ready, invalid, version } = state
  const [selected, setSelected] = useState(characters[0].id)
  const [dialog, setDialog] = useState('')
  const [preparing, setPreparing] = useState('')
  const [assetMessage, setAssetMessage] = useState('')
  const [movement, setMovement] = useState({ walking: false, direction: 1 })
  const canWalk = (name) => name === 'startStop' || name === 'queueSecond'
  const walkEnd = useRef(null)
  const heading = useRef(null)
  const visualLock = useRef(false)
  const session = screen === 'playing' ? active : screen === 'result' ? last : null
  const phase = session?.phase
  const title = session ? (phase === 'result' && isLost(session) ? 'Kalah' : scenes[phase].title) : screen === 'characters' ? 'Pilih Karakter' : 'FlowBus'
  const cabin = isRide(phase)
  // Latar belakang mengikuti halte: halte awal (naik) dan halte tujuan (turun). Lainnya memakai latar kota.
  const stopName = phase === 'startStop' ? session.trip.firstFrom : phase === 'destination' ? session.trip.destination : null
  const stop = stopName ? art.stops[stopName] : null
  const mistakes = screen === 'playing' && session ? getMistakes(session) : []
  const busyAction = busy || Boolean(preparing)
  const [muted, setMutedState] = useState(isMuted)
  const paused = Boolean(active?.paused)
  const lost = Boolean(session) && phase === 'result' && isLost(session)

  // Suara: home + pilih karakter = 'home', main = 'play', hasil = menang / kalah.
  useEffect(() => {
    if (!ready) return
    if (screen === 'home' || screen === 'characters') playMusic('home')
    else if (screen === 'playing') playMusic('play')
    else if (screen === 'result') playResult(lost ? 'lose' : 'win')
  }, [screen, ready, lost])
  useEffect(() => {
    if (screen !== 'playing') return
    if (paused) pauseMusic()
    else resumeMusic()
  }, [paused, screen])

  const soundButton = (
    <button type="button" className={'sound-toggle' + (session ? ' sound-toggle--inline' : '')}
      aria-label={muted ? 'Nyalakan suara' : 'Matikan suara'} aria-pressed={muted} onClick={toggleSound}>{muted ? '🔇' : '🔊'}</button>
  )

  function toggleSound() {
    setMuted(!muted)
    setMutedState(!muted)
  }

  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [screen, phase])
  useEffect(() => {
    preload(screen === 'characters' ? 'route' : 'characters').catch(() => {})
  }, [screen])
  useEffect(() => () => clearTimeout(walkEnd.current), [])

  async function withArt(group, operation) {
    if (visualLock.current) return
    visualLock.current = true
    setAssetMessage('')
    setPreparing(group === 'route' ? 'Menyiapkan perjalanan…' : 'Memuat kartu karakter…')
    try {
      await preload(group)
      await operation()
    } catch {
      setAssetMessage('Aset belum selesai dimuat. Periksa koneksi lokal lalu coba lagi.')
    } finally {
      visualLock.current = false
      setPreparing('')
    }
  }

  function chooseCharacter() {
    void withArt('characters', () => {
      setSelected(characters[0].id)
      show('characters')
    })
  }

  function confirmCharacter() {
    if (version.id !== null) setDialog('replace')
    else void withArt('route', () => begin(selected))
  }

  function walk(dx, dy) {
    if (busyAction || active?.paused || active?.progress?.status === 'boarding') return
    const direction = dx || movement.direction
    setMovement({ direction, walking: true })
    clearTimeout(walkEnd.current)
    walkEnd.current = setTimeout(() => setMovement({ direction, walking: false }), 370)
    void dispatch({ type: 'move', dx, dy })
  }

  function cycle(direction) {
    const index = characters.findIndex(({ id }) => id === selected)
    setSelected(characters[(index + direction + characters.length) % characters.length].id)
  }

  function handleKey(event) {
    if (dialog || active?.paused || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'Escape' && screen === 'playing') void dispatch({ type: 'pause' })
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
    if (!move) return
    if (screen === 'characters' ? !move[0] : !canWalk(phase)) return
    event.preventDefault()
    if (screen === 'characters') cycle(move[0])
    else walk(...move)
  }

  return (
    <main className="app" onKeyDown={handleKey}>
      <section className={'game-shell game-shell--' + screen + (active?.paused ? ' game-shell--paused' : '')} aria-labelledby="stage-title"
        style={{ '--city': 'url("' + (stop?.src ?? art.city) + '")', '--city-pos': stop?.pos ?? 'center', '--cabin': 'url("' + art.cabin + '")' }}
      >
        <div className={'visual' + (cabin ? ' visual--cabin' : '')}>
          <div className="backdrop backdrop--city" />
          {mistakes.length > 0 && <p className="popup" role="alert" key={mistakes.length}>{popups[mistakes.at(-1)]}</p>}
          {session && <div className="backdrop backdrop--cabin" />}
          {session ? (
            <>
              <header className="game-hud">
                <h1 id="stage-title" tabIndex={-1} ref={heading}>{scenes[phase].number}. {title}</h1>
                <div className="hud-actions">
                  {soundButton}
                  <span className="score"><span aria-hidden="true">★</span> Skor: {getScore(session)}</span>
                  {screen === 'playing' && <button type="button" className="pause-button" aria-label="Jeda" onClick={() => dispatch({ type: 'pause' })}><span aria-hidden="true" /></button>}
                </div>
              </header>
              <GameScene session={session} walking={movement.walking} direction={movement.direction} dispatch={dispatch} />
              {!cabin && !['result', 'transfer'].includes(phase) && <RouteStrip phase={phase} trip={session.trip} />}
            </>
          ) : (
            <>
              <h1 className="sr-only" id="stage-title" tabIndex={-1} ref={heading}>{title}</h1>
              {screen === 'characters' ? <CharacterScene selected={selected} onSelect={setSelected} /> : <HomeScene />}
            </>
          )}
        </div>

        {screen === 'home' && (
          <div className="control-dock control-dock--home">
            <button className="image-button" type="button" disabled={!ready || busyAction} onClick={chooseCharacter}>
              <img src={art.start} alt="Mulai Game" draggable="false" />
            </button>
            <div className="action-row">
              <button type="button" className="game-button game-button--muted" onClick={() => setDialog('help')}>Petunjuk</button>
              {active && <button className="game-button" disabled={busyAction}
                onClick={() => withArt('route', () => dispatch({ type: 'resume' }, { open: true }))}>Lanjutkan</button>}
              {last && <button className="game-button game-button--muted" disabled={busyAction}
                onClick={() => withArt('route', () => show('result'))}>Hasil Terakhir</button>}
            </div>
          </div>
        )}
        {screen === 'characters' && (
          <div className="control-dock control-dock--characters">
            <button className="game-button game-button--muted" type="button" onClick={() => show('home')}>Kembali</button>
            <div className="action-row">
              <button className="game-button arrow-button" type="button" aria-label="Karakter sebelumnya" onClick={() => cycle(-1)}>‹</button>
              <button className="game-button game-button--gold" type="button" disabled={busyAction} onClick={confirmCharacter}>Konfirmasi {getCharacter(selected).name}</button>
              <button className="game-button arrow-button" type="button" aria-label="Karakter berikutnya" onClick={() => cycle(1)}>›</button>
            </div>
          </div>
        )}
        {screen === 'playing' && session && (
          <div className="control-dock control-dock--game">
            <h2 className="mobile-stage-title">{title}</h2>
            <div className="guide" aria-live="polite">
              <span className="guide-icon" aria-hidden="true">{session.progress?.status === 'approaching' ? '!' : '•'}</span>
              <p>{state.message || getInstruction(session)}</p>
            </div>
            <div className="action-row">
              {canWalk(phase) && <>
                <button className="game-button arrow-button" type="button" aria-label="Berjalan ke kiri" disabled={session.progress.status === 'boarding'} onClick={() => walk(-1, 0)}>←</button>
                <button className="game-button arrow-button" type="button" aria-label="Berjalan ke atas" disabled={session.progress.status === 'boarding'} onClick={() => walk(0, -1)}>↑</button>
                <button className="game-button arrow-button" type="button" aria-label="Berjalan ke bawah" disabled={session.progress.status === 'boarding'} onClick={() => walk(0, 1)}>↓</button>
                <button className="game-button arrow-button" type="button" aria-label="Berjalan ke kanan" disabled={session.progress.status === 'boarding'} onClick={() => walk(1, 0)}>→</button>
              </>}
              <StageButton button={getStageAction(session)} dispatch={dispatch} busy={busyAction} />
            </div>
          </div>
        )}
        {screen === 'result' && (
          <div className="control-dock control-dock--result">
            <p className="result-caption">{isLost(session) ? 'Ayo coba lagi dengan lebih tertib.' : session.trip.firstBus + ' → Lapangan Merdeka → ' + session.trip.secondBus + ' → ' + session.trip.destination}</p>
            <div className="action-row">
              <button className="game-button" type="button" onClick={chooseCharacter}>Main Lagi</button>
              <button className="game-button game-button--muted" type="button" onClick={() => show('home')}>Beranda</button>
            </div>
          </div>
        )}
        {!session && soundButton}
        {(preparing || assetMessage || (screen === 'home' && (state.message || invalid))) && (
          <p className="load-notice" role="status">
            {preparing || assetMessage || state.message || 'Sesi lama tidak dapat dilanjutkan. Kamu bisa memulai perjalanan baru.'}
          </p>
        )}
      </section>

      {dialog === 'help' && (
        <Dialog title="Petunjuk Perjalanan" onClose={() => setDialog('')}>
          <ol className="help-steps">
            <li>Modal skormu 100. Menyerobot −25, salah tekan bel −20, setiap kali. Skor 0 berarti kalah.</li>
            <li>Pilih karakter. Bus pertama dan bus kedua (K1–K5) diacak tiap permainan. Gunakan tombol panah ke pintu bus yang tertulis ketika bus berhenti.</li>
            <li>Pantau kepala bus di peta. Tunggu sampai bus mendekati Lapangan Merdeka, tekan bel, lalu turun setelah pintu terbuka.</li>
            <li>Baca informasi transit (K, tujuan, dan nomor pintu). Tunggu bus kedua merapat, lalu pilih <strong>Antre</strong>.</li>
            <li>Jangan melewati penumpang yang antre. Biarkan mereka masuk lebih dulu. Naik lewat pintu yang ditentukan ketika tiba giliranmu.</li>
            <li>Tekan bel menjelang halte tujuan, turun dengan tertib, lalu lihat penilaian.</li>
          </ol>
          <div className="action-row"><button className="game-button" type="button" onClick={() => setDialog('')}>Tutup</button></div>
        </Dialog>
      )}
      {dialog === 'replace' && (
        <Dialog title="Mulai perjalanan baru?" onClose={() => setDialog('')}>
          <p>Perjalanan aktif akan diganti dengan perjalanan {getCharacter(selected).name}.</p>
          <div className="action-row">
            <button className="game-button game-button--muted" type="button" onClick={() => setDialog('')}>Batal</button>
            <button className="game-button game-button--gold" type="button"
              onClick={() => { setDialog(''); void withArt('route', () => begin(selected)) }}>Mulai Baru</button>
          </div>
        </Dialog>
      )}
      {!dialog && screen === 'playing' && active?.paused && (
        <Dialog title="Permainan Dijeda" onClose={() => dispatch({ type: 'resume' })}>
          <p>Perjalananmu dijeda di tahap {scenes[active.phase].title}.</p>
          <div className="action-row">
            <button className="game-button" type="button" disabled={busy} onClick={() => dispatch({ type: 'resume' })}>Lanjutkan</button>
            <button className="game-button game-button--muted" type="button" onClick={() => setDialog('help')}>Petunjuk</button>
            <button className="game-button game-button--muted" type="button"
              onClick={() => dispatch({ type: 'pause' }, { home: true })}>Ke Beranda</button>
          </div>
        </Dialog>
      )}
    </main>
  )
}

export default App
