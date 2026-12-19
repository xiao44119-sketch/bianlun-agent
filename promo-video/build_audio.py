#!/usr/bin/env python3
"""
辩论 Agent · BIANLUN IC — 75 秒巫师暗黑金融高级风宣传片音频母版合成器
产出：
  1. vo_master.wav      (48kHz 立体声深沉纪录片旁白 — edge-tts zh-CN-YunjianNeural)
  2. bgm_sfx.wav        (48kHz 暗黑金融大提琴低音铺底 + 极简钢琴脉冲 + 帧精确法槌/交锋/风控红章重击音效)
  3. audio_master.wav   (广播级侧链闪避混音母版，可直接与无声纯净画面封装成提交成片)
  4. timeline.json      (8 幕精确起止时间轴，驱动 index.html window.renderFrame(t))
  5. subtitles.srt / subtitles.json (严格同步的外挂/剪映字幕轨，严守母版画面零硬字幕规范)
"""

import asyncio
import json
import math
import os
import subprocess
import wave
from pathlib import Path

import edge_tts
import numpy as np

OUT_DIR = Path("/Users/mlx/.gemini/antigravity/scratch/bianlun-agent/promo-video")
CLIPS_DIR = OUT_DIR / "audio_clips"
OUT_DIR.mkdir(parents=True, exist_ok=True)
CLIPS_DIR.mkdir(parents=True, exist_ok=True)

SR = 48000
VOICE = "zh-CN-YunjianNeural"  # 深沉沉稳男声，贴合巫师财经纪录片质感
RATE = "+6%"

# 8 幕紧凑高密度脚本（总时长目标 ~74-78 秒，专打 HackFlows 评委与真实投资者痛点）
SCENES = [
    {
        "id": "s1_pain",
        "title": "情绪的代价",
        "en": "THE COST OF EMOTIONAL TRADING",
        "pause_after": 0.45,
        "lines": [
            "每一笔亏损的交易，往往不是输在看不懂财报，而是输在开盘前那五分钟的情绪失控。",
            "当你重仓被套，心里只剩三个问题：明天该割肉、硬扛，还是补仓摊平？",
        ],
    },
    {
        "id": "s2_flaw",
        "title": "告别假数据空转",
        "en": "END THE FAKE-DATA TOKEN BURN",
        "pause_after": 0.45,
        "lines": [
            "市面上很多多智能体投研工具，让十几个角色围着一条假波形车轱辘吵架。",
            "一轮跑完烧掉十二次调用，等上二十秒，却给不出一句能落地的仓位答案。",
        ],
    },
    {
        "id": "s3_crest",
        "title": "辩论 Agent · BIANLUN IC",
        "en": "HUANGLIAN DEBATE × PRIVATE INVESTMENT COMMITTEE",
        "pause_after": 0.55,
        "lines": [
            "受青岛胶东黄联辩论赛制启发，我们重构了辩论 Agent——你的五秒私人投委会。",
            "立论、交锋、风控、落槌，把华尔街投委会的决策纪律，装进每个普通人的浏览器。",
        ],
    },
    {
        "id": "s4_quant",
        "title": "零 Token 时序预检",
        "en": "ZERO-TOKEN QUANT & TEMPORAL ANALOG ENGINE",
        "pause_after": 0.45,
        "lines": [
            "上传券商持仓截图，或三秒录入你的真实成本、仓位与止损容忍度。",
            "还没花一颗 Token，纯代码引擎先跑完四十五日走势、凯利安全仓位上限，与历史同形态 T加五、T加二十时序胜率。",
        ],
    },
    {
        "id": "s5_arena",
        "title": "五步异构当庭交锋",
        "en": "5-STEP HETEROGENEOUS DEBATE ARENA",
        "pause_after": 0.45,
        "lines": [
            "敲槌开庭。我们将冗余的十二步压缩为五步高密度异构交锋，立省百分之五十八的 Token 开销。",
            "多头进攻手与空头拆台手并行亮底牌，随后一轮交叉质询直撞唯一核心分歧，多空天平实时摇摆。",
        ],
    },
    {
        "id": "s6_veto",
        "title": "首席风控一票否决",
        "en": "HARD-CODED RISK VETO GUARDRAILS",
        "pause_after": 0.55,
        "lines": [
            "但真正决定生死的，不是谁吵得更凶，而是谁敢踩下刹车。",
            "一旦你的实持仓位超出凯利上限，或浮亏击穿个人止损线，硬代码护栏瞬间砸下红色风控强刹印章，禁止盲目加仓。",
        ],
    },
    {
        "id": "s7_card",
        "title": "明日开盘行动卡",
        "en": "TOMORROW OPENING ACTION CARD",
        "pause_after": 0.50,
        "lines": [
            "主席落槌定音：直接生成包含关注区间、硬止损价、仓位上限，与三情景推演矩阵的明日开盘行动卡。",
            "无缝接入 TokenPay 按次微支付结算，并支持一键导出高清卡片与个人 Agent 交接包。",
        ],
    },
    {
        "id": "s8_finale",
        "title": "敬畏每一次下注",
        "en": "RESPECT EVERY SINGLE BET",
        "pause_after": 1.40,
        "lines": [
            "辩论 Agent 不替你喊单，只帮你在扣动扳机前，看清每一次下注的真实代价。",
        ],
    },
]


