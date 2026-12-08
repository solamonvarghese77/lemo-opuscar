"""Mix: foley by material + ambience beds + narration + ducked score → out/mix.wav
Usage (from the library root): .venv/bin/python films/market-feeling/mix.py   (LIB may point at the library)"""
import os, sys, json, numpy as np, soundfile as sf, soxr
from scipy.ndimage import uniform_filter1d
HERE = os.path.dirname(os.path.abspath(__file__))
LIB = os.environ.get('LIB', os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(LIB, 'core', 'audio'))
from sfx import SR, t_, env_exp, bp, lp, hp, norm, add, compress, limit, brown

rng = np.random.default_rng(31)
E = json.load(open(os.path.join(HERE, 'events.json')))
DUR = E['dur']; N = int(DUR * SR)
fx = np.zeros((N, 2)); amb = np.zeros((N, 2)); vo = np.zeros((N, 2))
nz = lambda d: rng.standard_normal(len(t_(d)))
db = lambda x: 10 ** (x / 20)

def ui_click(v=1.0):   # a dry plastic UI click
    d = .05; tt = t_(d)
    return norm(hp(nz(d), 2500) * env_exp(d, .003) + np.sin(2 * np.pi * 1800 * tt) * env_exp(d, .006) * .6) * v
def card_thud(v=1.0):   # cardboard box landing: dull, no ring, no note
    d = .45; tt = t_(d)
    return norm(np.sin(2 * np.pi * 70 * tt * (1 - .3 * tt)) * env_exp(d, .07) + lp(nz(d), 700) * env_exp(d, .04) * .9 + bp(nz(d), 900, 2600) * env_exp(d, .012) * .3) * v
def card_flaps(v=1.0):   # four papery flaps folding open
    out = np.zeros(int(.7 * SR))
    for k in range(4):
        d = .12; x = bp(nz(d), 1200, 6000) * np.sin(np.pi * t_(d) / d) ** 2; s = int((.03 + k * .09) * SR); out[s:s + len(x)] += x * (1 - .15 * k)
    return norm(out) * v
def bubble_rise(d=.32, f0=170, f1=560):
    tt = t_(d); f = f0 * (f1 / f0) ** (tt / d)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * tt / d) ** 2 * (.6 + .4 * np.sin(2 * np.pi * 23 * tt))
def splash(d=.45, size=1.0):
    tt = t_(d); body = bp(nz(d), 700, 5200) * env_exp(d, .06 + .04 * size); drops = np.zeros(len(tt))
    for k in range(int(6 + 8 * size)):
        s = int(rng.uniform(.02, d * .85) * SR); f = rng.uniform(1400, 3600); dd = .035
        g = np.sin(2 * np.pi * f * t_(dd) * (1 + 1.5 * t_(dd) / dd)) * env_exp(dd, .008); drops[s:s + len(g)] += g[:len(drops) - s] * rng.uniform(.2, .6)
    return norm(body * .8 + drops * .5 + lp(nz(d), 400) * env_exp(d, .05) * .6 * size)
def wood_knock(f=620, d=.16, v=1.0):
    tt = t_(d)
    x = sum(a * np.sin(2 * np.pi * f * m * tt) * env_exp(d, tau) for m, a, tau in [(1, 1, .03), (2.7, .45, .014), (5.1, .2, .007)])
    x += hp(nz(d), 2000) * env_exp(d, .002) * .5 + np.sin(2 * np.pi * 110 * tt) * env_exp(d, .025) * .5
    return norm(x) * v
def canvas_thwap(v=1.0):   # striped awning landing: cloth snap
    d = .18; tt = t_(d)
    return norm(bp(nz(d), 400, 3000) * env_exp(d, .025) + np.sin(2 * np.pi * 160 * tt) * env_exp(d, .03) * .4) * v
def soft_pop(v=1.0):
    d = .16; tt = t_(d); f = 380 + 900 * tt / d
    return norm(np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(d, .035) + bp(nz(d), 3000, 8000) * env_exp(d, .03) * .35) * v
def whump(v=1.0):
    d = 1.0; tt = t_(d)
    return norm(np.sin(2 * np.pi * 60 * tt) * (1 - np.exp(-tt / .02)) * env_exp(d, .3) + lp(nz(d), 900) * env_exp(d, .08) * .4) * v
def footstep(v=1.0):
    d = .08; return norm(bp(nz(d), 300, 2500) * env_exp(d, .015)) * v
def bird(v=1.0):   # downward-gliding FM chirp
    d = rng.uniform(.12, .22); tt = t_(d); f = rng.uniform(3200, 4200) - 1400 * tt / d
    ph = 2 * np.pi * np.cumsum(f * (1 + .04 * np.sin(2 * np.pi * 60 * tt))) / SR
    return norm(np.sin(ph) * np.sin(np.pi * tt / d)) * v
def cricket(v=1.0):
    d = .22; tt = t_(d); return np.sin(2 * np.pi * 4600 * tt) * (np.sin(2 * np.pi * 34 * tt) > .2) * np.sin(np.pi * tt / d) * v

