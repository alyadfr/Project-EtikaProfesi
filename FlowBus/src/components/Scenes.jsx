import { useState } from 'react'
import { art } from '../assets/art.js'
import { characters, getAssessment, getCharacter, getScore, motionLength, scenario } from '../game/state.js'

// Setiap karakter punya dua potongan gambar untuk posisi diam dan berjalan.
const spriteBoxes = {
  carmen: [[43, 1, 90, 139], [141, 1, 91, 139]],
  jaemin: [[255, 1, 83, 139], [334, 1, 83, 139]],
  keonho: [[424, 1, 87, 139], [511, 1, 87, 139]],
  stella: [[608, 0, 87, 140], [696, 0, 88, 140]],
  chenle: [[794, 0, 88, 140], [881, 0, 92, 140]],
  student: [[40, 149, 87, 142], [124, 149, 86, 142]],
  visitor: [[810, 149, 80, 142], [899, 149, 81, 142]],
  commuter: [[608, 149, 87, 142], [695, 149, 85, 142]],
}
const NPCs = ['commuter', 'visitor', 'student']
const queueSteps = ['notJoined', 'joining', 'waiting', 'ready', 'boarding']

export function Sprite({ id, walking = false, facingLeft = false }) {
  return (
    <span className={'sprite' + (walking ? ' sprite--walking' : '') + (facingLeft ? ' sprite--left' : '')} aria-hidden="true">
      {spriteBoxes[id].map(([x, y, width, height], index) => (
        <span className={'sprite-cell sprite-cell--' + index} key={index} style={{ aspectRatio: width / height }}>
          <img alt="" src={art.sheet} draggable="false"
            style={{ width: (100000 / width) + '%', left: (-100 * x / width) + '%', top: (-100 * y / height) + '%' }}
          />
        </span>
      ))}
    </span>
  )
}

function Actor({ id, x, y, size = 24, walking, facingLeft, hidden, label, className = '' }) {
  return (
    <div className={'actor ' + className + (hidden ? ' actor--leaving' : '')}
      style={{ '--x': x + '%', '--y': y + '%', '--actor-size': size + '%' }} aria-hidden="true"
    >
      <div className="actor-shadow" />
      <Sprite id={id} walking={walking} facingLeft={facingLeft} />
      {label && <span className="actor-label">{label}</span>}
    </div>
  )
}

function TimedLayer({ phase, status, remaining, className, children }) {
  const [offset] = useState(() => Math.min(0, remaining - motionLength(phase, status)))
  return (
    <div className={className} style={{ '--motion-time': motionLength(phase, status) + 'ms', '--motion-offset': offset + 'ms' }}>
      {children}
    </div>
  )
}

export function HomeScene() {
  return (
    <div className="scene home-scene">
      <img className="home-logo" src={art.logo} alt="FlowBus" fetchPriority="high" draggable="false" />
      <img className="home-subtitle" src={art.subtitle} alt="Simulasi Perjalanan Bus Listrik Medan" draggable="false" />
      <img className="home-bus" src={art.homeBus} alt="" fetchPriority="high" draggable="false" />
    </div>
  )
}

export function CharacterScene({ selected, onSelect }) {
  return (
    <div className="scene character-scene">
      <img className="character-title" src={art.title} alt="" draggable="false" />
      <div className="character-cards" aria-label="Pilih satu karakter">
        {characters.map(({ id, name }) => (
          <button className="character-card" type="button" key={id} aria-pressed={selected === id}
            onClick={() => onSelect(id)} aria-label={name}
          >
            <img className="card-art" src={art.cards[id]} alt="" draggable="false" />
            <Sprite id={id} />
          </button>
        ))}
      </div>
    </div>
  )
}

export function RouteStrip({ phase, corridor = false }) {
  const current = phase === 'destination' || phase === 'result' ? 2 :
    ['terminal', 'transfer', 'queueSecond', 'secondRide'].includes(phase) ? 1 : 0
  return (
    <ol className={'route-strip' + (corridor ? ' route-strip--cabin' : '')} aria-label="Progres rute">
      {['Halte Awal', scenario.transfer, scenario.destination].map((name, index) => (
        <li key={name} aria-current={index === current ? 'step' : undefined} className={index < current ? 'route-stop--passed' : ''}>
          <span className="route-dot" aria-hidden="true">{index < current ? '✓' : ''}</span>
          <span>{name}</span>
        </li>
      ))}
    </ol>
  )
}

