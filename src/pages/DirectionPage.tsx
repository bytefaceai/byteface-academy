import { Link, Navigate, useParams } from 'react-router'
import { CheckCircle2, ChevronRight, Clock, PlayCircle } from 'lucide-react'
import { CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { ProgressBar } from '@/components/ProgressBar'
import { directionCover } from '@/data/seed'
import { useStore } from '@/store/AppStore'
import { cn } from '@/lib/utils'

export default function DirectionPage() {
  const { id } = useParams()
  const { state, currentUser, lessonsOf, lessonState, lessonPercent, directionProgress, isSubActive } = useStore()
  const userId = currentUser!.id
  const dir = state.directions.find((d) => d.id === id)

  if (!dir) return <Navigate to="/directions" replace />
  if (!isSubActive(userId)) return <Navigate to="/subscription" replace />

  const lessons = lessonsOf(dir.id, false)
  const { percent, completed, total } = directionProgress(userId, dir.id)

  const statusMeta = {
    completed: { label: 'Пройден', cls: 'text-primary border-primary/40 bg-primary/10' },
    in_progress: { label: 'В процессе', cls: 'text-foreground border-border bg-muted' },
    not_started: { label: 'Не начат', cls: 'text-muted-foreground border-border bg-transparent' },
  } as const

  return (
    <CabinetLayout>
      <PageHeader backTo="/directions" title={dir.title} description={dir.description} />

      <div className="bf-card overflow-hidden mb-8">
        <div className="grid sm:grid-cols-[220px_1fr]">
          <img src={directionCover(dir)} alt="" className="w-full h-full object-cover aspect-[5/3] sm:aspect-auto" />
          <div className="p-6 flex flex-col justify-center gap-4">
            <div className="flex items-center gap-3 text-sm text-muted-foreground flex-wrap">
              <span className="inline-flex items-center gap-1.5"><PlayCircle className="w-4 h-4" /> {total} уроков</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> пройдено {completed}</span>
            </div>
            <div className="flex items-center gap-3">
              <ProgressBar value={percent} className="flex-1 max-w-md" />
              <span className="font-bold tabular-nums">{percent}%</span>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {lessons.map((lesson) => {
          const st = lessonState(userId, lesson.id)
          const pct = lessonPercent(userId, lesson.id)
          const meta = statusMeta[st]
          return (
            <Link
              key={lesson.id}
              to={`/lessons/${lesson.id}`}
              className="bf-card bf-card-hover p-4 sm:p-5 flex items-center gap-4 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center font-bold text-sm shrink-0">
                {String(lesson.order).padStart(2, '0')}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold truncate">{lesson.title}</div>
                <div className="mt-1.5 flex items-center gap-3">
                  <ProgressBar value={pct} className="w-24 sm:w-40" />
                  <span className="text-xs text-muted-foreground tabular-nums">{pct}%</span>
                  <span className="hidden sm:inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="w-3.5 h-3.5" />
                    {Math.round((lesson.order * 7 + 5) / 2) + 4} мин
                  </span>
                </div>
              </div>
              <span className={cn('shrink-0 rounded-full border px-3 py-1 text-xs font-medium', meta.cls)}>{meta.label}</span>
              <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 transition-transform group-hover:translate-x-0.5" />
            </Link>
          )
        })}
        {lessons.length === 0 && (
          <div className="bf-card p-10 text-center text-muted-foreground">Уроки пока не добавлены.</div>
        )}
      </div>
    </CabinetLayout>
  )
}
