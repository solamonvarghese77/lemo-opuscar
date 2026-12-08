"""Synth voices (modal marimba, kalimba, bell, woodblock, glass, pad, shaker, kick), adapted from the lowpoly-island demo score."""
import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt, fftconvolve
SR = 48000
RNG = np.random.default_rng(20261208)
N = 0
def m2f(m):
    return 440.0 * 2.0 ** ((m - 69) / 12.0)


# ---------------------------------------------------------------- DSP helpers
def lp(x, fc, order=2, zero_phase=False):
    sos = butter(order, fc, "lowpass", fs=SR, output="sos")
    return sosfiltfilt(sos, x, axis=-1) if zero_phase else sosfilt(sos, x, axis=-1)


def hp(x, fc, order=2, zero_phase=False):
    sos = butter(order, fc, "highpass", fs=SR, output="sos")
    return sosfiltfilt(sos, x, axis=-1) if zero_phase else sosfilt(sos, x, axis=-1)


def bp(x, f1, f2, order=2, zero_phase=False):
    sos = butter(order, [f1, f2], "bandpass", fs=SR, output="sos")
    return sosfiltfilt(sos, x, axis=-1) if zero_phase else sosfilt(sos, x, axis=-1)


def tarr(dur):
    return np.arange(int(dur * SR)) / SR


def auto(points, n=N):
    """Piecewise-linear automation from [(t, value), ...]."""
    ts = np.array([p[0] for p in points]) * SR
    vs = np.array([p[1] for p in points], dtype=float)
    return np.interp(np.arange(n), ts, vs)


def soft_attack(t, att):
    return 1.0 - np.exp(-t / max(att, 1e-5))


def partial_gain(fr):
    """Tame partials above ~6 kHz (no harsh highs) and drop those near Nyquist."""
    if fr > SR * 0.45:
        return 0.0
    return 1.0 if fr < 6000 else (6000.0 / fr) ** 1.6


def noise_burst(dur, f1, f2, tau, seed_amp=1.0):
    t = tarr(dur)
    nz = RNG.standard_normal(len(t))
    nz = bp(nz, f1, min(f2, SR * 0.45))
    return nz * np.exp(-t / tau) * soft_attack(t, 0.0004) * seed_amp


def modal(f, ratios, amps, taus, dur, att=0.002, beat=0.0):
    t = tarr(dur)
    y = np.zeros_like(t)
    for r, a, tau in zip(ratios, amps, taus):
        fr = f * r
        g = partial_gain(fr) * a
        if g <= 0:
            continue
        ph = RNG.uniform(0, 2 * np.pi) * 0  # zero phase: deterministic, clean sine onset
        env = np.exp(-t / tau)
        if beat > 0:
            y += 0.5 * g * env * (np.sin(2 * np.pi * (fr - beat) * t + ph) +
                                  np.sin(2 * np.pi * (fr + beat) * t + ph))
        else:
            y += g * env * np.sin(2 * np.pi * fr * t + ph)
    return y * soft_attack(t, att)


# ---------------------------------------------------------------- instruments
def kalimba(m, v=0.7, tail=1.0, bright=1.0):
    f = m2f(m)
    tau0 = np.clip(1.5 * (440.0 / f) ** 0.35, 0.5, 2.4) * tail
    b = (0.55 + 0.6 * v) * bright
    dur = min(6 * tau0, 9.0)
    y = modal(f, [1.0, 5.4, 12.6], [1.0, 0.26 * b, 0.07 * b], [tau0, 0.16, 0.045], dur, att=0.0018)
    # tiny warm doubling of the tine (slow beating)
    t = tarr(dur)
    y += 0.12 * np.sin(2 * np.pi * f * 1.0012 * t) * np.exp(-t / (tau0 * 0.8)) * soft_attack(t, 0.004)
    # soft attack click
    c = noise_burst(0.012, 1800, 5200, 0.0025, 0.08 * b)
    y[:len(c)] += c
    return y * (v ** 1.1)


def marimba(m, v=0.7, tau_scale=1.0, bright=1.0):
    f = m2f(m)
    tau0 = np.clip(0.55 * (440.0 / f) ** 0.5, 0.22, 1.6) * tau_scale
    b = (0.5 + 0.7 * v) * bright
    dur = min(6 * tau0, 8.0)
    y = modal(f, [1.0, 3.9, 9.2, 2.0], [1.0, 0.38 * b, 0.10 * b, 0.05],
              [tau0, tau0 * 0.16, 0.022, tau0 * 0.5], dur,
              att=0.0022 if f > 200 else 0.0035)
    # soft mallet thump
    c = noise_burst(0.02, 150, 1600, 0.004, 0.06 * b)
    y[:len(c)] += c
    return y * (v ** 1.1)


def woodblock(m, v=0.7):
    f = m2f(m)
    y = modal(f, [1.0, 2.61, 4.3, 6.9], [1.0, 0.5, 0.45, 0.15], [0.055, 0.03, 0.02, 0.01],
              0.35, att=0.0006)
    c = noise_burst(0.02, 1200, 4000, 0.003, 0.25)
    y[:len(c)] += c
    return y * v


BELL_R = [0.56, 0.92, 1.19, 1.71, 2.0, 2.74, 3.0, 3.76, 4.07]
BELL_A = [0.30, 0.16, 0.26, 0.10, 1.00, 0.22, 0.42, 0.12, 0.28]
BELL_T = [7.0, 4.5, 3.6, 2.2, 3.2, 1.5, 1.8, 0.85, 1.0]


