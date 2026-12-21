import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Maximize, Pause, Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PRO_PASS_THRESHOLD, formatDuration } from '@/data/seed'
import { useStore } from '@/store/AppStore'
import type { Block } from '@/types'
import { cn } from '@/lib/utils'

const SPEEDS = [1, 1.5, 2] as const

/** Демонстрационный видеоплеер: воспроизведение моделируется таймером.
 *  Засчитывается фактическое время просмотра (не позиция ползунка) — правило 90%. */
export function VideoBlockPlayer({ block, userId }: { block: Block; userId: string }) {
  const { recordVideoTick, progressOf } = useStore()
  const duration = block.payload.durationSec ?? 300
  const saved = progressOf(userId).videos[block.id]

  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1)
  const [position, setPosition] = useState(saved?.positionSec ?? 0)

  const posRef = useRef(position)
  const boxRef = useRef<HTMLDivElement>(null)
  posRef.current = position

  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => {
      const next = Math.min(duration, posRef.current + 0.5 * speed)
      setPosition(next)
      posRef.current = next
      // 0.5 с тика * скорость — фактически просмотренное время
      recordVideoTick(userId, block.id, duration, next, 0.5 * speed)
      if (next >= duration) setPlaying(false)
    }, 500)
    return () => clearInterval(timer)
  }, [playing, speed, duration, block.id, userId, recordVideoTick])

  const seek = (value: number) => {
    setPosition(value)
    posRef.current = value
    // перемотка меняет позицию, но не засчитывает просмотр
    recordVideoTick(userId, block.id, duration, value, 0)
  }

  const watched = saved?.watchedSec ?? 0
  const passed = saved?.passed ?? watched >= duration * PRO_PASS_THRESHOLD

  return (
    <div ref={boxRef} className="bf-card overflow-hidden">
      <div className="relative aspect-video bg-black/50 flex items-center justify-center">
        {/* экран «видео»: сетка кадров, визуализация воспроизведения */}
        <div className={cn('absolute inset-4 rounded-lg border border-border/60 overflow-hidden', playing && 'bfa-playing')} aria-hidden>
          <div className="w-full h-full bg-secondary/40 flex items-end gap-[3%] px-[6%] pb-[8%]">
            {Array.from({ length: 12 }).map((_, i) => (
              <div
                key={i}
                className="bfa-bar flex-1 rounded-sm bg-muted-foreground/30"
                style={{ height: `${22 + ((i * 29) % 55)}%` }}
              />
            ))}
          </div>
        </div>

        {passed && (
          <div className="absolute top-3 right-3 z-10">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-primary bg-background/80 rounded-full px-2.5 py-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Пройдено
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          className="relative z-10 w-16 h-16 rounded-full bg-primary text-primary-foreground flex items-center justify-center transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          aria-label={playing ? 'Пауза' : 'Смотреть'}
        >
          {playing ? <Pause className="w-7 h-7" /> : <Play className="w-7 h-7 ml-1" />}
        </button>
      </div>

      <div className="p-4 space-y-3">
        <input
          type="range"
          min={0}
          max={duration}
          value={Math.round(position)}
          onChange={(e) => seek(Number(e.target.value))}
          className="w-full accent-[hsl(var(--primary))] cursor-pointer"
          aria-label="Позиция видео"
        />
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="text-sm tabular-nums text-muted-foreground">
            {formatDuration(position)} <span className="opacity-60">/</span> {formatDuration(duration)}
            <span className="ml-3 text-xs">просмотрено {Math.round((watched / duration) * 100)}%</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-md border border-border overflow-hidden">
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSpeed(s)}
                  className={cn(
                    'px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors',
                    speed === s ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {s}×
                </button>
              ))}
            </div>
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              onClick={() => boxRef.current?.requestFullscreen?.()}
              aria-label="Во весь экран"
            >
              <Maximize className="w-4 h-4" />
            </Button>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Урок засчитывается после просмотра 90% длительности. Позиция сохраняется автоматически — на любом устройстве.
        </p>
      </div>
    </div>
  )
}
