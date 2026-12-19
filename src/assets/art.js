import city from './scene-layers/city-clean.jpg'
import cabin from './scene-layers/cabin.jpg'
import bus1 from './scene-layers/bus-K1.png'
import bus2 from './scene-layers/bus-K2.png'
import bus3 from './scene-layers/bus-K3.png'
import bus4 from './scene-layers/bus-K4.png'
import bus5 from './scene-layers/bus-K5.png'
import shelter from './scene-layers/shelter.png'
import map from './scene-layers/transfer-map.png'
import stopBelawan from './scene-layers/stop-belawan.jpg'
import stopAmplas from './scene-layers/stop-amplas.jpg'
import stopTuntungan from './scene-layers/stop-tuntungan.jpg'
import stopTembung from './scene-layers/stop-tembung.jpg'
import stopJcty from './scene-layers/stop-jcty.jpg'
import bonaDiam from './characters/bona-diam.svg'
import bonaJalan from './characters/bona-jalan.svg'
import aisyahDiam from './characters/aisyah-diam.svg'
import aisyahJalan from './characters/aisyah-jalan.svg'
import meilingDiam from './characters/meiling-diam.svg'
import meilingJalan from './characters/meiling-jalan.svg'
import dikaDiam from './characters/dika-diam.svg'
import dikaJalan from './characters/dika-jalan.svg'
import kavitaDiam from './characters/kavita-diam.svg'
import kavitaJalan from './characters/kavita-jalan.svg'
import logo from './logo flowbus.png'
import subtitle from './tulisan simulasi bus.png'
import title from './button pilih karakter.png'
import start from './button mulai.png'
import homeBus from './bus.png'

const sheet = import.meta.env.BASE_URL + 'sprites-flowbus.png'
const buses = { K1: bus1, K2: bus2, K3: bus3, K4: bus4, K5: bus5 }
// Dua pose per karakter: [diam, jalan]. Dipakai oleh Sprite dan kartu pilih karakter.
const heroes = {
  bona: [bonaDiam, bonaJalan],
  aisyah: [aisyahDiam, aisyahJalan],
  meiling: [meilingDiam, meilingJalan],
  dika: [dikaDiam, dikaJalan],
  kavita: [kavitaDiam, kavitaJalan],
}
// Latar belakang tiap halte. pos = bagian gambar yang dipertahankan saat dipotong ke 16:9.
const stops = {
  Belawan: { src: stopBelawan, pos: 'center' },
  Amplas: { src: stopAmplas, pos: 'center' },
  Tuntungan: { src: stopTuntungan, pos: 'center 22%' },
  Tembung: { src: stopTembung, pos: 'center 42%' },
  'JCTY Plaza Medan Fair': { src: stopJcty, pos: 'center' },
}
export const art = { city, cabin, buses, shelter, map, heroes, stops, logo, subtitle, title, start, homeBus, sheet }

const bundles = {
  characters: [title, ...Object.values(heroes).flat(), sheet],
  route: [city, cabin, ...Object.values(buses), ...Object.values(stops).map((stop) => stop.src), ...Object.values(heroes).flat(), shelter, map, sheet],
}
const pending = new Map()

// Muat gambar sebelum pemain membuka layar berikutnya.
function decode(src) {
  if (!pending.has(src)) {
    const image = new Image()
    image.src = src
    const promise = image.decode().catch((error) => {
      pending.delete(src)
      throw error
    })
    pending.set(src, promise)
  }
  return pending.get(src)
}

export function preload(group) {
  return Promise.all(bundles[group].map(decode))
}