function Bus({ phase, progress, onDoor, showDoor }) {
  const exit = phase === 'terminal' || phase === 'destination'
  const { status, leftMs } = progress
  const waiting = status === 'waitingBus'
  const opens = !waiting && status !== 'arrivingBus' && status !== 'outside'
  const second = phase === 'queueSecond' || phase === 'destination'
  const door = second ? scenario.secondDoor : scenario.firstDoor

  return (
    <div className={'bus-placement' + (exit ? ' bus-placement--left' : '') + (waiting ? ' bus-placement--waiting' : '')}>
      <TimedLayer key={status === 'arrivingBus' ? 'arrive' : 'parked'} phase={phase} status={status} remaining={leftMs}
        className={'bus-body' + (status === 'arrivingBus' ? ' bus-body--arrive' : '')}
      >
        <span className="bus-shadow" />
        <img src={art.streetBus} alt="" draggable="false" />
        <span className={'bus-door' + (opens ? ' bus-door--open' : '')} aria-hidden="true" />
        {showDoor && !waiting && status !== 'arrivingBus' && (
          <button className="door-target" type="button" onClick={onDoor}>
            {second ? 'Pintu ' + door : 'Pintu Depan'}
          </button>
        )}
      </TimedLayer>
    </div>
  )
}

function StreetActors({ session, walking, direction }) {
  const { characterId, phase, progress } = session
  const { status } = progress
  if (phase === 'startStop') {
    const boarding = status === 'boarding'
    return <Actor id={characterId} x={boarding ? 73 : 20 + progress.position * 12.35} y={boarding ? 69 : 81}
      walking={walking || boarding} facingLeft={direction < 0 && !boarding} hidden={boarding} label="Kamu"
    />
  }

  if (phase === 'queueSecond') {
    const departed = scenario.queueCount - progress.ahead
    const inLine = queueSteps.indexOf(status) >= 1
    const boarding = status === 'boarding'
    return (
      <>
        {NPCs.map((id, index) => {
          const done = index < departed
          return <Actor key={id} id={id} x={done ? 70 : 63 - (index - departed) * 8}
            y={done ? 69 : 77.5 + (index - departed) * 1.9} size={22}
            hidden={done} walking={['arrivingBus', 'waiting'].includes(status)} />
        })}
        <Actor id={characterId} x={boarding ? 70 : inLine ? 63 - progress.ahead * 8 : 30}
          y={boarding ? 69 : 84} walking={inLine && status !== 'ready'} hidden={boarding} label="Kamu" />
      </>
    )
  }

  const steppingOut = status === 'alighting'
  const outside = status === 'outside'
  return (
    <>
      <Actor id="commuter" x={42} y={82} size={21} walking={steppingOut} hidden={!steppingOut && !outside} />
      <Actor id={characterId} x={outside || steppingOut ? 34 : 24} y={outside || steppingOut ? 84 : 73}
        walking={steppingOut} hidden={!steppingOut && !outside} label="Kamu" />
    </>
  )
}

export function StreetScene({ session, walking, direction, onAction }) {
  const { phase, progress } = session
  const exit = phase === 'terminal' || phase === 'destination'
  const first = phase === 'startStop'
  const title = first ? 'Halte Awal' : phase === 'destination' ? 'Halte Tembung' : phase === 'terminal' ? 'Lapangan Merdeka' : 'Bus Kedua • K5'
  const leaves = progress.status === 'alighting'
  return (
    <div className={'scene street-scene' + (exit ? ' street-scene--exit' : '')}>
      <img className="street-shelter" src={art.shelter} alt="" draggable="false" />
      <span className="street-sign">{title}</span>
      {leaves && <span className="street-event">Turun bergantian</span>}
      <Bus phase={phase} progress={progress} showDoor={!exit && progress.status !== 'boarding'}
        onDoor={() => onAction({ type: 'board', door: first ? scenario.firstDoor : scenario.secondDoor })} />
      <StreetActors session={session} walking={walking} direction={direction} />
    </div>
  )
}

