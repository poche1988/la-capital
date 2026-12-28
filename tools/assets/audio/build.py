"""
Sounds of the game, from recordings to client/public/audio and client/src/game/audio/bank.json (docs/AUDIO.md):
  uv run --python 3.12 --with numpy --with imageio-ffmpeg --with piper-tts --with faster-whisper --with av==15.1.0 python tools/assets/audio/build.py [fx] [loops] [voices]
Recordings are kept in tools/worldgen/cache/audio (not in the repository); missing ones are downloaded.
"""
import difflib, json, os, re, subprocess, sys, unicodedata, urllib.request, wave
import numpy as np, imageio_ffmpeg
from sources import FX, LOOPS, SHOUTS
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..', '..')
CACHE = os.path.join(ROOT, 'tools/worldgen/cache/audio')
OUT = os.path.join(ROOT, 'client/public/audio')
BANK = os.path.join(ROOT, 'client/src/game/audio/bank.json')
FF = imageio_ffmpeg.get_ffmpeg_exe()
SR = 32000
UA = {'User-Agent': 'Mozilla/5.0'}
rng = np.random.default_rng(5)

def load(path, sr=SR, *extra):
    raw = subprocess.run([FF, '-v', 'error', '-i', path, '-ac', '1', *extra, '-ar', str(sr), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()

def save(a, name, kbps, sr=SR):
    a = np.clip(a, -1, 1).astype(np.float32)
    subprocess.run([FF, '-y', '-v', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-map_metadata', '-1', os.path.join(OUT, name)], input=a.tobytes(), check=True)

def freesound(i):
    f = os.path.join(CACHE, 'fs', f'{i}.mp3')
    if not os.path.exists(f):
        h = urllib.request.urlopen(urllib.request.Request(f'https://freesound.org/s/{i}/', headers=UA)).read().decode('utf8', 'ignore')
        assert 'publicdomain/zero' in h, f'{i} is not CC0'
        u = re.search(r'https://cdn\.freesound\.org/previews/\d+/%s_\d+-[lh]q\.mp3' % i, h).group(0).replace('-lq', '-hq')
        os.makedirs(os.path.dirname(f), exist_ok=True)
        open(f, 'wb').write(urllib.request.urlopen(urllib.request.Request(u, headers=UA)).read())
    return load(f)

def tidy(a, lead=.05, tail=.012, sr=SR):
    """Starts at the attack, ends when it has died away, with short fades."""
    env = np.convolve(np.abs(a), np.ones(int(.004 * sr)) / int(.004 * sr), 'same')
    top = env.max()
    first = max(0, int(np.argmax(env > top * lead)) - int(.004 * sr))
    last = len(env) - int(np.argmax(env[::-1] > top * tail))
    a = a[first:last].copy()
    n, m = int(.002 * sr), min(len(a) // 3, int(.06 * sr))
    a[:n] *= np.linspace(0, 1, n)
    a[-m:] *= np.linspace(1, 0, m) ** 1.5
    return a

def level(a, rms=.2, peak=.92, sr=SR):
    """Same loudness for all: by the loudest 60 ms, and never clipped."""
    n = min(len(a), int(.06 * sr))
    loud = np.sqrt(np.convolve(a ** 2, np.ones(n) / n, 'valid').max()) + 1e-9
    a = a * (rms / loud)
    return np.tanh(a / peak) * peak if np.abs(a).max() > peak else a

def highpass(a, hz):
    f = np.fft.rfftfreq(len(a), 1 / SR)
    return np.fft.irfft(np.fft.rfft(a) * (f ** 4 / (f ** 4 + hz ** 4)), len(a)).astype(np.float32)

def looped(a, n, fade):
    """n samples that join end to start, from n + fade samples."""
    k = np.linspace(0, np.pi / 2, fade)
    b = a[:n].copy()
    b[:fade] = a[:fade] * np.sin(k) + a[n:n + fade] * np.cos(k)
    return b

GUARD = int(.12 * SR)
def guarded(b):
    """The loop with a bit of itself on either side: the encoder's padding never reaches the joint."""
    return np.concatenate([b[-GUARD:], b, b[:GUARD]])

class Sprite:
    def __init__(self): self.parts, self.at = [], 0
    def add(self, a):
        gap = np.zeros(int(.05 * SR), np.float32)
        start = self.at
        self.parts += [a, gap]
        self.at += len(a) + len(gap)
        return start / SR
    def data(self): return np.concatenate(self.parts)

def fx():
    s, bank = Sprite(), {}
    for name, cuts in FX.items():
        bank[name] = []
        for i, a, b in cuts:
            c = level(tidy(freesound(i)[int(a * SR):int(b * SR)]), .3 if name in ('shot', 'pistol', 'boom', 'crash') else .22)
            bank[name].append([round(s.add(c), 3), round(len(c) / SR, 3)])
    save(s.data(), 'fx.mp3', 80)
    print('fx', round(s.at / SR, 1), 's')
    return bank

def epochs(a, period):
    """Where each explosion of a steady engine begins, about a period apart."""
    env = np.convolve(np.abs(a), np.ones(int(.003 * SR)) / int(.003 * SR), 'same')
    at, out = int(np.argmax(env[:int(period * 1.5)])), []
    while at + 2 * period < len(a):
        out.append(at)
        lo, hi = int(at + period * .8), int(at + period * 1.2)
        at = lo + int(np.argmax(env[lo:hi]))
    return out

def engine(a, hz, cylinders, rates):
    """
    The same engine at other speeds: its recorded explosions, one by one, set closer together. The pipes keep their
    resonance, as in a real engine, instead of the whole recording being sped up. `hz`: explosions per second in it.
    """
    period = SR / hz
    marks = epochs(a, period)
    out = []
    for rate in rates:
        gap = SR / rate
        cycles = max(1, round(1.4 * rate / cylinders))
        n = round(cycles * cylinders * gap)
        size = int(min(period * 1.6, max(gap * 2.4, .016 * SR)))
        pre = int(size * .22)
        win = np.concatenate([np.sin(np.linspace(0, np.pi / 2, pre)) ** 2, np.cos(np.linspace(0, np.pi / 2, size - pre)) ** 2])
        b = np.zeros(n)
        # Every cylinder has its own voice, the same each time round, and no two explosions are quite equal.
        voice = 1 + rng.normal(0, .1, cylinders)
        for k in range(cycles * cylinders):
            m = marks[rng.integers(1, len(marks) - 1)] - pre
            grain = a[max(0, m):max(0, m) + size] * win
            at = int(k * gap + rng.normal(0, gap * .012))
            np.add.at(b, (at + np.arange(size)) % n, grain * voice[k % cylinders] * (1 + rng.normal(0, .06)))
        out.append(b / np.sqrt((b ** 2).mean()) * .17)
    return out

CAR = [25, 45, 75, 115, 165, 220]          # explosions/s of a four-cylinder: rpm / 30
MOTO = [14.6, 25, 40, 58, 78]              # of a single: rpm / 120
def loops():
    s, bank = Sprite(), {}
    def put(name, b, rate=None):
        start = s.add(guarded(np.tanh(b * 1.1) / 1.1).astype(np.float32)) + GUARD / SR
        bank[name] = [round(start, 5), round(len(b) / SR, 5)] + ([rate] if rate else [])
    for name, (i, at, length, hp) in LOOPS.items():
        fade = int(min(.6, length * .3) * SR)
        a = highpass(freesound(i)[int(at * SR):int((at + length) * SR) + fade], hp)
        b = looped(a, len(a) - fade, fade)
        put(name, b / np.sqrt((b ** 2).mean()) * .15)
    outside, inside = freesound(522225), freesound(522223)
    for k, b in enumerate(engine(highpass(outside[SR:SR * 20], 35), 25, 4, CAR)): put(f'car{k}', b, CAR[k])
    pipe = freesound(510230)
    for k, b in enumerate(engine(highpass(pipe[SR * 2:SR * 9], 45), 14.6, 1, MOTO)): put(f'moto{k}', b, MOTO[k])
    save(s.data(), 'loops.mp3', 80)
    print('loops', round(s.at / SR, 1), 's')
    return bank

def voices():
    VR = 24000
    os.makedirs(os.path.join(OUT, 'voz'), exist_ok=True)
    for f in os.listdir(os.path.join(OUT, 'voz')): os.remove(os.path.join(OUT, 'voz', f))
    bank = {}
    def put(group, a, sr):
        a = level(tidy(a, .06, .02, sr), .16, .9, sr)
        names = bank.setdefault(group, [])
        f = f'{group}{len(names)}'
        names.append(round(len(a) / sr, 2))
        save(a, f'voz/{f}.mp3', 40, sr)
    for sex in 'male', 'female':
        for line in open(os.path.join(CACHE, 'slr', f'{sex}.txt'), encoding='utf8'):
            p = os.path.join(CACHE, 'slr', line.split('\t')[0] + '.wav')
            if os.path.exists(p): put('talkM' if sex == 'male' else 'talkF', load(p, VR), VR)
    from piper import PiperVoice, SynthesisConfig
    v = PiperVoice.load(os.path.join(CACHE, 'piper/v.onnx'))
    from faster_whisper import WhisperModel
    ear = WhisperModel('small', device='cpu', compute_type='int8', cpu_threads=4)
    tmp, attempt = os.path.join(CACHE, 'tmp.wav'), os.path.join(CACHE, 'attempt.wav')
    plain = lambda t: re.sub('[^a-z ]', '', unicodedata.normalize('NFD', t.lower()))
    def say(text):
        # The synthesis is different every time: of a few attempts, the one a recogniser understands best.
        best = -1
        for i in range(6):
            with wave.open(attempt, 'wb') as w: v.synthesize_wav(text, w, SynthesisConfig(length_scale=1 + .03 * i, noise_scale=.7 - .05 * i, noise_w_scale=.8 - .06 * i))
            heard = ' '.join(s.text for s in ear.transcribe(attempt, language='es', beam_size=1)[0])
            score = difflib.SequenceMatcher(None, plain(text), plain(heard)).ratio()
            if score > best: best = score; os.replace(attempt, tmp)
            if best > .93: break
        print(f'{best:.2f}', group, text, flush=True)
    for group, lines in SHOUTS.items():
        for text in lines:
            say(text)
            # Louder people strain: more middle, less air.
            shape = 'highpass=f=140,equalizer=f=1700:t=q:w=0.9:g=5,acompressor=threshold=-20dB:ratio=4:attack=4:release=80:makeup=2'
            put(group + 'F', load(tmp, VR, '-af', shape), VR)
            # A man: the whole voice lower, then back to the pace it had.
            k = .77 + .04 * rng.random()
            put(group + 'M', load(tmp, VR, '-af', f'asetrate={int(22050 * k)},aresample={VR},atempo={1 / k * 1.02:.4f},{shape}'), VR)
    return bank

def main():
    want = sys.argv[1:] or ['fx', 'loops', 'voices']
    os.makedirs(OUT, exist_ok=True)
    bank = json.load(open(BANK, encoding='utf8')) if os.path.exists(BANK) else {}
    for part in want: bank[part] = {'fx': fx, 'loops': loops, 'voices': voices}[part]()
    open(BANK, 'w', encoding='utf8', newline='\n').write(json.dumps(bank, ensure_ascii=False, separators=(',', ':')).replace('},"', '},\n"').replace('],"', '],\n"') + '\n')
main()
