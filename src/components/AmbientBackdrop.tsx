import { useEffect, useRef } from 'react'

interface Star {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  alpha: number
  gold: boolean
}

/**
 * 60FPS 暗夜流金微粒 × 黄海金浪丝带动态背景层（遵循 prefers-reduced-motion 与后台自动休眠）。
 */
export function AmbientBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let width = window.innerWidth
    let height = window.innerHeight
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)

    const count = width < 768 ? 28 : 54
    const stars: Star[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.24,
      vy: -0.08 - Math.random() * 0.22,
      r: 0.8 + Math.random() * 1.8,
      alpha: 0.16 + Math.random() * 0.42,
      gold: i % 3 !== 0,
    }))

    const mouse = { x: width * 0.5, y: height * 0.35 }
    const onMove = (e: PointerEvent) => {
      mouse.x = e.clientX
      mouse.y = e.clientY
    }
    window.addEventListener('pointermove', onMove, { passive: true })

    let raf = 0
    let t = 0

    const draw = () => {
      if (!document.hidden) {
        t += 0.012
        ctx.clearRect(0, 0, width, height)

        // 鼠标跟随极细腻香槟金光学晕影
        const g = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 340)
        g.addColorStop(0, 'rgba(230, 184, 92, 0.065)')
        g.addColorStop(0.5, 'rgba(56, 189, 248, 0.02)')
        g.addColorStop(1, 'rgba(5, 8, 16, 0)')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, width, height)

        // 青岛黄海极细双层金浪地平丝带
        for (let w = 0; w < 2; w += 1) {
          ctx.beginPath()
          const baseY = height - (w === 0 ? 78 : 54)
          for (let x = 0; x <= width; x += 28) {
            const y =
              baseY +
              Math.sin(x * 0.0045 + t * (w === 0 ? 1.1 : -0.85) + w * 1.4) * (w === 0 ? 14 : 9) +
              Math.cos(x * 0.009 - t * 0.6) * 5
            if (x === 0) ctx.moveTo(x, y)
            else ctx.lineTo(x, y)
          }
          ctx.strokeStyle = w === 0 ? 'rgba(230, 184, 92, 0.13)' : 'rgba(56, 189, 248, 0.08)'
          ctx.lineWidth = w === 0 ? 1.3 : 1
          ctx.stroke()
        }

        // 漂浮星尘与微弱突触连线
        for (let i = 0; i < stars.length; i += 1) {
          const s = stars[i]
          if (!reduced) {
            s.x += s.vx
            s.y += s.vy
            if (s.y < -12) { s.y = height + 12; s.x = Math.random() * width }
            if (s.x < -12) s.x = width + 12
            if (s.x > width + 12) s.x = -12
          }
          const twinkle = s.alpha * (0.75 + 0.25 * Math.sin(t * 2.4 + i))
          ctx.beginPath()
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2)
          ctx.fillStyle = s.gold
            ? `rgba(246, 208, 122, ${twinkle.toFixed(3)})`
            : `rgba(125, 211, 252, ${(twinkle * 0.75).toFixed(3)})`
          ctx.fill()
        }
      }
      if (!reduced) raf = requestAnimationFrame(draw)
    }

    draw()
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onMove)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        zIndex: 0,
        pointerEvents: 'none',
      }}
    />
  )
}
