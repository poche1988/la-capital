"""
The voices (docs/AUDIO.md). An Argentinian synthetic voice (Piper) says each line a few times and the take that a
recogniser understands best stays. For the men it is then brought down to a man's pitch and vocal tract, and given the
timbre of an average of several Argentinian men (OpenVoice's tone converter): it is nobody's voice in particular.
Chosen takes are kept in tools/worldgen/cache/audio/takes, so a second run only does what is new.
"""
import difflib, glob, hashlib, json, os, re, subprocess, sys, types, unicodedata, wave
import numpy as np
from lines import CHANTS, PLAYER, SHOUTS
HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, '..', '..', 'worldgen/cache/audio')
VR, SR = 24000, 22050
rng = np.random.default_rng(11)

# letter of the voice: who lends to its average, pitch in Hz, length of the vocal tract, liveliness of the melody, roughness
MEN = {
    'M': (['08421', '06136', '09334', '01523', '05223'], 118, .86, 1.05, 0),       # well spoken
    'Q': (['08784', '07049', '02484'], 112, .84, 1.35, .5),                        # hard, hoarse
    'P': (['04310', '09697', '07508'], 138, .88, 1.4, .25),                        # younger, sharper
    'L': (['04310', '08421', '03397'], 126, .87, 1.4, .2),                         # Logo
    'K': (['00610', '01523', '09334'], 116, .85, 1.4, .35),                        # Chori
}

class Tone:
    """OpenVoice's converter (MIT), from cache/audio/ov: the `openvoice` folder of its repository and the V2 checkpoint."""
    def __init__(self, load):
        import torch
        stub = types.ModuleType('librosa.filters'); stub.mel = None
        sys.modules.setdefault('librosa', types.ModuleType('librosa')); sys.modules.setdefault('librosa.filters', stub)
        sys.path.insert(0, os.path.join(CACHE, 'ov'))
        torch.jit.script = lambda f: f
        torch.set_num_threads(3)
        from openvoice.models import SynthesizerTrn
        from openvoice.mel_processing import spectrogram_torch
        conf = json.load(open(os.path.join(CACHE, 'ov/config.json')))
        self.torch, self.spectrogram = torch, spectrogram_torch
        self.net = SynthesizerTrn(0, 513, n_speakers=0, **conf['model']).eval()
        self.net.load_state_dict(torch.load(os.path.join(CACHE, 'ov/checkpoint.pth'), map_location='cpu', weights_only=True)['model'], strict=False)
        real = {}
        for p in glob.glob(os.path.join(CACHE, 'slr/ar?_*.wav')): real.setdefault(os.path.basename(p)[:9], []).append(load(p, SR))
        self.known = {k: self.timbre(np.concatenate(v)) for k, v in real.items()}
        mean = lambda s: sum(v for k, v in self.known.items() if k.startswith(s)) / sum(k.startswith(s) for k in self.known)
        m, f = mean('arm').flatten(), mean('arf').flatten()
        self.middle, self.axis = (m + f) / 2, (m - f) / ((m - f) @ (m - f)) * 2
    def spec(self, a): return self.spectrogram(self.torch.from_numpy(a)[None], 1024, SR, 256, 1024, center=False)
    def timbre(self, a):
        with self.torch.no_grad(): return self.net.ref_enc(self.spec(a).transpose(1, 2)).unsqueeze(-1)
    def man(self, a):
        """−1 like the women of the corpus, +1 like its men."""
        return float((self.timbre(a).flatten() - self.middle) @ self.axis)
    def give(self, a, who):
        s = self.spec(a)
        with self.torch.no_grad():
            return self.net.voice_conversion(s, self.torch.LongTensor([s.shape[-1]]), sid_src=self.timbre(a), sid_tgt=sum(self.known['arm_' + w] for w in who) / len(who), tau=.3)[0][0, 0].numpy()

def taken_apart(a):
    import pyworld as pw
    x = a.astype(np.float64)
    f, t = pw.harvest(x, SR, f0_floor=90, f0_ceil=500)
    return f, pw.cheaptrick(x, f, t, SR), pw.d4c(x, f, t, SR)

def tract(sp, k):
    """Resonances moved by k: a longer throat than hers."""
    n = sp.shape[1]
    at = np.clip(np.arange(n) / k, 0, n - 1); i = at.astype(int); j = np.minimum(i + 1, n - 1); w = at - i
    return (sp[:, i] * (1 - w) + sp[:, j] * w).copy(order='C')

