import { useEffect, useMemo, useRef } from 'react'
import { HUB, TRANSFER, lineIds, lines, ridePath } from '../game/routes.js'
import { motionLength } from '../game/state.js'

// Posisi label nama halte ujung jalur: [x, y, anchor]
const labelAt = {
  'Pinang Baris': [138, 78, 'start'],
  Amplas: [590, 568, 'middle'],
  'JCTY Plaza Medan Fair': [20, 452, 'start'],
  Belawan: [388, 50, 'start'],
  Tuntungan: [268, 556, 'start'],
  Tembung: [690, 336, 'end'],
}

// Untuk Mengatur Pergerakan Bus, Tiap tahap perjalanan: posisi bus (0 = awal jalur, 1 = akhir jalur) dari -> ke.
// "approaching" tidak punya timer di game, jadi bus merayap pelan sampai pemain menekan bel.
const legs = {
  departing: { from: 0, to: 0.04 }, // bus mulai meninggalkan halte
  moving: { from: 0.04, to: 0.88 }, // bus bergerak menuju lokasi tujuan
  approaching: { from: 0.88, to: 0.96, creepMs: 16000 }, // bus mulai mendekati halte
  braking: { from: 0.9, to: 1 }, // bus melakukan pengereman sampai berhenti
}

// Fungsi ini mengubah kumpulan koordinat menjadi format jalur SVG
function pathData(points) {
  return points.map(([x, y], index) => (index ? 'L' : 'M') + x + ' ' + y).join(' ')
}

// Fungsi ini menghitung posisi bus berdasarkan tahapan perjalanan dan sisa waktu animasi.
function startFrac(status, leftMs) {
  const leg = legs[status]
  if (!leg) return 0
  const total = motionLength('', status) // 0 untuk tahap tanpa timer
  const done = total ? 1 - Math.min(1, Math.max(0, leftMs / total)) : 0
  return leg.from + (leg.to - leg.from) * done
}

// Bagian ini membuat bentuk visual bus menggunakan SVG.
function BusHead({ color, code }) {
  return (
    <>
      <ellipse cx="0" cy="30" rx="26" ry="6" fill="#1f2a6b" opacity=".25" /> // Membuat bayangan bus
      <rect x="-27" y="-27" width="54" height="54" rx="15" fill={color} stroke="#fff" strokeWidth="4" />
      <rect x="-19" y="-19" width="38" height="21" rx="5" fill="#ffffffd9" /> // Membuat bentuk badan bus
      <rect x="-17" y="-17" width="34" height="17" rx="4" fill="#243059" opacity=".78" />
      <line x1="0" y1="-19" x2="0" y2="2" stroke={color} strokeWidth="3" /> // Membuat detail bagian depan bus
      <rect x="-19" y="7" width="38" height="5" rx="2.5" fill="#fff" opacity=".9" />
      <circle cx="-12" cy="18" r="4" fill="#ffe27a" stroke="#fff" strokeWidth="1.5" /> // Membuat lampu bus
      <circle cx="12" cy="18" r="4" fill="#ffe27a" stroke="#fff" strokeWidth="1.5" />
      <g transform="translate(0 -42)">
        <rect x="-22" y="-14" width="44" height="26" rx="9" fill={color} stroke="#fff" strokeWidth="3" />
        <text x="0" y="5" textAnchor="middle" fontSize="19" fontWeight="900" fill="#fff" stroke="#00000066" strokeWidth=".8" paintOrder="stroke">{code}</text>
        // Text: menampilkan kode bus seperti K1, K2, dn seterusnya
      </g>
    </>
  )
}

/**
 * Peta jalur K1-K5.
 *  - mode "ride": kepala bus berjalan di sepanjang jalur K yang sedang dinaiki.
 *  - mode "transfer": bus diam di Lapangan Merdeka, jalur K kedua disorot.
 */

