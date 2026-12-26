# First-draft sounds for the two clips tools/enemy-shot.cjs films (starer-stare, from its start, and witch-cast): python3 tools/enemy-sound.py starer|witch out.wav
# The times match STARE in src/art/starer.js and `cast` in tools/enemy-stage.js.
import sys, wave, os
import numpy as np
SR = 44100
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'audio')
rng = np.random.default_rng(4)

def load(name, rate=1.0):
    with wave.open(os.path.join(HERE, name + '.wav')) as w:
        a = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype(float) / 32768
        a = a.reshape(-1, w.getnchannels()).mean(1); r = w.getframerate()
    a = np.interp(np.arange(0, len(a) - 1, rate * r / SR), np.arange(len(a)), a)
    return a / (np.abs(a).max() + 1e-9)

def secs(d): return np.arange(int(d * SR)) / SR
def env(t, up, down): return np.clip(t / up, 0, 1) * np.clip((t[-1] - t) / down, 0, 1)
def noise(d, lo, hi):
    n = int(d * SR); f = np.fft.rfftfreq(n, 1 / SR); s = np.fft.rfft(rng.standard_normal(n))
    s *= 1 / (1 + (f / hi) ** 4) * (1 - 1 / (1 + (f / lo) ** 4)); a = np.fft.irfft(s, n); return a / np.abs(a).max()
def sweep(f): return 2 * np.pi * np.cumsum(f) / SR
def put(mix, at, a, gain):
    i = int(at * SR); n = min(len(a), len(mix) - i)
    if n > 0: mix[i:i + n] += a[:n] * gain
def drum(hard):  # a big skin drum: the pitch drops as the skin settles
    t = secs(0.8); return (np.sin(sweep(52 + 60 * np.exp(-t * 26))) * np.exp(-t * 6.5) + np.sin(sweep(104 + 90 * np.exp(-t * 40))) * np.exp(-t * 13) * 0.5) * hard + noise(0.8, 120, 900) * np.exp(-t * 38) * 1.5 + np.sin(sweep(330 + 180 * np.exp(-t * 60))) * np.exp(-t * 30) * 0.55
def beep(f): t = secs(0.075); return (np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t)) * env(t, 0.004, 0.05)
def wind(d, seed): t = secs(d); return noise(d, 150, 700) * (0.65 + 0.35 * np.sin(t * 1.3 + seed))

def starer():
    d = 8.7; m = np.zeros(int(d * SR)); put(m, 0, wind(d, 0), 0.16)
    put(m, 1.25, load('treecreak', 0.62), 0.40); put(m, 1.8, load('icecrack', 0.6), 0.34)
    t = 2.6
    while t < 5.2:  # drum and beep together, faster and higher as the light brightens
        u = (t - 2.6) / 2.6; put(m, t, drum(0.7 + 0.3 * u), 0.24 + 0.10 * u); put(m, t, beep(620 + 330 * u), 0.13 + 0.07 * u); t += 0.62 * (1 - u) ** 1.1 + 0.11
    h = secs(2.6); put(m, 2.6, np.sin(sweep(150 + 190 * (h / 2.6) ** 2)) * (h / 2.6) ** 2, 0.08)  # then it all stops for a moment, and that's the warning
    f = secs(1.45); e = env(f, 0.012, 0.3) * (0.62 + 0.38 * np.exp(-f * 5)); low = sweep(78 + 60 * np.exp(-f * 9)); hi = sweep(430 + 1500 * np.exp(-f * 16) + 9 * np.sin(f * 190))
    put(m, 5.65, (np.tanh(2.6 * np.sin(low)) * 0.5 + np.tanh(1.8 * np.sin(hi)) * 0.23 + np.sin(hi * 1.507) * 0.14 + noise(1.45, 900, 6000) * 0.20) * e, 1.15)
    put(m, 5.68, load('icesmash', 0.8), 0.6); put(m, 5.68, load('thunderroll', 0.9), 0.35); put(m, 6.2, load('icefall', 0.85), 0.22)
    put(m, 7.5, load('icecrunch', 0.6), 0.26); return m

def witch():
    d = 7.5; m = np.zeros(int(d * SR)); t = secs(d); put(m, 0, wind(d, 2), 0.13)
    s = secs(1.9); put(m, 0, noise(1.9, 300, 1700) * np.clip(1 - s / 1.9, 0, 1) ** 1.2 * np.clip(s / 0.2, 0, 1), 0.24)  # her robe in the wind as she drifts in
    c = secs(2.5); u = c / 2.5  # the light gathering: a low hum, a breathy chord and crackle, all rising
    hum = sum(np.sin(sweep(f * (1 + 0.06 * u) + 1.2 * np.sin(c * (3 + i)))) / (i + 1) for i, f in enumerate((98, 147, 233, 311)))
    put(m, 1.25, hum * u ** 1.4 * np.clip((2.5 - c) / 0.08, 0, 1), 0.11); z = load('zap', 0.8); at = 1.35
    while at < 3.6: n = int(rng.uniform(0.07, 0.3) * SR); c0 = z[:n]; put(m, at, c0 * np.exp(-np.arange(len(c0)) / len(c0) * 4) * np.clip(np.arange(len(c0)) / 200, 0, 1), (0.08 + 0.12 * (at - 1.35) / 2.2) * rng.uniform(0.6, 1.2)); at += rng.uniform(0.07, 0.24) * (1.5 - (at - 1.35) / 2.4)
    w = secs(0.6); put(m, 3.55, noise(0.6, 400, 3500) * np.sin(np.pi * np.clip(w / 0.6, 0, 1)) ** 2, 0.6); put(m, 3.74, load('zap', 0.6), 0.7); put(m, 3.74, load('thunder2', 1.25), 0.4)
    p = secs(2.92); near = (p / 2.92) ** 2.2  # the spell coming on: a warbling howl that swells as it nears
    put(m, 3.8, (np.sin(sweep(290 + 50 * near + 16 * np.sin(p * 21))) * 0.5 + np.sin(sweep(437 + 75 * near + 22 * np.sin(p * 17))) * 0.35 + noise(2.92, 700, 4200) * (0.6 + 0.4 * np.sin(p * 60)) * 0.7) * (0.25 + 0.75 * near) * env(p, 0.15, 0.04), 0.34)
    put(m, 6.7, load('zap', 0.5), 0.75); put(m, 6.7, load('icesmash2', 0.9), 0.45); put(m, 6.7, drum(1), 0.3); return m

m = {'starer': starer, 'witch': witch}[sys.argv[1]](); m = np.tanh(m * 1.15); m *= 0.9 / np.abs(m).max(); n = int(0.03 * SR); m[-n:] *= np.linspace(1, 0, n)
with wave.open(sys.argv[2], 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((m * 32767).astype('<i2').tobytes())