def lowered(a, hz, k, span):
    import pyworld as pw
    f, sp, ap = taken_apart(a)
    if not (f > 0).any(): return a
    mid = np.median(f[f > 0])
    f = np.where(f > 0, hz * (np.maximum(f, 1) / mid) ** span, 0)
    b = pw.synthesize(f, tract(sp, k), np.clip(tract(ap, k), 1e-3, 1), SR)
    return (b * .85 / (np.abs(b).max() + 1e-6)).astype(np.float32)

def plain(t):
    """How it sounds, more or less: whoever drops an s has not said another word."""
    t = re.sub('[^a-z ]', '', unicodedata.normalize('NFD', t.lower().replace('ñ', 'ni')).encode('ascii', 'ignore').decode())
    for x, y in ('qu', 'k'), ('ll', 'y'), ('v', 'b'), ('z', 's'), ('h', ''), ('ce', 'se'), ('ci', 'si'): t = t.replace(x, y)
    return re.sub('s( |$)', r'\1', t)

def build(load, put, ff):
    """`put(group, samples, rate)` stores a sentence."""
    takes = os.path.join(CACHE, 'takes'); os.makedirs(takes, exist_ok=True)
    kept = lambda text, tag='': os.path.join(takes, hashlib.sha1((tag + text).encode()).hexdigest()[:16] + '.wav')
    tools = {}
    def piper():
        if 'piper' not in tools:
            from piper import PiperVoice
            tools['piper'] = PiperVoice.load(os.path.join(CACHE, 'piper/v.onnx'))
        return tools['piper']
    def spoken(text, path, **how):
        from piper import SynthesisConfig
        with wave.open(path, 'wb') as w: piper().synthesize_wav(text, w, SynthesisConfig(**how))
    def say(text, rough):
        f = kept(text, 'calle' if rough else '')
        if not os.path.exists(f):
            if 'ear' not in tools:
                from faster_whisper import WhisperModel
                tools['ear'] = WhisperModel('small', device='cpu', compute_type='int8', cpu_threads=3)
            best, tmp, good = -1, os.path.join(CACHE, 'attempt.wav'), os.path.join(CACHE, 'good.wav')
            for i in range(4):
                # The kids talk faster and up and down more.
                spoken(text, tmp, length_scale=(.93 if rough else 1.02) + .04 * i, noise_scale=(.8 if rough else .65) - .07 * i, noise_w_scale=.8 - .08 * i)
                heard = ' '.join(s.text for s in tools['ear'].transcribe(tmp, language='es', beam_size=1)[0])
                score = difflib.SequenceMatcher(None, plain(text), plain(heard)).ratio()
                if score > best: best, told = score, heard; os.replace(tmp, good)
                if best > .9: break
            os.replace(good, f)
            print(f'{best:.2f} {text}  ->{told}', flush=True)
        return load(f, SR)
    def dressed(a, rough):
        # Louder people strain: more middle, less air. Rough ones a little into the red.
        p = os.path.join(CACHE, 'dress.wav')
        with wave.open(p, 'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(a / (np.abs(a).max() + 1e-6) * .9, -1, 1) * 32767).astype('<i2').tobytes())
        drive = 1 + 5 * rough
        return load(p, VR, '-af', f'highpass=f=85,equalizer=f=1700:t=q:w=0.9:g={3 + 4 * rough:.1f},acompressor=threshold=-20dB:ratio=4:attack=4:release=80:makeup=2,aeval=tanh({drive}*val(0))/{np.tanh(drive):.3f}')
    # First everything that has to be said and understood; then the recogniser leaves and the converter gets its memory.
    for calle, prolijo in SHOUTS.values():
        for text in calle: say(text, True)
        for text in prolijo: say(text, False)
    for said in PLAYER.values():
        for text in (t for half in said for t in half) if isinstance(said, tuple) else said: say(text, True)
    tools.pop('ear', None)
    tone = Tone(load)
    checks = {}
    def man(letter, text, rough):
        who, hz, k, span, hoarse = MEN[letter]
        a = tone.give(lowered(say(text, rough), hz, k, span), who)
        checks.setdefault(letter, []).append(tone.man(a))
        return dressed(a, hoarse)
    for group, (calle, prolijo) in SHOUTS.items():
        for text in calle:
            for letter in 'QP': put(group + letter, man(letter, text, True), VR)
            if group not in ('rob', 'football', 'paint', 'redBad', 'blueBad', 'allyCop', 'allyRed', 'allyBlue'): put(group + 'C', dressed(say(text, True), .1), VR)
        for text in prolijo:
            put(group + 'M', man('M', text, False), VR)
            if group != 'police': put(group + 'F', dressed(say(text, False), 0), VR)
    for group, said in PLAYER.items():
        both = said if isinstance(said, tuple) else (said, said)
        for letter, texts in zip('LK', both):
            for text in texts: put(group + letter, man(letter, text, True), VR)
    print('how manly (−1 … 1):', {k: (round(float(np.mean(v)), 2), round(min(v), 2)) for k, v in checks.items()})

    # ---- Chants: every syllable on its note, by a dozen throats that are not quite together, over a drum ----
    import pyworld as pw
    BEAT, TONIC, HOP = .42, 147., .005
    def word(text):
        f = kept(text, 'canto')
        if not os.path.exists(f): spoken(text + '.', f, length_scale=1.5, noise_scale=.4, noise_w_scale=.3)
        a = load(f, SR); e = np.convolve(np.abs(a), np.ones(400) / 400, 'same'); on = np.flatnonzero(e > e.max() * .06)
        return taken_apart(a[on[0]:on[-1] + 1])
    def sung(song, hz, k, sway):
        F, S, A = [], [], []
        for text, notes in song:
            f, sp, ap = word(text)
            beats = sum(b for _, b in notes)
            n = int(beats * BEAT / HOP); held = int(n * .93)
            # Consonants keep their pace; what gets longer is the middle.
            src = np.interp(np.arange(held), [0, held * .18, held * .86, held - 1], [0, len(f) * .28, len(f) * .8, len(f) - 1]).astype(int)
            pitch = np.concatenate([np.full(int(np.ceil(b / beats * n)), s, float) for s, b in notes])[:n]
            pitch = np.convolve(np.pad(pitch, 6, 'edge'), np.ones(13) / 13, 'valid')
            t = np.arange(n) * HOP
            v = hz * 2 ** ((pitch + .22 * np.sin(2 * np.pi * 5.1 * t + sway) + sway * .05) / 12)
            voiced = np.zeros(n, bool); voiced[:held] = f[src] > 0; voiced[int(n * .2):int(held * .85)] = True
            F.append(np.where(voiced, v, 0))
            pad = lambda m, fill: np.concatenate([m[src], np.full((n - held, m.shape[1]), fill)])
            S.append(pad(tract(sp, k), 1e-10)); A.append(pad(np.clip(tract(ap, k), 1e-3, 1), 1.))
        return pw.synthesize(np.concatenate(F), np.concatenate(S).copy(order='C'), np.concatenate(A).copy(order='C'), SR).astype(np.float32)
    for group, songs in CHANTS.items():
        for song in songs:
            total = None
            for i in range(9):
                a = sung(song, TONIC * (2 if i == 8 else 1), 1. if i == 8 else .8 + .11 * rng.random(), rng.normal(0, 1.1))
                late = int(abs(rng.normal(0, .035)) * SR)
                if total is None: total = np.zeros(len(a) + SR)
                total[late:late + len(a)] += a * (.35 if i == 8 else .7 + .5 * rng.random()) / (np.abs(a).max() + 1e-6)
            beats = sum(b for _, notes in song for _, b in notes)
            for b in range(int(beats)):
                # A bass drum on the beat, and claps against it.
                t = np.arange(int(.3 * SR)) / SR; at = int(b * BEAT * SR)
                hit = np.sin(2 * np.pi * (62 * t + 5 * (1 - np.exp(-t * 30)))) * np.exp(-t * 11) * 2.2
                total[at:at + len(t)] += hit
                c = rng.normal(0, 1, int(.05 * SR)) * np.exp(-np.arange(int(.05 * SR)) / SR * 90) * .7
                if b % 2: total[at:at + len(c)] += c
            # The street answers.
            tail = rng.normal(0, 1, int(.5 * SR)) * np.exp(-np.arange(int(.5 * SR)) / SR * 9); tail /= np.sqrt((tail ** 2).sum())
            n = len(total) + len(tail)
            wet = np.fft.irfft(np.fft.rfft(total, n) * np.fft.rfft(tail, n), n)[:len(total)]
            put(group, dressed((total + .35 * wet).astype(np.float32), .15), VR)
