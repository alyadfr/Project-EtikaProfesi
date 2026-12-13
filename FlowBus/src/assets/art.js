import city from './scene-layers/city-clean.jpg'
import cabin from './scene-layers/cabin.jpg'
import streetBus from './scene-layers/street-bus.png'
import shelter from './scene-layers/shelter.png'
import map from './scene-layers/transfer-map.png'
import carmen from './scene-layers/card-carmen.png'
import jaemin from './scene-layers/card-jaemin.png'
import keonho from './scene-layers/card-keonho.png'
import stella from './scene-layers/card-stella.png'
import chenle from './scene-layers/card-chenle.png'
import logo from './logo flowbus.png'
import subtitle from './tulisan simulasi bus.png'
import title from './button pilih karakter.png'
import start from './button mulai.png'
import homeBus from './bus.png'

const sheet = import.meta.env.BASE_URL + 'sprites-flowbus.png'
const cards = { carmen, jaemin, keonho, stella, chenle }
export const art = { city, cabin, streetBus, shelter, map, cards, logo, subtitle, title, start, homeBus, sheet }

const bundles = {
  characters: [title, ...Object.values(cards), sheet],
  route: [city, cabin, streetBus, shelter, map, sheet],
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
