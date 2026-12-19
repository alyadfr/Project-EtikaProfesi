import { useState } from 'react'
import { art } from '../assets/art.js'
import RouteMap from './RouteMap.jsx'
import { lines } from '../game/routes.js'
import { characters, getAssessment, getCharacter, getMistakes, getScore, isLost, isQueueMistake, motionLength, queueX, queueY, scenario } from '../game/state.js'

// Fungsi utama: mengatur tampilan/apa yang dilihat pemain selama memainkan game

// Setiap karakter punya dua potongan gambar untuk posisi diam dan berjalan.
const spriteBoxes = {
  student: [[40, 149, 87, 142], [124, 149, 86, 142]],
  visitor: [[810, 149, 80, 142], [899, 149, 81, 142]],
  commuter: [[608, 149, 87, 142], [695, 149, 85, 142]],
}
const NPCs = ['commuter', 'visitor', 'student']
const queueSteps = ['notJoined', 'joining', 'waiting', 'ready', 'boarding']

// fungsi Sprite untuk menampilkan karakter dalam game
export function Sprite({ id, walking = false, facingLeft = false }) {
  const hero = art.heroes[id]
  return (
    <span className={'sprite' + (walking ? ' sprite--walking' : '') + (facingLeft ? ' sprite--left' : '')} aria-hidden="true">
      {hero ? hero.map((src, index) => (
        // Karakter utama: gambar SVG terpisah untuk pose diam [0] dan jalan [1].
        <span className={'sprite-cell sprite-cell--' + index} key={index} style={{ aspectRatio: 90 / 140 }}>
          <img alt="" src={src} draggable="false" style={{ width: '100%', left: 0, top: 0 }} />
        </span>
      )) : spriteBoxes[id].map(([x, y, width, height], index) => (
        <span className={'sprite-cell sprite-cell--' + index} key={index} style={{ aspectRatio: width / height }}>
          <img alt="" src={art.sheet} draggable="false"
            style={{ width: (100000 / width) + '%', left: (-100 * x / width) + '%', top: (-100 * y / height) + '%' }}
          />
        </span>
      ))}
    </span>
  )
}

// id: Menentukan karakter yang ditampilkan.
// walking: Menentukan apakah karakter sedang berjalan.
// facingLeft: Menentukan apakah karakter menghadap ke kiri.


// fungsi actor: untuk menempatkan karakter atau objek manusia di dalam adegan permainan.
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

// Fungsi ini untuk mengatur animasi berdasarkan waktu atau durasi tertentu.
function TimedLayer({ phase, status, remaining, className, children }) {
  const [offset] = useState(() => Math.min(0, remaining - motionLength(phase, status)))
  return (
    <div className={className} style={{ '--motion-time': motionLength(phase, status) + 'ms', '--motion-offset': offset + 'ms' }}>
      {children}
    </div>
  )
}

// Komponen HomeScene: mengatur tampilan halaman utama game.
export function HomeScene() {
  return (
    <div className="scene home-scene">
      <img className="home-logo" src={art.logo} alt="FlowBus" fetchPriority="high" draggable="false" />
      <img className="home-subtitle" src={art.subtitle} alt="Simulasi Perjalanan Bus Listrik Medan" draggable="false" />
      <img className="home-bus" src={art.homeBus} alt="" fetchPriority="high" draggable="false" />
    </div>
  )
}

// Komponen ini mengatur halaman pemilihan karakter.
export function CharacterScene({ selected, onSelect }) {
  return (
    <div className="scene character-scene">
      <img className="character-title" src={art.title} alt="" draggable="false" />
      <div className="character-cards" aria-label="Pilih satu karakter">
        {characters.map(({ id, name, origin, color }) => (
          <button className="character-card" type="button" key={id} aria-pressed={selected === id}
            onClick={() => onSelect(id)} aria-label={name + ', ' + origin} style={{ '--card-color': color }}
          >
            <span className="card-art" aria-hidden="true">
              <span className="card-name">{name}</span>
              <span className="card-origin">{origin}</span>
            </span>
            <Sprite id={id} />
          </button>
        ))}
      </div>
    </div>
  )
}

// Komponen ini menampilkan indikator atau progres perjalanan pemain
export function RouteStrip({ phase, trip, corridor = false }) {
  const current = phase === 'destination' || phase === 'result' ? 2 :
    ['terminal', 'transfer', 'queueSecond', 'secondRide'].includes(phase) ? 1 : 0
  return (
    <ol className={'route-strip' + (corridor ? ' route-strip--cabin' : '')} aria-label="Progres rute">
      {[trip.firstFrom, scenario.transfer, trip.destination].map((name, index) => (
        <li key={name} aria-current={index === current ? 'step' : undefined} className={index < current ? 'route-stop--passed' : ''}>
          <span className="route-dot" aria-hidden="true">{index < current ? '✓' : ''}</span>
          <span>{name}</span>
        </li>
      ))}
    </ol>
  )
}

