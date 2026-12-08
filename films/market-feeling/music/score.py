#!/usr/bin/env python
"""The Market Feeling: event-driven score. Every growth event in ../events.json carries a MIDI note and is
played at its exact time; underneath, a pad, a marimba ostinato, bass and light percussion follow the cue map
(TREATMENT.md §6). No music in the online cold open; digital zero at 7.0–7.5 s. G major, 96 BPM.
Writes score.wav (48 kHz stereo)."""
import json, os, sys
import numpy as np, soundfile as sf
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import synth as S
from synth import SR, m2f, marimba, kalimba, woodblock, bell, glass, sub_sine, bloom_swell, shaker, kick, pad_note, reverb, lp, hp

E = json.load(open(os.path.join(HERE, '..', 'events.json')))
DUR = E['dur']; N = int(DUR * SR)
BEAT, BAR = .625, 2.5
CHORDS = ['Em', 'Em', 'Em', 'G', 'G', 'C', 'D', 'G', 'G', 'Em', 'C', 'D', 'G', 'C', 'G', 'D', 'C', 'D', 'G', 'G']
TRI = {'G': (55, 59, 62), 'Em': (52, 55, 59), 'C': (48, 52, 55), 'D': (50, 54, 57)}
PAD = {'G': (55, 59, 62, 67), 'Em': (55, 59, 64, 67), 'C': (55, 60, 64, 67), 'D': (54, 57, 62, 66)}
ROOT = {'G': 43, 'Em': 40, 'C': 48, 'D': 50}
dry = np.zeros((2, N)); send = np.zeros((2, N))

def place(sig, t, g=1.0, pan=0.0, rv=.25):
    i0 = int(round(t * SR))
    if sig.ndim == 1:
        th = (np.clip(pan, -1, 1) + 1) * np.pi / 4; st = np.array([[np.cos(th)], [np.sin(th)]]) * np.sqrt(2) * sig[None, :]
    else: st = sig
    n = min(st.shape[1], N - i0)
    if n <= 0 or i0 < 0: return
    dry[:, i0:i0 + n] += st[:, :n] * g; send[:, i0:i0 + n] += st[:, :n] * g * rv

def mx(*xs):
    n = max(len(x) for x in xs); o = np.zeros(n)
    for x in xs: o[:len(x)] += x
    return o

rng = np.random.default_rng(5)
# —— event-driven voice: the picture writes the tune ——
for e in E['ev']:
    t, ty, v, m = e['t'], e['type'], e.get('v', .7), e.get('note')
    pan = float(np.clip(rng.normal(0, .35), -.7, .7))
    if ty == 'rise': place(marimba(m, v), t, .55, pan)
    elif ty == 'drop': place(mx(woodblock(m + 12, v) * .5, marimba(m, v) * .8), t, .5, pan)
    elif ty == 'awning': place(kalimba(m, v), t, .5, pan)
    elif ty == 'pop': place(kalimba(m, v, bright=1.2) if not e.get('who') else mx(glass(m, v * .9), kalimba(m, v * .5)), t, .45, pan)
    elif ty == 'sparkle': place(glass(m, v), t, .5, pan, .4)
    elif ty == 'lantern': place(mx(bell(m, v * .5, decay=.6), kalimba(m - 12, v * .6)), t, .45, pan, .45)
    elif ty == 'apple': place(mx(glass(m, .7), kalimba(m - 12, .7)), t, .6, 0, .4)
    elif ty == 'hop': place(woodblock(m, v), t, .5, .1)
    elif ty == 'bell':
        place(bell(m, v, decay=1.2, warm=.5 if e.get('last') else 0), t, .6, 0, .5)
        place(bloom_swell(m - 24, .25, 4.0), t, .7, 0, .6)

# —— pad: from the turn to the end ——
for b in range(3, 20):
    t0 = b * BAR; ch = CHORDS[b]; lvl = .05 if b < 5 else .075 if b < 13 else .06 if b < 16 else .07
    for k, m in enumerate(PAD[ch]):
        place(lp(pad_note(m, BAR - .1 if b < 19 else BAR + 1.0, att=.6 if b == 3 else .25, rel=.8), 1800), t0, lvl, 0, .5)
# —— bass ——
for b in list(range(5, 13)) + list(range(16, 20)):
    ch = CHORDS[b]; place(mx(sub_sine(ROOT[ch], .35, 2.4, tau=1.0), .25 * sub_sine(ROOT[ch] + 12, .3, 1.5, tau=.6)), b * BAR, .6, 0, .05)
# —— marimba ostinato (15–32.5), thinned to one kalimba voice (32.5–40) ——
pat = [0, 1, 2, 1, 3, 2, 1, 2]
for b in range(6, 13):
    tri = TRI[CHORDS[b]]; notes = [tri[0] + 12, tri[1] + 12, tri[2] + 12, tri[0] + 24]
    for i in range(8):
        if b == 6 and i % 2: continue   # halves → eighths: density grows
        place(marimba(notes[pat[i]], .35 if i % 2 else .45, tau_scale=.7), b * BAR + i * BEAT / 2, .32, -.3 + .6 * (i % 2), .2)
for b in range(13, 16):
    tri = TRI[CHORDS[b]]
    for i in range(4): place(kalimba(tri[i % 3] + 12 if i != 3 else tri[0] + 24, .4), b * BAR + i * BEAT, .3, .25, .35)
# —— percussion: the people section ——
for b in range(8, 13):
    for i in range(8):
        place(shaker(.22 if i % 2 else .14), b * BAR + i * BEAT / 2, .5, .4, .1)
    for i in (0, 2): place(lp(kick(.5), 900), b * BAR + i * BEAT, .45, 0, 0)
# —— ending: G major chord, resolved under the title ——
for m in (55, 59, 62, 67, 71): place(marimba(m, .4, tau_scale=1.8), 45.0, .35, 0, .5)

out = dry + reverb(send) * .8
out = hp(out, 35)
# digital zero before the turn (and nothing at all in the cold open)
out[:, int(7.0 * SR):int(7.5 * SR)] = 0
out[:, :int(7.0 * SR)] = 0
pk = np.abs(out).max(); out *= 10 ** (-3 / 20) / pk
sf.write(os.path.join(HERE, 'score.wav'), out.T.astype(np.float32), SR, subtype='PCM_24')
print('score.wav', out.shape, DUR)
