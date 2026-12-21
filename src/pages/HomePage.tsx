import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, BookOpen, CalendarDays, Check, Flame, Flag, Sparkles, Star, Target, Zap } from 'lucide-react'
import { CabinetLayout } from '@/components/CabinetLayout'
import { SyncPanel } from '@/components/SyncPanel'
import { ACHIEVEMENTS, collectRawStats, computeXp, evaluateAchievements, levelOf, studyStreak } from '@/lib/gamification'
import { dayISO, formatDayLong, weekdayShort } from '@/lib/dates'
import { useStore } from '@/store/AppStore'
import { cn } from '@/lib/utils'

function useJSON<T>(key: string, fallback: T): [T, (v: T | ((prev: T) => T)) => void] {
  const [val, setVal] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw ? (JSON.parse(raw) as T) : fallback
    } catch {
      return fallback
    }
  })
  const ref = useRef(val)
  // синхронизация между вкладками: изменения из другой вкладки подхватываются сразу
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== key || e.newValue == null) return
      try {
        ref.current = JSON.parse(e.newValue) as T
        setVal(ref.current)
      } catch { /* ignore */ }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [key])
  const set = (v: T | ((prev: T) => T)) => {
    const next = typeof v === 'function' ? (v as (prev: T) => T)(ref.current) : v
    ref.current = next
    setVal(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      /* ignore */
    }
  }
  return [val, set]
}

interface Habit {
  id: string
  name: string
  color: string
  goalDays: number
}

function greeting(): string {
  const h = new Date().getHours()
  if (h < 5) return 'Доброй ночи'
  if (h < 12) return 'Доброе утро'
  if (h < 18) return 'Добрый день'
  return 'Добрый вечер'
}