amb_on = {}
for e in E['ev']:
    t, ty, v = e['t'], e['type'], e.get('v', .7)
    pan = float(np.clip(rng.normal(0, .3), -.7, .7))
    if ty == 'click': add(fx, ui_click(), t, db(-16), .1)
    elif ty == 'thud': add(fx, card_thud(), t, db(-11), 0)
    elif ty == 'flaps': add(fx, card_flaps(), t, db(-22), 0)
    elif ty == 'plunk': add(fx, splash(.7, 1.3), t - .05, db(-18), -.3); add(fx, whump(), t, db(-26), -.2)
    elif ty == 'rise':
        n = e.get('n', 1); add(fx, bubble_rise(), t - .45, db(-31), pan); add(fx, splash(.5, .7 + .12 * n), t - .14, db(-21) * min(1.4, .8 + .15 * n), pan)
    elif ty == 'drop': add(fx, wood_knock(rng.uniform(420, 560)), t, db(-21), pan); add(fx, wood_knock(rng.uniform(420, 560)), t + .2, db(-32), pan)
    elif ty == 'awning': add(fx, canvas_thwap(), t, db(-25), pan)
    elif ty == 'pop': add(fx, soft_pop(), t, db(-29), pan)
    elif ty == 'lantern': add(fx, whump(), t, db(-30), pan)
    elif ty == 'hop': add(fx, footstep(1), t, db(-24), .1)
    elif ty == 'apple': add(fx, wood_knock(900, .1), t - .5, db(-34), 0)
    elif ty == 'step': add(fx, footstep(), t, db(-36), rng.uniform(-.3, .3))
    elif ty == 'amb': amb_on[e['what']] = (t, e['d'])

tt = t_(DUR)
def window(name, fade=1.0):
    a, d = amb_on[name]; return np.clip((tt - a) / fade, 0, 1) * np.clip((a + d - tt) / fade, 0, 1)
# the online room: electric hum + flat room tone, cut dead at the turn
a, d = amb_on['hum']
hum = (np.sin(2 * np.pi * 60 * tt) + .5 * np.sin(2 * np.pi * 120 * tt) + .2 * np.sin(2 * np.pi * 180 * tt)) * db(-36) + lp(brown(DUR), 300) / 4 * db(-38)
hum *= np.clip((a + d - tt) / .08, 0, 1) * np.clip(tt / .3, 0, 1)
amb += np.stack([hum, hum], 1)
# waves
w = norm(lp(brown(DUR), 650)); w2 = norm(lp(brown(DUR), 650))
swell = .6 + .4 * np.sin(2 * np.pi * tt / 6.3) * np.sin(2 * np.pi * tt / 9.1 + 1)
ww = window('waves', 1.5) * np.interp(tt, [0, 20, 32, 40, DUR], [1, .55, .5, .8, .9])
amb[:, 0] += w * swell * ww * db(-23); amb[:, 1] += w2 * swell[::-1] * ww * db(-23)
# market murmur: band-passed noise shaped by slow random syllable envelopes (no words)
mm = np.zeros(N)
for k in range(9):
    x = bp(rng.standard_normal(N), rng.uniform(250, 450), rng.uniform(1200, 2200))
    env = uniform_filter1d(np.abs(rng.standard_normal(N // 2400 + 1)), 3).repeat(2400)[:N]
    mm += x * env ** 2
mm = norm(mm) * window('murmur', 1.5) * np.interp(tt, [0, 32.5, 33.5, 39, 41, DUR], [1, 1, .5, .5, .8, .6])
amb[:, 0] += mm * db(-29); amb[:, 1] += np.roll(mm, 900) * db(-29)
a, d = amb_on['birds']
for s in np.arange(a, a + d, .9):
    if rng.random() < .55: add(amb, bird(1), s + rng.uniform(0, .4), db(-36), rng.uniform(-.8, .8))
a, d = amb_on['crickets']
for s in np.arange(a + 1, DUR - .4, .31):
    if rng.random() < .7: add(amb, cricket(1), s + rng.uniform(0, .1), db(-44) * min(1, (s - a) / 3), rng.choice([-.6, .5]))

# narration
vox_on = np.zeros(N)
for e in E['ev']:
    if e['type'] != 'vo': continue
    y, sr = sf.read(os.path.join(HERE, 'voices', e['id'] + '.wav'))
    if y.ndim > 1: y = y.mean(1)
    y = soxr.resample(y, sr, SR); y = hp(y, 90); y = norm(compress(norm(y), .3, 3.0), .5)
    add(vo, y, e['t'], db(-.5), 0)
    i0, i1 = int(e['t'] * SR), int((e['t'] + len(y) / SR) * SR); vox_on[max(0, i0 - int(.15 * SR)):i1 + int(.25 * SR)] = 1

m, msr = sf.read(os.path.join(HERE, 'music', 'score.wav'), always_2d=True)
m = m[:N] if len(m) >= N else np.pad(m, ((0, N - len(m)), (0, 0)))
duck = 1 - (1 - db(-9)) * np.clip(uniform_filter1d(vox_on, int(.25 * SR)), 0, 1)
m = m + np.stack([hp(m[:, c], 3000) for c in range(2)], 1) * .4
mus = m * duck[:, None] * db(-5)
# hush before the turn: only the hum remains, and it is cut at the downbeat
mix = vo + fx + amb + mus
for c in range(2): mix[:, c] = limit(mix[:, c], .95)
os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
sf.write(os.path.join(HERE, 'out', 'mix.wav'), mix.astype(np.float32), SR)
def rms(x): return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-12)
on = vox_on > 0
print('mix.wav peak', round(20 * np.log10(np.abs(mix).max()), 2), 'dB | vo', round(rms(vo[on]), 1), 'music under vo', round(rms(mus[on]), 1), 'music', round(rms(mus), 1), 'fx', round(rms(fx), 1), 'amb', round(rms(amb), 1))
