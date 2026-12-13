import { isRide, scenario } from './state.js'

const warnings = {
  antre: 'Eits, jangan menyerobot! Tunggu penumpang di depan masuk terlebih dahulu. (-25 Poin)',
  bel: 'Belum sampai halte tujuan! Jangan tekan bel sembarangan. (-20 Poin)',
}
export const popups = {
  cutQueue: warnings.antre,
  queueEarly: warnings.antre,
  boardFirstEarly: 'Tunggu bus berhenti dan jalan dulu sampai pintu depan. (-25 Poin)',
  firstBellEarly: warnings.bel,
  secondBellEarly: warnings.bel,
  spamBell: 'Cukup tekan bel satu kali saja ya! (-20 Poin)',
}

export function getInstruction(session) {
  const { phase, progress } = session
  const status = progress?.status
  if (phase === 'startStop') {
    if (status === 'boarding') return 'Naik melalui pintu depan K6.'
    if (status === 'arrivingBus') return 'K6 sedang merapat. Tunggu sampai bus berhenti.'
    if (status === 'waitingBus') return 'Tunggu K6 di halte. Kamu bisa berjalan menuju area naik.'
    return progress.x >= scenario.boardingX
      ? 'K6 siap. Masuk melalui pintu depan.'
      : 'K6 sudah berhenti. Berjalan sampai ke dekat pintu depan.'
  }
  if (isRide(phase)) {
    const stop = phase === 'firstRide' ? scenario.transfer : scenario.destination
    if (status === 'departing') return 'Pintu tertutup. Bus mulai berangkat.'
    if (status === 'approaching') return 'Mendekati ' + stop + '. Tekan bel sekarang.'
    if (status === 'braking') return 'Bel ditekan. Tunggu bus berhenti sebelum turun.'
    return 'Bus sedang berjalan. Tunggu sampai mendekati ' + stop + '.'
  }
  if (phase === 'terminal' || phase === 'destination') {
    const stop = phase === 'terminal' ? scenario.transfer : scenario.destination
    if (status === 'doorsOpening') return 'Tiba di ' + stop + '. Pintu bus sedang dibuka.'
    if (status === 'arrived') return 'Pintu terbuka. Turun dengan tertib.'
    if (status === 'alighting') return 'Beri ruang kepada penumpang lain saat turun.'
    return phase === 'terminal'
      ? 'Kamu sudah turun di Lapangan Merdeka. Cek koridor bus berikutnya.'
      : 'Kamu sudah turun di Tembung. Perjalananmu selesai.'
  }
  if (phase === 'transfer') return 'Ganti bus di Lapangan Merdeka. Antre K5 di Pintu 3 untuk menuju Tembung.'
  if (phase === 'queueSecond') {
    if (status === 'waitingBus') return 'Tunggu bus kedua K5 datang di halte transit.'
    if (status === 'arrivingBus') return 'K5 sedang merapat. Penumpang menuju area Pintu 3.'
    if (status === 'notJoined') return 'Pilih Antre untuk masuk barisan. Jangan menyerobot penumpang lain.'
    if (status === 'joining') return 'Kamu berjalan ke ujung antrean Pintu 3.'
    if (status === 'ready') return 'Giliranmu. Naik lewat Pintu 3.'
    if (status === 'boarding') return 'Kamu naik K5 melalui Pintu 3.'
    return progress.ahead + ' penumpang di depanmu. Tunggu giliran.'
  }
  return 'Perjalanan dengan K6 dan K5 selesai di Tembung.'
}

export function getStageAction(session) {
  const { phase, progress } = session
  const status = progress?.status

  if (phase === 'startStop') {
    return {
      label: status === 'boarding' ? 'Sedang naik…' : 'Naik Bus',
      action: { type: 'board', door: scenario.firstDoor },
      disabled: status === 'boarding',
    }
  }

  if (isRide(phase)) {
    return {
      label: status === 'braking' ? 'Bel Ditekan' : 'Tekan Bel',
      action: { type: 'bell' },
      highlight: status === 'approaching',
    }
  }

  if (phase === 'transfer') return { label: 'Lanjut ke K5', action: { type: 'continueTransfer' } }

  if (phase === 'terminal' || phase === 'destination') {
    if (status === 'outside') return phase === 'terminal'
      ? { label: 'Lihat Transit', action: { type: 'showTransfer' } }
      : { label: 'Lihat Penilaian', action: { type: 'finish' } }

    return {
      label: status === 'alighting' ? 'Sedang turun…' : 'Turun dari Bus',
      action: { type: 'alight' },
      disabled: status !== 'arrived',
    }
  }

  if (phase === 'queueSecond') {
    if (status === 'notJoined') return { label: 'Antre', action: { type: 'join' } }
    if (status === 'ready') return { label: 'Naik lewat Pintu 3', action: { type: 'board', door: scenario.secondDoor }, highlight: true }

    const labels = {
      waitingBus: 'Menunggu K5…',
      arrivingBus: 'K5 sedang merapat…',
      joining: 'Masuk antrean…',
      waiting: 'Menunggu giliran…',
      boarding: 'Sedang naik…',
    }
    return { label: labels[status], disabled: true }
  }

  return null
}
