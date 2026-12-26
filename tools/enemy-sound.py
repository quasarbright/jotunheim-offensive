# First-draft sounds for the two clips tools/enemy-shot.cjs films (starer-stare and witch-cast, both from their start): python3 tools/enemy-sound.py starer|witch out.wav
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

def glass(f, d, soft=0.004):  # a struck splinter of ice: partials that don't line up, the high ones gone first
    t = secs(d); return sum(np.sin(2 * np.pi * f * r * t + r) * np.exp(-t * (3.2 + 1.7 * i) * 1.6 / d) * g for i, (r, g) in enumerate(((1, 1), (2.32, 0.55), (4.25, 0.35), (6.63, 0.2)))) * np.clip(t / soft, 0, 1)
def witch():  # she spins in from 0.15 to 1.65, gathers from 1.7, throws at 3.45, the star is on the hero at 6.3 and is struck back in slow motion, and hits her at 7.65
    d = 8.6; m = np.zeros(int(d * SR)); put(m, 0, wind(d, 2), 0.12); notes = (1175, 1397, 1568, 1865, 2093, 2349)
    s = secs(1.6); u = s / 1.6; turn = sweep(5.4 * (1 - u) ** 1.2 / 2 + 0.4); put(m, 0.1, noise(1.6, 350, 2600) * (0.55 + 0.45 * np.sin(turn * 2)) * np.sin(np.pi * u) ** 0.8, 0.42)  # a whirl of snow, slowing as she stops
    for i in range(13): put(m, 0.2 + 1.35 * (i / 13) ** 1.2, glass(notes[(i * 4) % 6] * (1 + 0.5 * (i % 2)), 0.5), 0.035 + 0.02 * rng.random())
    c = secs(1.75); v = c / 1.75; put(m, 1.7, sum(np.sin(sweep(f * (1 + 0.05 * v) + 0.8 * np.sin(c * (3 + i)))) / (i + 1) for i, f in enumerate((147, 220, 349, 523))) * v ** 1.3 * np.clip((1.75 - c) / 0.06, 0, 1), 0.10)
    for i in range(11): put(m, 1.75 + 1.5 * (i / 11) ** 0.8, glass(notes[i % 6] * (1 + i / 22), 0.45), 0.03 + 0.05 * i / 11)
    put(m, 1.8, load('icecrack', 1.5), 0.13); put(m, 2.6, load('icecrack', 1.9), 0.17)
    w = secs(0.55); put(m, 3.25, noise(0.55, 500, 4500) * np.sin(np.pi * np.clip(w / 0.55, 0, 1)) ** 2, 0.55); put(m, 3.45, load('icesmash2', 1.5), 0.32); put(m, 3.45, glass(880, 1.2), 0.16)
    n = 2.85; p = secs(n); near = p / n; f = 330 + 420 * near ** 1.5; whirl = 0.6 + 0.4 * np.sin(sweep(9 + 16 * near))  # it whirs faster and higher the longer it hunts
    put(m, 3.45, (np.sin(sweep(f)) * 0.34 + np.sin(sweep(f * 2.32)) * 0.16 + noise(n, 1400, 7000) * 0.75) * whirl * (0.12 + 0.88 * near ** 2) * env(p, 0.1, 0.02), 0.42)
    put(m, 6.3, load('icesmash', 1.25), 0.6); put(m, 6.3, drum(1), 0.42); put(m, 6.3, glass(1568, 1.4), 0.3); put(m, 6.3, glass(2349, 1.1), 0.16)  # struck: one clean hit
    b = secs(1.04); y = b / 1.04; put(m, 6.6, (noise(1.04, 900, 7000) * 0.8 + np.sin(sweep(1150 - 420 * y)) * 0.3) * (0.3 + 0.7 * np.abs(1 - 2 * y)) * env(b, 0.05, 0.02), 0.42)
    put(m, 7.65, load('icesmash', 0.85), 0.75); put(m, 7.65, load('icesmash2', 0.7), 0.5); put(m, 7.67, load('icefall', 1.0), 0.4); put(m, 7.65, drum(1), 0.4)
    for i in range(12): put(m, 7.68 + 0.8 * rng.random(), glass(notes[i % 6] * 1.5, 0.6), 0.045)
    return m

m = {'starer': starer, 'witch': witch}[sys.argv[1]](); m = np.tanh(m * 1.15); m *= 0.9 / np.abs(m).max(); n = int(0.03 * SR); m[-n:] *= np.linspace(1, 0, n)
with wave.open(sys.argv[2], 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((m * 32767).astype('<i2').tobytes())