// Komponen utama di file Rpute Map
export default function RouteMap({ trip, mode = 'ride', second = false, status, leftMs = 0, paused = false }) {
  const activeId = mode === 'transfer' || second ? trip.secondBus : trip.firstBus // Menentukan jalur bus
  const active = lines[activeId]
  const points = useMemo(() => ridePath(trip, mode === 'transfer' ? true : second), [trip, mode, second])
  const pathRef = useRef(null)
  const busRef = useRef(null)
  const frac = useRef(null)
  const latest = useRef({ status, leftMs })

  function place(value) {
    const path = pathRef.current
    const bus = busRef.current
    if (!path || !bus) return
    frac.current = value
    const point = path.getPointAtLength(path.getTotalLength() * value)
    bus.setAttribute('transform', 'translate(' + point.x.toFixed(1) + ' ' + point.y.toFixed(1) + ')')
  }

  useEffect(() => { latest.current = { status, leftMs } })

  useEffect(() => {
    if (mode === 'transfer') { place(0); return } // untuk animasi bus, mengatur berdasarkan status perjalanan
    const leg = legs[status]
    if (!leg) return
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const start = frac.current ?? startFrac(status, latest.current.leftMs)
    if (paused || reduced) { place(reduced ? leg.to : start); return }
    const span = leg.to - leg.from
    const duration = leg.creepMs ? leg.creepMs * Math.max(0, leg.to - start) / span : Math.max(1, latest.current.leftMs)
    const t0 = performance.now() // untuk menghitung waktu animasi
    let raf = 0
    const tick = (now) => {
      const t = Math.min(1, (now - t0) / duration)
      const eased = status === 'braking' ? 1 - (1 - t) * (1 - t) : t
      place(start + (leg.to - start) * eased)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick) // untuk memperbarui posisi bus secara bertahap
    return () => cancelAnimationFrame(raf) // untuk menghentikan animasi ketika efek dibersihkan/diperbarui
  }, [status, paused, mode, points])

  const first = points[0]
  const toDestination = mode === 'transfer' || second
  const startName = toDestination ? TRANSFER : trip.firstFrom
  const endName = toDestination ? trip.destination : TRANSFER

  return (
    <svg className="route-map" viewBox="0 0 732 582" role="img" // membuat peta menggunakan SVG
      aria-label={'Peta jalur ' + active.id + ' ' + active.name + '. Bus bergerak menuju ' + endName}>
      <rect x="4" y="4" width="724" height="574" rx="40" fill="#fbefd2" stroke="#1f2a6b" strokeWidth="8" />
      <ellipse cx="610" cy="120" rx="95" ry="60" fill="#cfe6f5" opacity=".7" />
      <ellipse cx="150" cy="480" rx="90" ry="55" fill="#cfe6f5" opacity=".55" />

      {lineIds.map((id) => (
        <path key={id} d={pathData(lines[id].path)} fill="none" stroke={lines[id].color}
          strokeWidth={id === activeId ? 15 : 10} strokeLinecap="round" strokeLinejoin="round"
          opacity={id === activeId ? 1 : 0.3} />
      ))}

      <path d={pathData(points)} fill="none" stroke="#ffffff88" strokeWidth="4" strokeDasharray="2 14" strokeLinecap="round" />
      <path ref={pathRef} d={pathData(points)} fill="none" stroke="none" />

      {lineIds.map((id) => lines[id].path.map(([x, y], index) => {
        const isHub = x === HUB.x && y === HUB.y
        if (isHub) return null
        const end = index === 0 || index === lines[id].path.length - 1
        return <circle key={id + index} cx={x} cy={y} r={end ? 13 : 8} fill="#fff" stroke="#1f2a6b"
          strokeWidth={end ? 6 : 4} opacity={id === activeId ? 1 : 0.55} />
      }))}

      {lineIds.map((id) => lines[id].ends.map((name) => {
        const [x, y] = lines[id].path[lines[id].endpoints[name]]
        const shown = id === activeId
        return (
          <g key={id + name} opacity={shown ? 1 : 0.55}>
            <rect x={x - 21} y={y - 40} width="42" height="24" rx="8" fill={lines[id].color} stroke="#fff" strokeWidth="3" />
            <text x={x} y={y - 22} textAnchor="middle" fontSize="17" fontWeight="900" fill="#fff">{id}</text>
          </g>
        )
      }))}

      {active.ends.filter((name) => name === startName || name === endName).map((name) => {
        const [x, y, anchor] = labelAt[name]
        return <text key={name} x={x} y={y} textAnchor={anchor} fontSize="25" fontWeight="900" fill="#1f2a6b"
          stroke="#fbefd2" strokeWidth="7" paintOrder="stroke">{name}</text>
      })}

      <g transform={'translate(' + HUB.x + ' ' + HUB.y + ')'}>
        <circle r="19" fill="#fff" stroke="#1f2a6b" strokeWidth="7" />
        <path d="M0 -26 C-22 -26 -24 -58 0 -66 C24 -58 22 -26 0 -26Z" fill="#7a3fe0" stroke="#fff" strokeWidth="3" transform="translate(0 -4)" />
        <circle cy="-48" r="7" fill="#fff" />
      </g>
      <g transform="translate(396 152)">
        <rect width="270" height="56" rx="14" fill="#fff3c5" stroke="#e6a031" strokeWidth="4" />
        <text x="135" y="37" textAnchor="middle" fontSize="27" fontWeight="900" fill="#1f2a6b">{TRANSFER}</text>
      </g>

      <g ref={busRef} transform={'translate(' + first[0] + ' ' + first[1] + ')'}>
        <BusHead color={active.color} code={active.id} />
      </g>
    </svg>
  )
}


// kesimpulan: untuk menampilkan peta perjalanan bus, menunjukkan jalur yang sedang digunakan, 
// dan menggerakkan ikon bus sesuai tahapan perjalanan pemain.