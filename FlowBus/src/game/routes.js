// Data koridor K1-K5. Warna sesuai permintaan tugas.
// path = titik-titik jalur di peta (viewBox 732 x 582). Titik HUB = Lapangan Merdeka.
export const HUB = { x: 366, y: 300 }

export const lines = {
  K1: {
    id: 'K1', name: 'Amplas - Pinang Baris', color: '#e0383e', colorName: 'Merah',
    ends: ['Amplas', 'Pinang Baris'],
    // dari ujung Pinang Baris -> hub -> ujung Amplas
    path: [[100, 70], [100, 120], [170, 190], [270, 220], [366, 300], [440, 370], [500, 440], [500, 500], [590, 525]],
    hubIndex: 4,
    endpoints: { 'Pinang Baris': 0, Amplas: 8 },
  },
  K2: {
    id: 'K2', name: 'JCTY Plaza Medan Fair', color: '#2f7be5', colorName: 'Biru',
    ends: ['JCTY Plaza Medan Fair'],
    path: [[366, 300], [290, 330], [200, 345], [120, 345], [60, 400]],
    hubIndex: 0,
    endpoints: { 'JCTY Plaza Medan Fair': 4 },
  },
  K3: {
    id: 'K3', name: 'Belawan', color: '#f2b705', colorName: 'Kuning',
    ends: ['Belawan'],
    path: [[366, 300], [366, 215], [300, 150], [300, 70], [350, 40]],
    hubIndex: 0,
    endpoints: { Belawan: 4 },
  },
  K4: {
    id: 'K4', name: 'Tuntungan', color: '#2fa84f', colorName: 'Hijau',
    ends: ['Tuntungan'],
    path: [[366, 300], [330, 380], [300, 450], [250, 500], [230, 545]],
    hubIndex: 0,
    endpoints: { Tuntungan: 4 },
  },
  K5: {
    id: 'K5', name: 'Tembung', color: '#8a8f98', colorName: 'Abu-abu',
    ends: ['Tembung'],
    path: [[366, 300], [470, 300], [540, 240], [620, 240], [680, 290]],
    hubIndex: 0,
    endpoints: { Tembung: 4 },
  },
}

export const lineIds = Object.keys(lines)
export const TRANSFER = 'Lapangan Merdeka'

const pick = (list, random) => list[Math.floor(random() * list.length)]

// Acak: K bus pertama, K bus kedua (beda), tujuan, nomor pintu.
export function createTrip(random = Math.random) {
  const firstBus = pick(lineIds, random)
  const secondBus = pick(lineIds.filter((id) => id !== firstBus), random)
  return {
    firstBus, secondBus,
    firstFrom: pick(lines[firstBus].ends, random),   // ujung tempat naik bus pertama
    destination: pick(lines[secondBus].ends, random), // halte tujuan bus kedua
    firstDoor: 1 + Math.floor(random() * 3),
    secondDoor: 1 + Math.floor(random() * 3),
  }
}

export function validTrip(trip) {
  return Boolean(trip && lines[trip.firstBus] && lines[trip.secondBus] && trip.firstBus !== trip.secondBus &&
    lines[trip.firstBus].ends.includes(trip.firstFrom) && lines[trip.secondBus].ends.includes(trip.destination) &&
    [1, 2, 3].includes(trip.firstDoor) && [1, 2, 3].includes(trip.secondDoor))
}

export const defaultTrip = { firstBus: 'K1', secondBus: 'K5', firstFrom: 'Pinang Baris', destination: 'Tembung', firstDoor: 1, secondDoor: 3 }

// Jalur yang dilalui bus: ride 1 = ujung -> hub, ride 2 = hub -> ujung.
export function ridePath(trip, second) {
  const line = lines[second ? trip.secondBus : trip.firstBus]
  const end = line.endpoints[second ? trip.destination : trip.firstFrom]
  const from = Math.min(end, line.hubIndex)
  const to = Math.max(end, line.hubIndex)
  const stretch = line.path.slice(from, to + 1)
  // Urutan dari ujung ke hub (ride 1) atau hub ke ujung (ride 2).
  const endFirst = end <= line.hubIndex
  return second === endFirst ? stretch.slice().reverse() : stretch
}
