import { Link } from 'react-router'
import { ArrowRight, CheckCircle2, Clock, Lock } from 'lucide-react'
import { CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { ProgressBar } from '@/components/ProgressBar'
import { directionCover, formatDate } from '@/data/seed'
import { useStore } from '@/store/AppStore'
import { PLANS } from '@/data/seed'
import type { Direction } from '@/types'

function DirectionCard({ dir, locked }: { dir: Direction; locked: boolean }) {
  const { currentUser, lessonsOf, directionProgress } = useStore()
  const userId = currentUser!.id
  const lessons = lessonsOf(dir.id, false)
  const { percent, completed } = directionProgress(userId, dir.id)

  return (
    <Link
      to={locked ? '/subscription' : `/directions/${dir.id}`}
      className="bf-card bf-card-hover overflow-hidden group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="relative overflow-hidden">
        <img
          src={directionCover(dir)}
          alt=""
          className="w-full aspect-[5/3] object-cover transition-transform duration-500 group-hover:scale-[1.07]"
          loading="lazy"
        />
        {/* Вуаль для глубины */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: 'linear-gradient(180deg, transparent 45%, hsl(216 15% 5% / 0.55) 100%)' }}
          aria-hidden
        />
        <span className="absolute top-3 left-3 rounded-md bg-background/75 backdrop-blur px-2 py-1 font-display text-[11px] font-bold text-primary">
          {String(dir.order).padStart(2, '0')}
        </span>
        {locked && (
          <div className="absolute inset-0 bg-background/70 flex items-center justify-center">
            <span className="inline-flex items-center gap-2 rounded-full bg-background border border-border px-3.5 py-1.5 text-sm font-medium">
              <Lock className="w-4 h-4 text-primary" /> По подписке
            </span>
          </div>
        )}
      </div>
      <div className="p-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-bold tracking-tight leading-snug">{dir.title}</h3>
          <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0 mt-1 transition-transform group-hover:translate-x-0.5" />
        </div>
        <p className="text-sm text-muted-foreground line-clamp-2 leading-relaxed">{dir.description}</p>
        <div className="flex items-center gap-3 pt-1">
          <ProgressBar value={percent} className="flex-1" />
          <span
            className={
              percent > 0
                ? 'text-xs font-bold tabular-nums w-10 text-right bf-text-gradient'
                : 'text-xs font-semibold tabular-nums w-10 text-right text-muted-foreground'
            }
          >
            {percent}%
          </span>
        </div>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> {lessons.length} уроков</span>
          {completed > 0 && (
            <span className="inline-flex items-center gap-1 text-primary font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" /> пройдено {completed}
            </span>
          )}
        </div>
      </div>
    </Link>
  )
}

export default function DirectionsPage() {
  const { state, currentUser, isSubActive } = useStore()
  const userId = currentUser!.id
  const active = isSubActive(userId)
  const sub = state.subscriptions[userId]
  const lite = PLANS[0]
  const directions = state.directions.filter((d) => d.status === 'published').sort((a, b) => a.order - b.order)

  return (
    <CabinetLayout>
      <PageHeader
        title="Направления"
        description={
          active
            ? `Подписка Lite активна до ${formatDate(sub?.endsAt ?? '')}. Все 10 направлений доступны.`
            : 'Оформите подписку Lite, чтобы открыть все 10 направлений.'
        }
      />
      {active && sub && (
        <div className="mb-6 rounded-xl border border-primary/20 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent px-4 py-3 text-sm flex items-center gap-2 shadow-[0_8px_30px_-16px_hsl(0_0%_100%/0.3)]">
          <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
          Доступ открыт · тариф {lite.name} · {formatDate(sub.endsAt)} окончание
        </div>
      )}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
        {directions.map((d) => (
          <DirectionCard key={d.id} dir={d} locked={!active} />
        ))}
      </div>
    </CabinetLayout>
  )
}