def ffprobe_duration(path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        text=True,
    ).strip()
    return float(out)


def read_wav_mono(path: Path) -> np.ndarray:
    with wave.open(str(path), "rb") as wf:
        frames = wf.readframes(wf.getnframes())
        arr = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
        if wf.getnchannels() == 2:
            arr = arr.reshape(-1, 2).mean(axis=1)
        return arr


def write_wav_stereo(path: Path, left: np.ndarray, right: np.ndarray):
    n = min(len(left), len(right))
    interleaved = np.empty(n * 2, dtype=np.float32)
    interleaved[0::2] = np.clip(left[:n], -0.98, 0.98)
    interleaved[1::2] = np.clip(right[:n], -0.98, 0.98)
    pcm = (interleaved * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


async def synth_all_clips():
    tasks = []
    for si, sc in enumerate(SCENES):
        for li, text in enumerate(sc["lines"]):
            mp3_path = CLIPS_DIR / f"clip_{si}_{li}.mp3"
            wav_path = CLIPS_DIR / f"clip_{si}_{li}.wav"
            tasks.append((si, li, text, mp3_path, wav_path))

    for si, li, text, mp3_path, wav_path in tasks:
        if not wav_path.exists():
            last_err = None
            for attempt in range(4):
                try:
                    proxy = None if attempt % 2 == 0 else (os.environ.get("HTTPS_PROXY") or "http://127.0.0.1:7897")
                    comm = edge_tts.Communicate(text, VOICE, rate=RATE, proxy=proxy)
                    await comm.save(str(mp3_path))
                    last_err = None
                    break
                except Exception as e:
                    last_err = e
                    await asyncio.sleep(1.2)
            if last_err is not None:
                raise last_err
            # 转 48kHz 单声道并裁掉首尾多余静音（保留极自然呼吸）
            subprocess.check_call(
                [
                    "ffmpeg",
                    "-y",
                    "-hide_banner",
                    "-loglevel",
                    "error",
                    "-i",
                    str(mp3_path),
                    "-af",
                    "silenceremove=start_periods=1:start_silence=0.05:start_threshold=-46dB,"
                    "areverse,silenceremove=start_periods=1:start_silence=0.06:start_threshold=-46dB,areverse,"
                    "highpass=f=75,acompressor=threshold=-16dB:ratio=2.8:attack=8:release=110",
                    "-ar",
                    str(SR),
                    "-ac",
                    "1",
                    str(wav_path),
                ]
            )
    return tasks


def add_sfx(buf_l: np.ndarray, buf_r: np.ndarray, t0: float, sig: np.ndarray, pan: float = 0.0, gain: float = 1.0):
    i0 = int(t0 * SR)
    i1 = min(len(buf_l), i0 + len(sig))
    if i0 >= len(buf_l) or i1 <= i0:
        return
    seg = sig[: i1 - i0] * gain
    gl = math.sqrt(0.5 * (1.0 - pan))
    gr = math.sqrt(0.5 * (1.0 + pan))
    buf_l[i0:i1] += seg * gl
    buf_r[i0:i1] += seg * gr


def synth_gavel_double() -> np.ndarray:
    n = int(0.65 * SR)
    out = np.zeros(n, dtype=np.float32)
    for offset, amp, f0 in [(0.0, 0.72, 152.0), (0.17, 0.92, 168.0)]:
        i0 = int(offset * SR)
        ln = int(0.32 * SR)
        t = np.arange(ln, dtype=np.float32) / SR
        freq = f0 * np.exp(-t * 14.0) + 46.0
        phase = np.cumsum(2.0 * np.pi * freq / SR)
        wood = np.sin(phase) * np.exp(-t * 16.0)
        brass = (0.28 * np.sin(2 * np.pi * 525 * t) + 0.16 * np.sin(2 * np.pi * 786 * t)) * np.exp(-t * 12.0)
        click = np.random.default_rng(42).normal(0, 0.18, ln).astype(np.float32) * np.exp(-t * 95.0)
        sig = (wood + brass + click) * amp
        out[i0 : i0 + ln] += sig
    return out


def synth_veto_slam() -> np.ndarray:
    ln = int(1.1 * SR)
    t = np.arange(ln, dtype=np.float32) / SR
    # 深度电影低音重锤冲击 + 机构警示金属双音
    sub_f = 96.0 * np.exp(-t * 7.0) + 32.0
    sub = np.sin(np.cumsum(2 * np.pi * sub_f / SR)) * np.exp(-t * 3.8) * 0.95
    noise = np.random.default_rng(7).normal(0, 0.35, ln).astype(np.float32) * np.exp(-t * 28.0)
    warn1 = np.sin(2 * np.pi * 311.13 * t) * np.exp(-t * 7.5) * 0.22
    t2 = np.maximum(0.0, t - 0.13)
    warn2 = np.where(t >= 0.13, np.sin(2 * np.pi * 233.08 * t2) * np.exp(-t2 * 6.5) * 0.25, 0.0)
    return (sub + noise + warn1 + warn2).astype(np.float32)


def synth_whoosh(dur: float = 0.55) -> np.ndarray:
    ln = int(dur * SR)
    t = np.arange(ln, dtype=np.float32) / SR
    env = np.sin(np.pi * t / dur) ** 1.8
    rng = np.random.default_rng(19)
    raw = rng.normal(0, 1.0, ln).astype(np.float32)
    # 简易移动平均低通滤波模拟空气滑切质感
    kernel = np.ones(48, dtype=np.float32) / 48.0
    smooth = np.convolve(raw, kernel, mode="same")
    tone = np.sin(2 * np.pi * (160 + 260 * (t / dur)) * t) * 0.12
    return ((smooth * 0.65 + tone) * env * 0.42).astype(np.float32)


def synth_chime(freqs, dur: float = 0.75) -> np.ndarray:
    ln = int(dur * SR)
    out = np.zeros(ln, dtype=np.float32)
    for idx, f in enumerate(freqs):
        i0 = int(idx * 0.075 * SR)
        rem = ln - i0
        if rem <= 0:
            continue
        t = np.arange(rem, dtype=np.float32) / SR
        sig = (np.sin(2 * np.pi * f * t) + 0.22 * np.sin(2 * np.pi * f * 2 * t)) * np.exp(-t * 4.5) * 0.32
        out[i0:] += sig
    return out


def synth_dark_finance_score(total_dur: float, scenes_meta: list) -> tuple[np.ndarray, np.ndarray]:
    """合成 48kHz 巫师暗黑金融高级风配乐（深沉 D 小调大提琴低音铺底 + 极简精密脉冲 + 场景同步音效）。"""
    n = int(math.ceil(total_dur * SR))
    t = np.arange(n, dtype=np.float32) / SR

    # 1. 深沉 D 小调大提琴/模拟合成器铺底（Dm -> Bb -> Gm -> A7 缓慢呼吸进行）
    chord_roots = [73.42, 58.27, 98.00, 110.00]  # D2, Bb1, G2, A2
    chord_fifths = [110.00, 87.31, 146.83, 164.81]
    chord_thirds = [174.61, 146.83, 116.54, 138.59]
    bar_sec = 4.0
    bar_idx = (t / bar_sec).astype(np.int32) % 4
    bar_pos = (t % bar_sec) / bar_sec

    # 平滑切和弦包络避免爆音
    chord_env = np.minimum(1.0, bar_pos * 10.0) * np.minimum(1.0, (1.0 - bar_pos) * 10.0)
    chord_env = 0.45 + 0.55 * chord_env

    f_root = np.array(chord_roots, dtype=np.float32)[bar_idx]
    f_fifth = np.array(chord_fifths, dtype=np.float32)[bar_idx]
    f_third = np.array(chord_thirds, dtype=np.float32)[bar_idx]

    p_root = np.cumsum(2.0 * np.pi * f_root / SR)
    p_fifth = np.cumsum(2.0 * np.pi * f_fifth / SR)
    p_third = np.cumsum(2.0 * np.pi * f_third / SR)

    breath = 0.72 + 0.28 * np.sin(2.0 * np.pi * 0.14 * t)
    pad_l = (0.30 * np.sin(p_root) + 0.14 * np.sin(p_root * 2.0 + 0.2) + 0.16 * np.sin(p_fifth) + 0.08 * np.sin(p_third)) * chord_env * breath
    pad_r = (0.30 * np.sin(p_root + 0.08) + 0.12 * np.sin(p_root * 2.0 - 0.1) + 0.16 * np.sin(p_fifth + 0.15) + 0.09 * np.sin(p_third - 0.12)) * chord_env * breath

    # 2. 精密金融时钟极简脉冲（90 BPM 八分音符微弱滴答 + 低频脉冲）
    beat_sec = 60.0 / 90.0 / 2.0  # 0.3333s
    step_num = (t / beat_sec).astype(np.int32)
    step_t = t - step_num * beat_sec
    arp_notes = np.array([293.66, 349.23, 440.00, 349.23, 523.25, 440.00, 349.23, 329.63], dtype=np.float32)
    f_arp = arp_notes[step_num % len(arp_notes)]
    arp_env = np.exp(-step_t * 14.0) * np.where((step_num % 2) == 0, 1.0, 0.55)
    # 轻微立体声乒乓
    arp_pan = np.where((step_num % 2) == 0, -0.35, 0.35)
    arp_sig = np.sin(2.0 * np.pi * f_arp * step_t) * arp_env * 0.075
    pad_l += arp_sig * np.sqrt(0.5 * (1.0 - arp_pan))
    pad_r += arp_sig * np.sqrt(0.5 * (1.0 + arp_pan))

    # 3. 整体渐入渐出
    fade_in = np.clip(t / 1.8, 0.0, 1.0)
    fade_out = np.clip((total_dur - t) / 2.4, 0.0, 1.0)
    bgm_l = (pad_l * fade_in * fade_out * 0.36).astype(np.float32)
    bgm_r = (pad_r * fade_in * fade_out * 0.36).astype(np.float32)

    # 4. 注入关键戏剧节点同步音效（法槌 / 转场滑切 / 多空亮牌 / RISK VETO 红章重击 / 主席落槌）
    gavel = synth_gavel_double()
    veto = synth_veto_slam()
    whoosh = synth_whoosh()
    bull_chime = synth_chime([392.0, 587.33], 0.6)
    bear_chime = synth_chime([440.0, 329.63], 0.6)
    clash = synth_chime([1046.5, 1567.98], 0.5)
    finale_chord = synth_chime([293.66, 440.0, 587.33, 739.99], 1.6)

    for sc in scenes_meta:
        s0 = sc["start"]
        sid = sc["id"]
        if sid != "s1_pain":
            add_sfx(bgm_l, bgm_r, max(0.0, s0 - 0.12), whoosh, pan=0.0, gain=0.45)
        if sid == "s3_crest":
            add_sfx(bgm_l, bgm_r, s0 + 0.15, gavel, pan=0.0, gain=0.58)
        elif sid == "s5_arena":
            add_sfx(bgm_l, bgm_r, s0 + 0.10, gavel, pan=0.0, gain=0.55)
            add_sfx(bgm_l, bgm_r, s0 + 3.6, bull_chime, pan=-0.45, gain=0.52)
            add_sfx(bgm_l, bgm_r, s0 + 5.2, bear_chime, pan=0.45, gain=0.52)
            add_sfx(bgm_l, bgm_r, s0 + 7.2, clash, pan=0.0, gain=0.50)
        elif sid == "s6_veto":
            # 在说出「硬代码护栏瞬间砸下红色风控强刹印章」前后同步重击！
            add_sfx(bgm_l, bgm_r, s0 + 4.8, veto, pan=0.0, gain=0.72)
        elif sid == "s7_card":
            add_sfx(bgm_l, bgm_r, s0 + 0.25, finale_chord, pan=0.0, gain=0.52)
        elif sid == "s8_finale":
            add_sfx(bgm_l, bgm_r, s0 + 0.12, gavel, pan=0.0, gain=0.55)
            add_sfx(bgm_l, bgm_r, max(s0 + 1.2, sc["end"] - 2.6), finale_chord, pan=0.0, gain=0.60)

    return bgm_l, bgm_r


def fmt_srt_time(sec: float) -> str:
    ms = int(round(sec * 1000))
    h = ms // 3600000
    m = (ms % 3600000) // 60000
    s = (ms % 60000) // 1000
    rem = ms % 1000
    return f"{h:02d}:{m:02d}:{s:02d},{rem:03d}"


def main():
    asyncio.run(synth_all_clips())

    cursor = 0.45  # 片头 0.45s 沉浸暗黑入场呼吸
    scenes_meta = []
    subtitles = []
    vo_segments = []

    for si, sc in enumerate(SCENES):
        sc_start = cursor
        sc_lines = []
        for li, text in enumerate(sc["lines"]):
            wav_path = CLIPS_DIR / f"clip_{si}_{li}.wav"
            arr = read_wav_mono(wav_path)
            dur = len(arr) / SR
            vo_segments.append((cursor, arr))
            subtitles.append({"start": round(cursor, 3), "end": round(cursor + dur, 3), "text": text})
            sc_lines.append({"start": round(cursor, 3), "end": round(cursor + dur, 3), "text": text})
            cursor += dur + (0.24 if li < len(sc["lines"]) - 1 else 0.0)
        cursor += sc["pause_after"]
        scenes_meta.append(
            {
                "id": sc["id"],
                "index": si + 1,
                "title": sc["title"],
                "en": sc["en"],
                "start": round(sc_start, 3),
                "end": round(cursor, 3),
                "duration": round(cursor - sc_start, 3),
                "lines": sc_lines,
            }
        )

    total_dur = round(cursor + 0.5, 2)
    total_samples = int(math.ceil(total_dur * SR))

    # 拼装 VO 干声轨
    vo = np.zeros(total_samples, dtype=np.float32)
    for t0, arr in vo_segments:
        i0 = int(t0 * SR)
        i1 = min(total_samples, i0 + len(arr))
        vo[i0:i1] += arr[: i1 - i0]

    # 规范化 VO 峰值到 -1.5 dBFS
    peak = float(np.max(np.abs(vo))) or 1.0
    vo = vo * (0.84 / peak)
    write_wav_stereo(OUT_DIR / "vo_master.wav", vo, vo)

    # 合成 BGM + 同步音效轨
    bgm_l, bgm_r = synth_dark_finance_score(total_dur, scenes_meta)
    write_wav_stereo(OUT_DIR / "bgm_sfx.wav", bgm_l, bgm_r)

    # 智能侧链闪避混音：人声发声时配乐平滑压低至 0.42x，停顿间隙自动抬升营造高级电影呼吸感
    vo_env = np.abs(vo)
    win = int(0.18 * SR)
    smooth_env = np.convolve(vo_env, np.ones(win, dtype=np.float32) / win, mode="same")
    duck = np.clip(1.0 - smooth_env * 4.2, 0.42, 1.0)
    mix_l = vo + bgm_l * duck
    mix_r = vo + bgm_r * duck
    # 柔和软限幅防削顶
    mix_l = np.tanh(mix_l * 1.05) * 0.94
    mix_r = np.tanh(mix_r * 1.05) * 0.94
    write_wav_stereo(OUT_DIR / "audio_master.wav", mix_l, mix_r)

    # 写出唯一时间轴规划源 timeline.json
    timeline = {
        "width": 1920,
        "height": 1080,
        "fps": 30,
        "duration": total_dur,
        "voice": VOICE,
        "clean_feed": True,
        "scenes": scenes_meta,
    }
    (OUT_DIR / "timeline.json").write_text(json.dumps(timeline, ensure_ascii=False, indent=2), encoding="utf-8")
    (OUT_DIR / "timeline.js").write_text(
        "window.TIMELINE = " + json.dumps(timeline, ensure_ascii=False, indent=2) + ";\n",
        encoding="utf-8",
    )
    (OUT_DIR / "subtitles.json").write_text(json.dumps(subtitles, ensure_ascii=False, indent=2), encoding="utf-8")

    # 写出标准 SRT 字幕文件（供剪映/B站/YouTube 外挂，绝不烧录硬字幕进视频画面！）
    srt_lines = []
    for idx, sub in enumerate(subtitles, 1):
        srt_lines.append(f"{idx}\n{fmt_srt_time(sub['start'])} --> {fmt_srt_time(sub['end'])}\n{sub['text']}\n")
    (OUT_DIR / "subtitles.srt").write_text("\n".join(srt_lines), encoding="utf-8")

    print(f"AUDIO_MASTER_OK duration={total_dur:.2f}s scenes={len(scenes_meta)} subtitles={len(subtitles)}")
    for s in scenes_meta:
        print(f"  [{s['index']}] {s['id']:10s} {s['start']:6.2f}s -> {s['end']:6.2f}s ({s['duration']:5.2f}s) | {s['title']}")


if __name__ == "__main__":
    main()
