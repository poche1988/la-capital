"""
Lines acted by real people (docs/AUDIO.md), over what build.py made: run it after `build.py voices`.
  uv run --python 3.12 --with numpy --with torch --with imageio-ffmpeg --with praat-parselmouth python -X utf8 tools/assets/audio/acted.py
The recordings are private and stay in tools/worldgen/cache/audio/actuado (not in the repository): `villero.m4a`,
`onda.m4a` and, with their owner's permission, notes in `chori/` that only lend their timbre. One actor makes several
characters: another pitch and another length of throat; Chori also gets the timbre of the notes.
"""
import glob, json, os, subprocess
import numpy as np, imageio_ffmpeg, parselmouth
from parselmouth.praat import call
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..', '..')
RAW, OUT, BANK = (os.path.join(ROOT, p) for p in ('tools/worldgen/cache/audio/actuado', 'client/public/audio/voz', 'client/src/game/audio/bank.json'))
FF, SR = imageio_ffmpeg.get_ffmpeg_exe(), 44100
# Where each line is in its recording, in seconds.
LINES = {
    'villero': {'mira': (1.15, 4.15), 'gorra': (5.25, 9.05), 'telefono': (11.1, 15.05), 'moneda': (16.35, 19.6)},
    'onda': {'creer': (1.17, 3), 'paja': (4.2, 5.95), 'birra': (7.35, 9.15), 'haces': (11.15, 12.65), 'partido': (18.82, 20.95), 'peor': (21.25, 22.42),
             'locos': (22.75, 24.3), 'asadito': (26.5, 29.15), 'finde': (37.98, 42.7), 'crocante': (44.05, 47.3)},
}
# letter: (semitones, throat: over 1 a shorter one)
CAST = {'P': (2.5, 1.09), 'Q': (-3, .88), 'R': (-.5, .96), 'L': (1.5, 1.05), 'K': (1, 1), 'T': (-1.6, .94), 'U': (3, 1.1)}
SHOUTS = {'rob': ['telefono'], 'fight': ['mira'], 'hey': ['mira'], 'flee': ['gorra'], 'hello': ['moneda']}
PLAYER = {'meStart': ['haces', 'finde'], 'meHi': ['haces', 'birra', 'asadito'], 'meDrive': ['finde', 'birra', 'partido'], 'meHurt': ['paja'], 'meDown': ['paja', 'crocante'],
          'meCrash': ['creer', 'paja'], 'meCop': ['creer'], 'meWin': ['locos']}