// Komponen ini mengatur tampilan bus ketika berada di halte.
function Bus({ phase, progress, trip, onDoor, showDoor }) {
  const exit = phase === 'terminal' || phase === 'destination'
  const { status, leftMs } = progress
  const waiting = status === 'waitingBus'
  const opens = !waiting && status !== 'arrivingBus' && status !== 'outside'
  const second = phase === 'queueSecond' || phase === 'destination'
  const door = second ? trip.secondDoor : trip.firstDoor
  const code = phase === 'startStop' || phase === 'terminal' ? trip.firstBus : trip.secondBus

  return (
    <div className={'bus-placement' + (exit ? ' bus-placement--left' : '') + (waiting ? ' bus-placement--waiting' : '')}>
      <TimedLayer key={status === 'arrivingBus' ? 'arrive' : 'parked'} phase={phase} status={status} remaining={leftMs}
        className={'bus-body' + (status === 'arrivingBus' ? ' bus-body--arrive' : '')}
      >
        <span className="bus-shadow" />
        <img src={art.buses[code]} alt="" draggable="false" />
        <span className="bus-badge" style={{ background: lines[code].color }}>{code}</span>
        <span className={'bus-door' + (opens ? ' bus-door--open' : '')} aria-hidden="true" />
        {showDoor && !waiting && status !== 'arrivingBus' && (
          <button className="door-target" type="button" onClick={onDoor}>
            Pintu {door}
          </button>
        )}
      </TimedLayer>
    </div>
  )
}

