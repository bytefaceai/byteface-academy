import { useEffect, useRef } from 'react'
import { CheckCircle2, Download, FileText, Image as ImageIcon, Type, Video } from 'lucide-react'
import { lessonImageSvg } from '@/data/seed'
import { useStore } from '@/store/AppStore'
import { VideoBlockPlayer } from '@/components/VideoBlockPlayer'
import type { Block } from '@/types'
import { cn } from '@/lib/utils'

const TYPE_META = {
  video: { icon: Video, label: 'Видео' },
  text: { icon: Type, label: 'Текст' },
  image: { icon: ImageIcon, label: 'Изображение' },
  file: { icon: FileText, label: 'Файл' },
} as const

/** Просмотр блока учеником. Текст и изображение автоматически считаются
 *  «открытыми» при попадании в область просмотра, файл — по кнопке скачивания. */
export function BlockView({ block, userId, index }: { block: Block; userId: string; index: number }) {
  const { markOpened, progressOf } = useStore()
  const p = progressOf(userId)
  const isVideo = block.type === 'video'
  const opened = isVideo ? true : !!p.opened[block.id]
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (isVideo || opened || !ref.current) return
    const el = ref.current
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          markOpened(userId, block.id)
          io.disconnect()
        }
      },
      { threshold: 0.35 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [isVideo, opened, userId, block.id, markOpened])

  const download = () => {
    const name = block.payload.fileName ?? 'material.txt'
    const body = `ByteFace Academy — материалы урока\n\nБлок: ${block.payload.heading ?? 'Файл'}\n${block.payload.note ?? ''}\n\n(демонстрационный файл: в продакшене здесь отдаётся загруженный администратором файл через серверную проверку доступа)`
    const url = URL.createObjectURL(new Blob([body], { type: 'text/plain;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    URL.revokeObjectURL(url)
    markOpened(userId, block.id)
  }

  const meta = TYPE_META[block.type]

  return (
    <section ref={ref} className="space-y-3">
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        <meta.icon className="w-3.5 h-3.5" />
        {meta.label}
        <span className="text-border">/</span>
        <span className="normal-case tracking-normal">блок {index + 1}</span>
        {!isVideo && opened && (
          <span className="inline-flex items-center gap-1 text-primary normal-case tracking-normal">
            <CheckCircle2 className="w-3.5 h-3.5" /> просмотрено
          </span>
        )}
      </div>

      {block.payload.heading && <h2 className="text-lg font-semibold tracking-tight">{block.payload.heading}</h2>}

      {isVideo && <VideoBlockPlayer block={block} userId={userId} />}

      {block.type === 'text' && (
        <div className="bf-card p-5 text-[15px] leading-relaxed text-foreground/90 max-w-none whitespace-pre-wrap">
          {block.payload.text}
        </div>
      )}

      {block.type === 'image' && (
        <figure className="bf-card overflow-hidden">
          <img
            src={lessonImageSvg(block.payload.heading ?? block.id, index + block.order * 7)}
            alt={block.payload.heading ?? 'Иллюстрация к уроку'}
            className="w-full"
            loading="lazy"
          />
          <figcaption className="px-4 py-3 text-xs text-muted-foreground">
            Схема из материалов урока (демонстрационная иллюстрация)
          </figcaption>
        </figure>
      )}

      {block.type === 'file' && (
        <div className={cn('bf-card p-5 flex flex-wrap items-center gap-4', !opened && 'border-dashed')}>
          <div className="w-11 h-11 rounded-lg bg-muted flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5 text-muted-foreground" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-medium truncate">{block.payload.fileName}</div>
            {block.payload.note && <div className="text-sm text-muted-foreground">{block.payload.note}</div>}
          </div>
          <button
            type="button"
            onClick={download}
            className="inline-flex items-center gap-2 rounded-md bg-primary text-primary-foreground px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          >
            <Download className="w-4 h-4" /> Скачать
          </button>
        </div>
      )}
    </section>
  )
}
