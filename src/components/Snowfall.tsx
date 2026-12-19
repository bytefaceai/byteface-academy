import { useEffect, useRef } from 'react'

interface Flake {
  x: number
  y: number
  r: number
  speedY: number
  drift: number
  driftPhase: number
  opacity: number
}

/**
 * Новогодний снег на фоне: лёгкий canvas поверх контента.
 * Не перехватывает события, тормозит на скрытой вкладке сам (rAF),
 * отключается при prefers-reduced-motion.
 */
export default function Snowfall({ count = 110 }: { count?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let w = 0
    let h = 0
    let raf = 0
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const flakes: Flake[] = []

    const rand = (min: number, max: number) => min + Math.random() * (max - min)

    const spawn = (initial = false): Flake => ({
      x: rand(0, w),
      y: initial ? rand(0, h) : rand(-40, -8),
      r: rand(0.7, 2.6),
      speedY: rand(0.25, 0.9),
      drift: rand(0.15, 0.55),
      driftPhase: rand(0, Math.PI * 2),
      opacity: rand(0.35, 0.9),
    })

    const resize = () => {
      w = window.innerWidth
      h = window.innerHeight
      canvas.width = w * dpr
      canvas.height = h * dpr
      canvas.style.width = `${w}px`
      canvas.style.height = `${h}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const draw = () => {
      ctx.clearRect(0, 0, w, h)
      for (const f of flakes) {
        ctx.beginPath()
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(255, 255, 255, ${f.opacity})`
        ctx.fill()
      }
    }

    resize()
    for (let i = 0; i < count; i++) flakes.push(spawn(true))

    const onResize = () => {
      resize()
      if (reduced) draw()
    }

    if (reduced) {
      // Уважаем «уменьшить анимацию»: снежинки рисуем, но без движения.
      draw()
      window.addEventListener('resize', onResize)
      return () => window.removeEventListener('resize', onResize)
    }

    const tick = () => {
      ctx.clearRect(0, 0, w, h)
      for (const f of flakes) {
        f.driftPhase += 0.008
        f.x += Math.sin(f.driftPhase) * f.drift
        f.y += f.speedY
        if (f.y > h + 8) Object.assign(f, spawn())
        ctx.beginPath()
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(255, 255, 255, ${f.opacity})`
        ctx.fill()
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)

    window.addEventListener('resize', resize)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [count])

  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-[5]"
    />
  )
}