// Komponen ini mengatur posisi dan pergerakan karakter di area luar bus.
function StreetActors({ session, walking, direction }) {
  const { characterId, phase, progress } = session
  const { status } = progress
  if (phase === 'startStop') {
    const boarding = status === 'boarding'
    return <Actor id={characterId} x={boarding ? 73 : progress.x} y={boarding ? 69 : progress.y}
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
        <Actor id={characterId} x={boarding ? 70 : inLine ? queueX(progress.ahead) : progress.x}
          y={boarding ? 69 : inLine ? queueY : progress.y} walking={walking || (inLine && status !== 'ready')} facingLeft={direction < 0 && !inLine} hidden={boarding} label="Kamu" />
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

// Komponen ini mengatur tampilan suasana halte atau area luar bus.
export function StreetScene({ session, walking, direction, onAction }) {
  const { phase, progress, trip } = session
  const exit = phase === 'terminal' || phase === 'destination'
  const first = phase === 'startStop'
  const title = first ? 'Halte ' + trip.firstFrom : phase === 'destination' ? 'Halte ' + trip.destination : phase === 'terminal' ? 'Lapangan Merdeka' : 'Bus Kedua • ' + trip.secondBus
  const leaves = progress.status === 'alighting'
  return (
    <div className={'scene street-scene' + (exit ? ' street-scene--exit' : '')}>
      <img className="street-shelter" src={art.shelter} alt="" draggable="false" />
      <span className="street-sign">{title}</span>
      {leaves && <span className="street-event">Turun bergantian</span>}
      <Bus phase={phase} progress={progress} trip={trip} showDoor={!exit && progress.status !== 'boarding'}
        onDoor={() => onAction({ type: 'board', door: first ? trip.firstDoor : trip.secondDoor })} />
      <StreetActors session={session} walking={walking} direction={direction} />
    </div>
  )
}

// Komponen ini mengatur tampilan ketika pemain berada di dalam bus.
export function CabinScene({ session, onRing }) {
  const first = session.phase === 'firstRide'
  const { trip } = session
  const { status, leftMs } = session.progress
  const travelling = ['departing', 'moving', 'braking'].includes(status)
  const progress = { departing: 5, moving: 10, approaching: 88, braking: 92 }[status]
  const stop = first ? scenario.transfer : trip.destination
  const position = status === 'approaching' ? 'Mendekati ' + stop : status === 'braking' ? 'Berhenti di ' + stop : 'Menuju ' + stop
  return (
    <div className="scene cabin-scene">
      <div className={'window-view' + (travelling ? ' window-view--moving' : '')}
        style={{ backgroundImage: 'url("' + art.city + '")' }} aria-hidden="true" />
      <div className="cabin-map">
        <RouteMap trip={trip} second={!first} status={status} leftMs={leftMs} paused={session.paused} />
      </div>
      <div className="cabin-position info-panel"><small>Posisi bus saat ini</small><strong>{position}</strong></div>
      <div className="cabin-sign info-panel">
        <small>Bus {first ? 'pertama' : 'kedua'} • {first ? trip.firstBus : trip.secondBus}</small>
        <strong>{first ? trip.firstFrom : scenario.transfer} <span aria-hidden="true">→</span> {stop}</strong>
      </div>
      <RouteStrip phase={session.phase} trip={trip} corridor />
      <TimedLayer key={status} phase={session.phase} status={status} remaining={leftMs} className={'cabin-track cabin-track--' + status}>
        <span className="track-fill" style={{ '--track-progress': progress + '%' }} />
      </TimedLayer>
      <Actor id={session.characterId} x={50} y={89} size={29} label="Kamu" className={travelling ? 'actor--riding' : ''} />
      <Actor id="commuter" x={65} y={87.5} size={25} className={travelling ? 'actor--riding' : ''} />
      <button type="button" className={'bell-button bell-button--' + status} aria-label="Bel bus" onClick={onRing}>
        <span className="bell-art" aria-hidden="true" />
      </button>
      {status === 'braking' && <span className="cabin-event">Bel berbunyi · Bus mengerem</span>}
    </div>
  )
}

// Komponen ini untuk menampilkan informasi detail transit halte berikutnya.
export function TransferScene({ session }) {
  const { trip } = session
  const next = lines[trip.secondBus]
  const information = [
    ['Koridor Bus Kedua', trip.secondBus + ' (' + next.colorName + ')'],
    ['Lokasi Transit', scenario.transfer],
    ['Halte Tujuan', trip.destination],
    ['Naik Lewat', 'Pintu ' + trip.secondDoor],
  ]
  return (
    <div className="scene transfer-scene">
      <div className="transfer-map"><RouteMap trip={trip} mode="transfer" /></div>
      <dl className="transfer-details">
        {information.map(([name, value]) => <div className="info-panel" key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
      </dl>
    </div>
  )
}

// Komponen ini untuk pemberitahuan apabila user mememcet bel sebelum waktu yang ditentukan.
const lostReasons = {
  antre: 'Kamu terlalu sering mencoba menyerobot antrean saat naik bus. Ingat, mengantre dengan tertib membuat perjalanan jadi aman dan nyaman untuk semua penumpang.',
  bel: 'Kamu terlalu sering menekan tombol bel sebelum bus mendekati halte tujuan. Tekan bel satu kali saja saat nama halte tujuanmu sudah muncul di layar informasi bus.',
}
const winTexts = {
  3: ['Luar Biasa! Penumpang Teladan!', 'Kamu berhasil mengantre dengan sangat tertib dan menekan bel tepat waktu di halte tujuan. Terus pertahankan budaya tertib ini saat naik bus listrik di dunia nyata, ya!'],
  2: ['Hebat! Kamu Sampai di Tujuan!', 'Kamu sudah cukup paham alur naik bus listrik, meskipun sempat melakukan sedikit kesalahan saat mengantre atau menekan bel. Yuk, coba lagi untuk meraih 3 bintang sempurna!'],
  1: ['Sampai Juga di Tujuan!', 'Kamu tiba, tapi masih sering kurang tertib saat mengantre atau menekan bel. Yuk, coba lagi dengan lebih sabar!'],
}

export function ResultScene({ session }) {
  const { queue, route, bell, stars } = getAssessment(session)
  if (isLost(session)) {
    return (
      <div className="scene result-scene">
        <div className="result-banner result-banner--lost">Yah, Kamu Kalah!</div>
        <Actor id={session.characterId} x={19} y={82} size={46} label={getCharacter(session.characterId).name} />
        <div className="result-board info-panel">
          <strong className="result-score">Skor Akhir: {getScore(session)}</strong>
          <p className="result-message">{lostReasons[isQueueMistake(getMistakes(session).at(-1)) ? 'antre' : 'bel']}</p>
        </div>
      </div>
    )
  }
  return (
    <div className="scene result-scene">
      <div className="result-banner">{winTexts[stars][0]}</div>
      <Actor id={session.characterId} x={19} y={82} size={46} label={getCharacter(session.characterId).name} className="actor--celebrate" />
      <div className="result-board info-panel">
        <span className="result-stars" role="img" aria-label={stars + ' dari 3 bintang'}>
          {Array.from({ length: 3 }, (_, index) => <span className={index < stars ? 'star--won' : ''} key={index}>{index < stars ? '★' : '☆'}</span>)}
        </span>
        <strong className="result-score">Skor Akhir: {getScore(session)}</strong>
        <p className="result-message">{winTexts[stars][1]}</p>
        <dl className="result-marks">
          <div><dt>Ketertiban Antrean</dt><dd>{queue}%</dd></div>
          <div><dt>Tepat Rute</dt><dd>{route}%</dd></div>
          <div><dt>Penggunaan Bel</dt><dd>{bell}%</dd></div>
        </dl>
      </div>
    </div>
  )
}
