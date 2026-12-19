"""Membuat 4 suara placeholder (bebas hak cipta) ke public/sounds/*.mp3. Butuh numpy + ffmpeg.
Ganti file hasilnya dengan musik pilihanmu kalau mau; nama file harus sama."""
import numpy as np, subprocess, wave, os
SR = 22050
out = os.path.join(os.path.dirname(__file__), '..', 'public', 'sounds')

def note(m): return 440 * 2 ** ((m - 69) / 12)

def tone(freq, dur, kind='tri', vol=.3, attack=.01, release=.12):
    t = np.arange(int(SR * dur)) / SR
    ph = 2 * np.pi * freq * t
    w = {'sq': np.sign(np.sin(ph)) * .6, 'tri': 2 / np.pi * np.arcsin(np.sin(ph)), 'sin': np.sin(ph)}[kind]
    env = np.minimum(1, t / attack) * np.minimum(1, np.maximum(0, (dur - t)) / release)
    return w * env * vol

def mix(total, events):
    buf = np.zeros(int(SR * total))
    for start, sig in events:
        i = int(start * SR); j = min(len(buf), i + len(sig))
        if i < len(buf): buf[i:j] += sig[:j - i]
    return buf

def save(name, buf):
    buf = buf / max(1, np.abs(buf).max() / .85)
    wav = os.path.join(out, name + '.wav')
    with wave.open(wav, 'wb') as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR)
        f.writeframes((buf * 32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-b:a', '96k', os.path.join(out, name + '.mp3')], check=True)
    os.remove(wav)

def loop(bpm, chords, melody, bars, lead='sq', bass_oct=-12, hat=True):
    beat = 60 / bpm; ev = []
    for bar in range(bars):
        root, quality = chords[bar % len(chords)]
        t0 = bar * 4 * beat
        third = 3 if quality == 'm' else 4
        for k in range(8):                       # arpeggio per 1/8
            m = root + [0, third, 7, 12, 7, third, 7, third][k]
            ev.append((t0 + k * beat / 2, tone(note(m + 12), beat / 2, 'tri', .16, release=.08)))
        for k in range(4):                       # bass tiap beat
            ev.append((t0 + k * beat, tone(note(root + bass_oct), beat * .9, 'sin', .32)))
        if hat:
            for k in range(8):
                n = np.random.RandomState(k + bar).randn(int(SR * .03)) * .05
                ev.append((t0 + k * beat / 2, n * np.linspace(1, 0, len(n))))
        for k, (off, length) in enumerate(melody[bar % len(melody)]):
            if off is None: continue
            ev.append((t0 + k * beat, tone(note(root + 24 + off), beat * length, lead, .1, release=.1)))
    return mix(bars * 4 * beat, ev)

# C - G - Am - F, ceria (home & pilih karakter)
home = loop(104, [(60, 'M'), (67, 'M'), (57, 'm'), (65, 'M')],
            [[(0, .9), (4, .9), (7, .9), (4, .9)], [(2, .9), (7, .9), (11, .9), (7, .9)], [(0, .9), (3, .9), (7, .9), (3, .9)], [(0, .9), (5, .9), (9, .9), (5, .9)]], 8)
# G - Em - C - D, lebih berjalan (saat bermain)
play = loop(122, [(55, 'M'), (52, 'm'), (60, 'M'), (62, 'M')],
            [[(None, 0), (7, .5), (None, 0), (7, .5)], [(None, 0), (3, .5), (None, 0), (7, .5)]], 8, lead='tri', hat=True) * .8

def jingle(notes, step, kind='sq', vol=.3, tail=1.0):
    ev = [(i * step, tone(note(m), step * 1.6 if i == len(notes) - 1 else step * .95, kind, vol, release=.25)) for i, m in enumerate(notes)]
    return mix(len(notes) * step + tail, ev)

win = jingle([72, 76, 79, 84, 79, 84, 88], .16, 'sq', .28, 1.2)
win += jingle([60, 64, 67, 72, 67, 72, 76], .16, 'tri', .3, 1.2)
lose = jingle([67, 64, 60, 55], .38, 'tri', .38, 1.3) + jingle([48, 48, 47, 43], .38, 'sin', .3, 1.3)

for n, b in [('home', home), ('play', play), ('win', win), ('lose', lose)]:
    save(n, b)
print('selesai ->', out)