export function CabinScene({ session, onRing }) {
  const first = session.phase === 'firstRide'
  const { status, leftMs } = session.progress
  const travelling = ['departing', 'moving', 'braking'].includes(status)
  const progress = { departing: 5, moving: 10, approaching: 88, braking: 92 }[status]
  const stop = first ? scenario.transfer : scenario.destination
  const position = status === 'approaching' ? 'Mendekati ' + stop : status === 'braking' ? 'Berhenti di ' + stop : 'Menuju ' + stop
  return (
    <div className="scene cabin-scene">
      <div className={'window-view' + (travelling ? ' window-view--moving' : '')}
        style={{ backgroundImage: 'url("' + art.city + '")' }} aria-hidden="true" />
      <div className="cabin-map"><img src={art.map} alt="Peta koridor perjalanan bus" draggable="false" /></div>
      <div className="cabin-position info-panel"><small>Posisi bus saat ini</small><strong>{position}</strong></div>
      <div className="cabin-sign info-panel">
        <small>Bus {first ? 'pertama' : 'kedua'} • {first ? scenario.firstBus : scenario.secondBus}</small>
        <strong>{first ? 'Halte Awal' : scenario.transfer} <span aria-hidden="true">→</span> {stop}</strong>
      </div>
      <RouteStrip phase={session.phase} corridor />
      <TimedLayer key={status} phase={session.phase} status={status} remaining={leftMs} className={'cabin-track cabin-track--' + status}>
        <span className="track-fill" style={{ '--track-progress': progress + '%' }} />
      </TimedLayer>
      <Actor id={session.characterId} x={50} y={89} size={29} label="Kamu" className={travelling ? 'actor--riding' : ''} />
      <Actor id="commuter" x={65} y={87.5} size={25} className={travelling ? 'actor--riding' : ''} />
      <button type="button" className={'bell-button bell-button--' + status} aria-label="Bel bus" disabled={status === 'braking'} onClick={onRing}>
        <span className="bell-art" aria-hidden="true" />
      </button>
      {status === 'braking' && <span className="cabin-event">Bel berbunyi · Bus mengerem</span>}
    </div>
  )
}

export function TransferScene() {
  const information = [
    ['Koridor Bus Kedua', 'K5 (Abu-abu)'],
    ['Lokasi Transit', scenario.transfer],
    ['Halte Tujuan', scenario.destination],
  ]
  return (
    <div className="scene transfer-scene">
      <div className="transfer-map"><img src={art.map} alt="Peta rute dengan penanda Lapangan Merdeka" draggable="false" /></div>
      <dl className="transfer-details">
        {information.map(([name, value]) => <div className="info-panel" key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
      </dl>
    </div>
  )
}

export function ResultScene({ session }) {
  const { queue, route, bell, stars } = getAssessment(session)
  return (
    <div className="scene result-scene">
      <div className="result-banner">Perjalanan Selesai!</div>
      <Actor id={session.characterId} x={19} y={82} size={46} label={getCharacter(session.characterId).name} className="actor--celebrate" />
      <div className="result-board info-panel">
        <h2>Penilaian Perjalanan</h2>
        <span className="result-stars" role="img" aria-label={stars + ' dari 5 bintang'}>
          {Array.from({ length: 5 }, (_, index) => <span className={index < stars ? 'star--won' : ''} key={index}>{index < stars ? '★' : '☆'}</span>)}
        </span>
        <strong className="result-score">Skor Akhir: {getScore(session)}</strong>
        <dl className="result-marks">
          <div><dt>Ketertiban Antrean</dt><dd>{queue}%</dd></div>
          <div><dt>Tepat Rute</dt><dd>{route}%</dd></div>
          <div><dt>Penggunaan Bel</dt><dd>{bell}%</dd></div>
        </dl>
      </div>
    </div>
  )
}