export default function HomePage() {
  const { currentUser, state, directionProgress } = useStore()
  const today = new Date()
  const todayIso = dayISO(today)

  const [habits] = useJSON<Habit[]>('bfa-habits-v1', [])
  const [log, setLog] = useJSON<Record<string, boolean>>('bfa-habit-log-v1', {})
  const [events] = useJSON<Array<{ id: string; title: string; date: string; start: string | null; end: string | null; color: string }>>('bfa-events-v1', [])
  const [goals] = useJSON<Array<{ id: string; title: string; color: string; deadline: string | null; target: number | null; unit: string; current: number }>>('bfa-goals-v1', [])

  const stats = useMemo(() => collectRawStats(), [])
  const streak = studyStreak(stats)
  const xp = computeXp(stats)
  const level = levelOf(xp)
  const { unlocked, fresh } = useMemo(() => evaluateAchievements(stats, streak), [stats, streak])

  const todayHabits = habits.filter((h) => !log[`${h.id}|${todayIso}`])
  const todayEvents = events
    .filter((e) => e.date === todayIso)
    .sort((a, b) => (a.start ?? '99').localeCompare(b.start ?? '99'))
  const urgentGoals = goals
    .filter((g) => (g.target ? g.current < g.target : g.current <= 0) && (!g.deadline || g.deadline >= todayIso))
    .sort((a, b) => (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999'))
    .slice(0, 3)

  const directions = state.directions.filter((d) => d.status === 'published')
  const firstName = (currentUser?.name ?? 'друг').split(' ')[0]

  const toggleHabit = (id: string) => {
    const k = `${id}|${todayIso}`
    setLog((prev) => {
      const next = { ...prev }
      if (next[k]) delete next[k]
      else next[k] = true
      return next
    })
  }

  const doneHabits = habits.length - todayHabits.length

  return (
    <CabinetLayout>
      {/* Приветствие + уровень */}
      <div className="bf-card px-6 py-5 mb-5 relative overflow-hidden">
        <div className="flex items-center gap-5 flex-wrap relative">
          {currentUser?.photoUrl ? (
            <img
              src={currentUser.photoUrl}
              alt={currentUser.name}
              className="w-14 h-14 rounded-2xl object-cover shrink-0 border border-border shadow-[0_0_24px_-6px_hsl(272,90%,60%/0.6)]"
            />
          ) : (
            <div className="w-14 h-14 rounded-2xl bg-primary/15 text-primary border border-primary/30 flex items-center justify-center font-display font-bold text-xl shrink-0">
              {firstName.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-xs text-muted-foreground uppercase tracking-widest">{weekdayShort(today)}, {formatDayLong(today)}</div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl mt-1">
              {greeting()}, {firstName}!
            </h1>
            <div className="text-sm text-muted-foreground mt-1">
              {todayHabits.length === 0 && habits.length > 0
                ? 'Все привычки на сегодня закрыты — отличная работа 🎉'
                : todayEvents.length > 0
                  ? `Сегодня ${todayEvents.length} ${todayEvents.length === 1 ? 'событие' : todayEvents.length < 5 ? 'события' : 'событий'} и ${todayHabits.length} ${todayHabits.length === 1 ? 'привычка' : 'привычек'} впереди`
                  : 'Спокойный день — есть время для учёбы'}
            </div>
          </div>
          <div className="flex items-center gap-4">
            {streak > 0 && (
              <div className="text-center">
                <div className="flex items-center gap-1 font-display font-bold text-2xl text-amber-400">
                  <Flame className="w-6 h-6" /> {streak}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">дн. серия</div>
              </div>
            )}
            <div className="text-center">
              <div className="flex items-center gap-1 font-display font-bold text-2xl text-primary">
                <Star className="w-6 h-6" /> {level.level}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">уровень</div>
            </div>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-3 relative">
          <Zap className="w-4 h-4 text-primary shrink-0" />
          <div className="flex-1 h-2 rounded-full bg-white/5 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-primary to-[#f472b6] transition-all duration-700"
              style={{ width: `${level.pct}%`, boxShadow: '0 0 12px hsl(272 90% 66% / 0.5)' }}
            />
          </div>
          <span className="text-xs tabular-nums text-muted-foreground shrink-0">{level.cur}/{level.need} XP</span>
        </div>
      </div>

      {/* Новые достижения */}
      {fresh.length > 0 && (
        <div className="mb-5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 flex items-center gap-3 flex-wrap">
          <Sparkles className="w-5 h-5 text-amber-300 shrink-0" />
          <div className="text-sm">
            <b>Новое достижение!</b>{' '}
            {fresh.map((id) => {
              const a = ACHIEVEMENTS.find((x) => x.id === id)!
              return <span key={id} className="inline-flex items-center gap-1 mr-3">{a.emoji} «{a.title}»</span>
            })}
          </div>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {/* Привычки сегодня */}
        <div className="bf-card p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 font-bold">
              <Target className="w-4 h-4 text-primary" /> Привычки сегодня
            </div>
            {habits.length > 0 && (
              <span className="text-xs text-muted-foreground tabular-nums">{doneHabits}/{habits.length}</span>
            )}
          </div>
          {habits.length === 0 ? (
            <div className="text-sm text-muted-foreground py-4">
              Привычек нет — <Link to="/tracker" className="text-primary hover:underline">создайте первую</Link> и начните серию.
            </div>
          ) : todayHabits.length === 0 ? (
            <div className="text-sm text-emerald-300 py-4 flex items-center gap-2">
              <Check className="w-4 h-4" /> Всё отмечено! Серия растёт.
            </div>
          ) : (
            <div className="space-y-2">
              {todayHabits.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => toggleHabit(h.id)}
                  className="w-full flex items-center gap-3 rounded-lg border border-border bg-background/40 px-3 py-2.5 hover:border-muted-foreground/40 transition-all cursor-pointer text-left group"
                >
                  <span
                    className="w-8 h-8 rounded-lg border-2 flex items-center justify-center shrink-0 transition-all group-hover:scale-105"
                    style={{ borderColor: `${h.color}88` }}
                  >
                    <Check className="w-4 h-4 opacity-0 group-hover:opacity-60 transition-opacity" style={{ color: h.color }} strokeWidth={3} />
                  </span>
                  <span className="text-sm font-medium flex-1 truncate">{h.name}</span>
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: h.color, boxShadow: `0 0 8px ${h.color}66` }} />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* События сегодня */}
        <div className="bf-card p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 font-bold">
              <CalendarDays className="w-4 h-4 text-primary" /> Сегодня в плане
            </div>
            <Link to="/planner" className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1">планер <ArrowRight className="w-3 h-3" /></Link>
          </div>
          {todayEvents.length === 0 ? (
            <div className="text-sm text-muted-foreground py-4">
              Ничего не запланировано — <Link to="/planner" className="text-primary hover:underline">добавьте событие</Link>.
            </div>
          ) : (
            <div className="space-y-2">
              {todayEvents.map((e) => (
                <div key={e.id} className="flex items-center gap-3 rounded-lg border border-border bg-background/40 px-3 py-2.5">
                  <span className="text-xs tabular-nums text-muted-foreground w-20 shrink-0">{e.start ?? 'весь день'}</span>
                  <span className="w-1 self-stretch rounded-full shrink-0" style={{ background: e.color }} />
                  <span className="text-sm font-medium truncate">{e.title}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Учёба */}
        <div className="bf-card p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 font-bold">
              <BookOpen className="w-4 h-4 text-primary" /> Учёба
            </div>
            <Link to="/directions" className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1">академия <ArrowRight className="w-3 h-3" /></Link>
          </div>
          {directions.length === 0 ? (
            <div className="text-sm text-muted-foreground py-4">Направления появятся совсем скоро.</div>
          ) : (
            <div className="space-y-3">
              {directions.slice(0, 4).map((d) => {
                const p = currentUser ? directionProgress(currentUser.id, d.id) : { percent: 0, completed: 0, total: 0 }
                return (
                  <Link key={d.id} to={`/directions/${d.id}`} className="block group">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium truncate group-hover:text-primary transition-colors">{d.title}</span>
                      <span className="text-muted-foreground tabular-nums shrink-0 ml-2">{p.completed}/{p.total} · {p.percent}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                      <div className="h-full rounded-full bg-gradient-to-r from-[#a78bfa] to-[#22d3ee] transition-all" style={{ width: `${p.percent}%` }} />
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </div>

        {/* Цели с дедлайном */}
        <div className="bf-card p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 font-bold">
              <Flag className="w-4 h-4 text-primary" /> Цели в работе
            </div>
            <Link to="/goals" className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1">все цели <ArrowRight className="w-3 h-3" /></Link>
          </div>
          {urgentGoals.length === 0 ? (
            <div className="text-sm text-muted-foreground py-4">
              Активных целей нет — <Link to="/goals" className="text-primary hover:underline">поставьте новую</Link>.
            </div>
          ) : (
            <div className="space-y-3">
              {urgentGoals.map((g) => {
                const p = g.target ? Math.min(100, Math.round((g.current / g.target) * 100)) : g.current > 0 ? 100 : 0
                return (
                  <Link key={g.id} to="/goals" className="block group">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium truncate group-hover:text-primary transition-colors">{g.title}</span>
                      <span className="shrink-0 ml-2 font-bold tabular-nums" style={{ color: g.color }}>{p}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                      <div className="h-full rounded-full transition-all" style={{ width: `${p}%`, background: g.color, boxShadow: `0 0 8px ${g.color}55` }} />
                    </div>
                    {g.deadline && <div className="text-[10px] text-muted-foreground mt-1">до {formatDayLong(new Date(g.deadline + 'T00:00:00'))}</div>}
                  </Link>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Синхронизация с ботом */}
      <div className="mt-4 mb-4">
        <SyncPanel />
      </div>

      {/* Достижения */}
      <div className="bf-card p-5 mt-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 font-bold">
            <Sparkles className="w-4 h-4 text-amber-300" /> Достижения
          </div>
          <span className="text-xs text-muted-foreground tabular-nums">
            {Object.keys(unlocked).length} из {ACHIEVEMENTS.length}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {ACHIEVEMENTS.map((a) => {
            const isOn = !!unlocked[a.id]
            const val = a.id.startsWith('streak_') ? streak : a.progress(stats)
            const pct = Math.min(100, Math.round((val / a.max) * 100))
            return (
              <div
                key={a.id}
                title={`${a.title} — ${a.desc}`}
                className={cn(
                  'rounded-xl border p-3 text-center transition-all',
                  isOn ? 'border-amber-400/40 bg-amber-400/[0.07]' : 'border-border bg-background/30 opacity-70',
                )}
              >
                <div className={cn('text-2xl', !isOn && 'grayscale opacity-50')}>{a.emoji}</div>
                <div className="text-xs font-semibold mt-1.5 truncate">{a.title}</div>
                <div className="text-[10px] text-muted-foreground mt-0.5 truncate">{a.desc}</div>
                {!isOn && (
                  <div className="mt-2">
                    <div className="h-1 rounded-full bg-white/5 overflow-hidden">
                      <div className="h-full rounded-full bg-amber-400/70" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="text-[9px] text-muted-foreground mt-0.5 tabular-nums">{Math.min(val, a.max)}/{a.max}</div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </CabinetLayout>
  )
}
