"""Gap 1 spike (CPU, run in GitHub Actions): can Spleeter 4-stem split a song well and fast
enough to offer "mute the drums" in Band Coach?

Not part of npm test. .github/workflows/separation-spike.yml fetches the pinned models and the
pinned pipeline (STFT + ratio masks) and runs this. It answers, on a CPU only:
  1. speed: seconds to split a 3-minute stereo track into four parts;
  2. the null test: the four parts sum back to the mix;
  3. quality against a known answer: a mix built from known parts (drums, bass, keys), so the
     recovered drums and the "everything but drums" track are scored (SDR, dB) against the truth.
The mix is synthetic, so the quality numbers say "works on simple material", not "works on a
real band". A person listening to real songs is still the final check (hand-test 2b).
"""
import json
import sys
import time

import numpy as np

sys.path.insert(0, sys.argv[1])  # the pinned spleeter-4stems-onnx checkout
import separate4 as S4  # noqa: E402

SR = 44100
BPM = 100
rng = np.random.default_rng(1)


def env(n, tau):
    return np.exp(-np.arange(n) / (tau * SR))


def known_parts(seconds):
    n = int(seconds * SR)
    drums, bass, keys = np.zeros(n), np.zeros(n), np.zeros(n)
    beat = 60 / BPM
    roots = [55.0, 73.42, 65.41, 49.0]  # A1 D2 C2 G1
    t_beats = np.arange(0, seconds, beat / 2)
    for i, t in enumerate(t_beats):
        s0 = int(t * SR)
        on_beat = i % 2 == 0
        b = (i // 2) % 4
        if on_beat and b in (0, 2):  # kick
            m = int(0.25 * SR); tt = np.arange(m) / SR
            f = 45 + 60 * np.exp(-tt * 30)
            seg = 0.9 * np.sin(2 * np.pi * np.cumsum(f) / SR) * env(m, 0.08)
            drums[s0:s0 + m] += seg[: max(0, min(m, n - s0))]
        if on_beat and b in (1, 3):  # snare
            m = int(0.18 * SR)
            seg = (0.5 * rng.standard_normal(m) + 0.3 * np.sin(2 * np.pi * 190 * np.arange(m) / SR)) * env(m, 0.04)
            drums[s0:s0 + m] += seg[: max(0, min(m, n - s0))]
        m = int(0.05 * SR)  # hi-hat on every eighth
        hat = np.diff(rng.standard_normal(m + 1)) * 0.15 * env(m, 0.01)
        drums[s0:s0 + m] += hat[: max(0, min(m, n - s0))]
    bar = 4 * beat
    for k, t in enumerate(np.arange(0, seconds, beat)):  # bass, one note a beat
        s0 = int(t * SR); m = int(beat * 0.9 * SR); tt = np.arange(m) / SR
        f = roots[int(t // bar) % 4]
        seg = sum(np.sin(2 * np.pi * f * h * tt) / h for h in range(1, 6)) * 0.35 * env(m, 0.4)
        bass[s0:s0 + m] += seg[: max(0, min(m, n - s0))]
    for t in np.arange(0, seconds, bar):  # keys, a held chord a bar
        s0 = int(t * SR); m = int(bar * SR); tt = np.arange(m) / SR
        r = roots[int(t // bar) % 4] * 4
        seg = sum(np.sin(2 * np.pi * r * ratio * h * tt) / (h * h) for ratio in (1, 1.26, 1.5) for h in (1, 2, 3)) * 0.08 * env(m, 1.5)
        keys[s0:s0 + m] += seg[: max(0, min(m, n - s0))]
    st = lambda x, pan: np.stack([x * (1 - pan), x * (1 + pan)], axis=-1)
    return st(drums, 0.0), st(bass, -0.1), st(keys, 0.2)


def sdr(ref, est):
    return float(10 * np.log10(np.sum(ref ** 2) / (np.sum((ref - est) ** 2) + 1e-20)))


def main():
    out = {}
    drums, bass, keys = known_parts(180)
    mix = drums + bass + keys
    t0 = time.perf_counter()
    stems, infer = S4.separate4(mix, "average", quiet=True)
    wall = time.perf_counter() - t0
    total = sum(stems.values())
    out["seconds_of_audio"] = 180
    out["inference_s"] = round(infer, 2)
    out["total_s"] = round(wall, 2)
    out["null_test_db"] = round(float(10 * np.log10(np.mean((total - mix) ** 2) / np.mean(mix ** 2) + 1e-30)), 1)
    out["sdr_drums_db"] = round(sdr(drums, stems["drums"]), 2)
    out["sdr_minus_drums_db"] = round(sdr(bass + keys, mix - stems["drums"]), 2)
    # The floor: doing nothing ("minus drums" = the whole mix) scores this.
    out["sdr_minus_drums_if_nothing_removed_db"] = round(sdr(bass + keys, mix), 2)
    out["drums_left_in_minus_drums_db"] = round(float(10 * np.log10(np.sum((mix - stems["drums"] - bass - keys) ** 2) / np.sum(drums ** 2))), 1)
    import soundfile as sf
    sf.write("minus_drums_excerpt.wav", (mix - stems["drums"])[: 20 * SR], SR)
    sf.write("mix_excerpt.wav", mix[: 20 * SR], SR)
    print(json.dumps(out, indent=2))
    with open("spike-result.json", "w") as f:
        json.dump(out, f, indent=2)


if __name__ == "__main__":
    main()
