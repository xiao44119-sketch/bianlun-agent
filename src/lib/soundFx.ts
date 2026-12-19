/**
 * 辩论 Agent · 程序化 Web Audio API 奢华声效引擎（100% 离线零外部 MP3 依赖）
 * 为「青岛黄联辩论厅 × 私人投委会」定制：木槌敲庭、正反亮牌、自由辩交锋、风控强刹重低音、主席落槌和弦与瑞士腕表微触控。
 */

class BianlunSoundEngine {
  private ctx: AudioContext | null = null
  private enabled = true
  private listeners = new Set<() => void>()

  constructor() {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('bianlun_sfx_enabled')
      if (saved === '0') this.enabled = false
    }
  }

  public isEnabled(): boolean {
    return this.enabled
  }

  public toggle(): boolean {
    this.enabled = !this.enabled
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('bianlun_sfx_enabled', this.enabled ? '1' : '0')
    }
    this.listeners.forEach((fn) => fn())
    if (this.enabled) this.playTick()
    return this.enabled
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return null
      if (!this.ctx) this.ctx = new AudioCtx()
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {})
      }
      return this.ctx
    } catch {
      return null
    }
  }

  /** 极轻瑞士机械表微滴答（切换标的/交互反馈） */
  public playTick(): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(1950, now)
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.025)
    gain.gain.setValueAtTime(0.06, now)
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.03)
    osc.connect(gain).connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.035)
  }

  /** 辩论主席红木法槌双击敲庭（开庭仪式感！） */
  public playGavelStrike(): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const strikes = [0, 0.16]
    strikes.forEach((offset, idx) => {
      const t = ctx.currentTime + offset
      // 低频红木底座敲击感
      const bodyOsc = ctx.createOscillator()
      const bodyGain = ctx.createGain()
      bodyOsc.type = 'sine'
      bodyOsc.frequency.setValueAtTime(idx === 0 ? 155 : 175, t)
      bodyOsc.frequency.exponentialRampToValueAtTime(48, t + 0.11)
      bodyGain.gain.setValueAtTime(idx === 0 ? 0.24 : 0.30, t)
      bodyGain.gain.exponentialRampToValueAtTime(0.001, t + 0.15)
      bodyOsc.connect(bodyGain).connect(ctx.destination)
      bodyOsc.start(t)
      bodyOsc.stop(t + 0.16)

      // 铜质桌面谐振余韵
      const ringOsc = ctx.createOscillator()
      const ringGain = ctx.createGain()
      ringOsc.type = 'triangle'
      ringOsc.frequency.setValueAtTime(idx === 0 ? 520 : 587, t)
      ringGain.gain.setValueAtTime(0.08, t)
      ringGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.19)
      ringOsc.connect(ringGain).connect(ctx.destination)
      ringOsc.start(t)
      ringOsc.stop(t + 0.20)
    })
  }

  /** 正方多头进攻手亮牌：上行温暖五度辉光音 */
  public playBullChime(): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const notes = [392.0, 587.33] // G4 -> D5
    notes.forEach((freq, i) => {
      const t = ctx.currentTime + i * 0.065
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, t)
      gain.gain.setValueAtTime(0.09, t)
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.24)
      osc.connect(gain).connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.26)
    })
  }

  /** 反方空头拆台手亮牌：冷冽精准四度声纳音 */
  public playBearChime(): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const notes = [440.0, 329.63] // A4 -> E4
    notes.forEach((freq, i) => {
      const t = ctx.currentTime + i * 0.065
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(freq, t)
      gain.gain.setValueAtTime(0.08, t)
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.22)
      osc.connect(gain).connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.24)
    })
  }

  /** 自由辩论交叉质询：利刃交锋金属清响 */
  public playClashSpark(): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const t = ctx.currentTime
    ;[1046.5, 1567.98].forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, t + i * 0.03)
      osc.frequency.exponentialRampToValueAtTime(freq * 1.04, t + 0.22)
      gain.gain.setValueAtTime(0.065, t + i * 0.03)
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.28)
      osc.connect(gain).connect(ctx.destination)
      osc.start(t + i * 0.03)
      osc.stop(t + 0.30)
    })
  }

  /** 首席风控一票否决 / RISK VETO 红章重击低音！ */
  public playRiskVetoSlam(): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const t = ctx.currentTime
    // 重低音盖章冲击
    const sub = ctx.createOscillator()
    const subGain = ctx.createGain()
    sub.type = 'sine'
    sub.frequency.setValueAtTime(110, t)
    sub.frequency.exponentialRampToValueAtTime(34, t + 0.32)
    subGain.gain.setValueAtTime(0.32, t)
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.36)
    sub.connect(subGain).connect(ctx.destination)
    sub.start(t)
    sub.stop(t + 0.38)

    // 双频风控警示金属提示
    ;[311.13, 233.08].forEach((freq, i) => {
      const start = t + 0.04 + i * 0.11
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'sawtooth'
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(920, start)
      osc.frequency.setValueAtTime(freq, start)
      g.gain.setValueAtTime(0.075, start)
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.16)
      osc.connect(filter).connect(g).connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 0.18)
    })
  }

  /** 投委会主席终审落槌：奢华香槟金三和弦琶音 */
  public playVerdictChord(): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    const notes = [293.66, 440.0, 587.33, 739.99] // D4 A4 D5 F#5
    notes.forEach((freq, i) => {
      const t = ctx.currentTime + i * 0.075
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, t)
      gain.gain.setValueAtTime(0.09, t)
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.55)
      osc.connect(gain).connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.58)
    })
  }
}

export const soundFx = new BianlunSoundEngine()