def bell(m, v=0.8, decay=1.0, warm=0.0):
    f = m2f(m)
    taus = [x * decay for x in BELL_T]
    amps = list(BELL_A)
    amps[0] *= (1 + warm)       # hum
    amps[2] *= (1 + 0.5 * warm)
    dur = min(max(taus) * 1.3, 9.5)
    y = modal(f, BELL_R, amps, taus, dur, att=0.0012, beat=0.35)
    c = noise_burst(0.02, 2500, 9000, 0.002, 0.10)
    y[:len(c)] += c
    return y * v


def glass(m, v=0.5, dur=1.6):
    f = m2f(m)
    y = modal(f, [1.0, 2.76, 5.4], [1.0, 0.3, 0.08], [0.55, 0.2, 0.06], dur, att=0.0008)
    return y * v


def sub_sine(m, v=0.5, dur=2.5, att=0.02, tau=1.2):
    t = tarr(dur)
    return v * np.sin(2 * np.pi * m2f(m) * t) * np.exp(-t / tau) * soft_attack(t, att)


def bloom_swell(m, v=0.2, dur=2.5):
    """Short soft sine-cluster swell (fifth + octave) — the 'bloom' of big events."""
    t = tarr(dur)
    env = (1 - np.exp(-t / 0.18)) * np.exp(-t / 0.9)
    y = sum(a * np.sin(2 * np.pi * m2f(m + k) * t) for k, a in ((12, 1.0), (19, 0.6), (24, 0.35)))
    return v * env * y


_SHAKER_BUF = None


def shaker(v=0.3):
    global _SHAKER_BUF
    if _SHAKER_BUF is None:
        _SHAKER_BUF = bp(RNG.standard_normal(SR * 2), 3800, 8200, order=2)
    n = int(0.09 * SR)
    o = int(RNG.integers(0, len(_SHAKER_BUF) - n))
    t = np.arange(n) / SR
    env = soft_attack(t, 0.006) * np.exp(-t / 0.028)
    return _SHAKER_BUF[o:o + n] * env * v


def kick(v=0.5):
    t = tarr(0.7)
    f = 55 + 55 * np.exp(-t / 0.025)
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = np.sin(ph) * np.exp(-t / 0.22) * soft_attack(t, 0.002)
    return y * v


def noise_swell(dur=2.5, v=0.05):
    """Soft 'air' after the ignite hit: decays, never builds into the silence."""
    t = tarr(dur)
    nz = bp(RNG.standard_normal(len(t)), 2500, 7000)
    env = soft_attack(t, 0.12) * np.exp(-t / 0.7)
    return nz * env * v


def polyblep_saw(freq):
    dt = freq / SR
    ph = np.cumsum(dt) % 1.0
    y = 2 * ph - 1
    m1 = ph < dt
    x = ph[m1] / dt[m1]
    y[m1] -= x + x - x * x - 1
    m2 = ph > 1 - dt
    x = (ph[m2] - 1) / dt[m2]
    y[m2] -= x * x + x + x + 1
    return y


def pad_note(m, dur, att=0.5, rel=1.0):
    n = int((dur + rel) * SR)
    t = np.arange(n) / SR
    env = np.ones(n)
    a = t < att
    env[a] = 0.5 - 0.5 * np.cos(np.pi * t[a] / att)
    r = t > dur
    env[r] = 0.5 + 0.5 * np.cos(np.pi * np.minimum((t[r] - dur) / rel, 1.0))
    f = m2f(m)
    out = np.zeros((2, n))
    dets = [(-8.0, 0.0, 7.0), (-6.0, 1.5, 9.0)]
    for ch in range(2):
        for d in dets[ch]:
            rate = RNG.uniform(0.12, 0.33)
            lfo = 3.0 * np.sin(2 * np.pi * rate * t + RNG.uniform(0, 6.28))
            fr = f * 2 ** ((d + lfo) / 1200.0)
            out[ch] += polyblep_saw(fr)
    return out * env / 3.0


def make_ir(rt=1.8, length=2.6):
    n = int(length * SR)
    t = np.arange(n) / SR
    rng = np.random.default_rng(7)
    ir = np.zeros((2, n))
    pre = int(0.014 * SR)
    for ch in range(2):
        nz = rng.standard_normal(n)
        lo = lp(nz, 2600, order=2)
        hi = nz - lo
        e = lo * np.exp(-6.91 * t / rt) + 0.45 * hi * np.exp(-6.91 * t / (rt * 0.4))
        e *= soft_attack(t, 0.012)
        ir[ch, pre:] = e[:n - pre]
        # a few early reflections
        for k in range(6):
            d = int(rng.uniform(0.006, 0.045) * SR)
            ir[ch, d] += rng.uniform(0.2, 0.5) * (1 if rng.random() > 0.5 else -1)
    ir /= np.sqrt((ir ** 2).sum(axis=1, keepdims=True))
    return ir


IR = make_ir()


def reverb(x):
    out = np.zeros_like(x)
    for ch in range(2):
        out[ch] = fftconvolve(x[ch], IR[ch])[:x.shape[1]]
    out = hp(out, 170, order=2)
    out = lp(out, 7500, order=2)
    return out