CHATS = [  # (who, line, seconds of silence before it)
    ('TU', [(0, 'haces', 0), (1, 'crocante', .15), (0, 'paja', .05), (1, 'birra', .35)]),
    ('UT', [(0, 'partido', 0), (1, 'creer', -.05), (0, 'peor', .15), (1, 'locos', .2)]),
    ('TU', [(0, 'finde', 0), (1, 'asadito', .15), (0, 'birra', .3)]),
]
def load(p, sr=SR): return np.frombuffer(subprocess.run([FF, '-v', 'error', '-i', p, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).copy()
def save(a, name): subprocess.run([FF, '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', 'highpass=f=80', '-ar', '32000', '-c:a', 'libmp3lame', '-b:a', '56k', '-map_metadata', '-1', os.path.join(OUT, name)], input=np.clip(a, -1, 1).astype(np.float32).tobytes(), check=True)
def pitch(a, sr=SR):
    q = parselmouth.Sound(a.astype(float), sr).to_pitch(.01, 70, 420).selected_array['frequency']; q = q[q > 0]
    return float(np.median(q)) if len(q) > 10 else 0.
def moved(a, st, throat, sr=SR): return call(parselmouth.Sound(a.astype(float), sr), 'Change gender', 70, 420, throat, pitch(a, sr) * 2 ** (st / 12), 1, 1).values[0].astype(np.float32)
def tidy(a):
    """No air before, after, nor long rests; as loud as the rest of the bank."""
    n = int(.02 * SR); e = np.sqrt(np.convolve(a ** 2, np.ones(n) / n, 'same')); top = np.percentile(e, 95); on = np.flatnonzero(e > top * .04)
    a, e = a[max(0, on[0] - n):on[-1] + 3 * n].copy(), e[max(0, on[0] - n):on[-1] + 3 * n]
    d = np.flatnonzero(np.diff(np.r_[0, (e < top * .03).astype(int), 0])); keep = int(.2 * SR); out, i, f = [], 0, int(.008 * SR)
    for s, t in zip(d[::2], d[1::2]):
        if t - s > keep and s and t < len(a): out.append(a[i:s + keep // 2]); i = t - keep // 2
    out.append(a[i:])
    for x in out: x[:f] *= np.linspace(0, 1, f); x[-f:] *= np.linspace(1, 0, f)
    a = np.concatenate(out); w = int(.06 * SR); a = a * (.17 / np.sqrt(np.convolve(a ** 2, np.ones(w) / w, 'valid').max()))
    return np.tanh(a / .9) * .9 if np.abs(a).max() > .9 else a

class Friend:
    """The timbre of the notes, from their lively moments; the consonants stay as they were acted, or words get lost."""
    def __init__(self):
        import voices
        self.sr = voices.SR
        self.tone = voices.Tone(load)
        def clean(x): e = np.sqrt(np.convolve(x ** 2, np.ones(440) / 440, 'same')); return x[e > np.percentile(e, 95) * .06]
        him = np.concatenate([clean(load(p, self.sr)) for p in glob.glob(RAW + '/chori/*.ogg')]); mid = pitch(him, self.sr)
        lively = np.concatenate([x for x in (him[k:k + self.sr] for k in range(0, len(him) - self.sr, self.sr)) if pitch(x, self.sr) > mid * 1.08])
        self.timbre = (self.tone.timbre(him) + self.tone.timbre(lively)) / 2
    def say(self, a):
        sr, t = self.sr, self.tone; k = len(a) * sr // SR
        b = np.interp(np.arange(k) * SR / sr, np.arange(len(a)), np.convolve(a, np.ones(2) / 2, 'same')).astype(np.float32); s = t.spec(b)
        with t.torch.no_grad(): c = t.net.voice_conversion(s, t.torch.LongTensor([s.shape[-1]]), sid_src=t.timbre(b), sid_tgt=self.timbre, tau=.1)[0][0, 0].numpy()
        n = len(a); c = np.interp(np.arange(n) * sr / SR, np.arange(len(c)), c); o = a * np.sqrt((c ** 2).mean() / (a ** 2).mean())
        q = parselmouth.Sound(o.astype(float), SR).to_pitch(.005, 70, 420); g = np.hanning(int(.012 * SR))
        m = np.convolve(np.interp(np.arange(n) / SR, q.xs(), (q.selected_array['frequency'] > 0).astype(float)), g / g.sum(), 'same')
        f = np.fft.rfftfreq(n, 1 / SR); high = 1 / (1 + (4200 / np.maximum(f, 1)) ** 8); hi = lambda x: np.fft.irfft(np.fft.rfft(x) * high, n)
        return (m * (c - .7 * hi(c) + .7 * hi(o)) + (1 - m) * (.95 * o + .05 * c)).astype(np.float32)

def main():
    friend, raw, done = Friend(), {f: load(f'{RAW}/{f}.m4a') for f in LINES}, {}
    def line(name, letter):
        if (name, letter) not in done:
            f = next(f for f in LINES if name in LINES[f]); s, t = LINES[f][name]; a = moved(raw[f][int(s * SR):int(t * SR)], *CAST[letter])
            done[name, letter] = tidy(friend.say(a) if letter == 'K' else a)
        return done[name, letter]
    bank = json.load(open(BANK, encoding='utf8')); v = bank['voices']
    groups = {g + c: [(n, c) for n in names] for g, names in SHOUTS.items() for c in 'PQR'} | {g + c: [(n, c) for n in names] for g, names in PLAYER.items() for c in 'LK'}
    # Every old line of the player goes, and the lads' in the groups that have been acted.
    for g in [g for g in v if g in groups or g.startswith('me')]:
        for i in range(len(v.pop(g))):
            p = os.path.join(OUT, f'{g}{i}.mp3')
            if os.path.exists(p): os.remove(p)
    for g, parts in groups.items():
        v[g] = [round(len(line(*p)) / SR, 2) for p in parts]
        for i, p in enumerate(parts): save(line(*p), f'{g}{i}.mp3')
    bank['chats'] = []
    for i, (who, turns) in enumerate(CHATS):
        sound, marks, at = [np.zeros(int(.05 * SR))], [], .05
        for w, n, gap in turns:
            a = line(n, who[w]); marks.append([w, round(at, 3), round(len(a) / SR, 3), gap]); sound += [a, np.zeros(int(.12 * SR))]; at += len(a) / SR + .12
        save(np.concatenate(sound), f'chat{i}.mp3'); bank['chats'].append({'v': who, 't': marks})
    open(BANK, 'w', encoding='utf8', newline='\n').write(json.dumps(bank, ensure_ascii=False, separators=(',', ':')).replace('},"', '},\n"').replace('],"', '],\n"') + '\n')
    print(len(done), 'lines,', len(groups), 'groups,', len(CHATS), 'conversations')
if __name__ == '__main__': main()
