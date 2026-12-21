/**
 * Геймификация: XP, уровни, серия учёбы и достижения.
 * Все показатели выводятся из уже существующих данных (localStorage),
 * разблокировки достижений фиксируются один раз в bfa-achievements-v1.
 */

export interface RawStats {
  lessonsDone: number
  lessonsDoneAt: string[]
  videosPassed: number
  habitChecks: number
  habitDays: string[]
  goalsDone: number
  eventsCount: number
  txCount: number
}

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

/** Собирает сырые метрики из всех разделов приложения. */
export function collectRawStats(): RawStats {
  // --- учёба ---
  const sessionId = localStorage.getItem('bfa-session-v1')
  const state = readJSON<{
    progress?: Record<string, { lessons?: Record<string, { status?: string; completedAt?: string }>; videos?: Record<string, { passed?: boolean }> }>
  }>('bfa-state-v2', {})
  const progresses = sessionId && state.progress?.[sessionId] ? [state.progress[sessionId]] : Object.values(state.progress ?? {})
  let lessonsDone = 0
  const lessonsDoneAt: string[] = []
  let videosPassed = 0
  for (const p of progresses) {
    for (const l of Object.values(p.lessons ?? {})) {
      if (l.status === 'completed') {
        lessonsDone++
        if (l.completedAt) lessonsDoneAt.push(l.completedAt.slice(0, 10))
      }
    }
    videosPassed += Object.values(p.videos ?? {}).filter((v) => v.passed).length
  }

  // --- привычки ---
  const habitLog = readJSON<Record<string, boolean>>('bfa-habit-log-v1', {})
  const habitDaysSet = new Set<string>()
  let habitChecks = 0
  for (const [k, v] of Object.entries(habitLog)) {
    if (v) {
      habitChecks++
      habitDaysSet.add(k.split('|')[1])
    }
  }

  // --- цели ---
  const goals = readJSON<Array<{ target: number | null; current: number }>>('bfa-goals-v1', [])
  const goalsDone = goals.filter((g) => (g.target ? g.current >= g.target : g.current > 0)).length

  // --- планер и финансы ---
  const eventsCount = readJSON<unknown[]>('bfa-events-v1', []).length
  const txCount = readJSON<unknown[]>('bfa-finance-v1', []).length

  return { lessonsDone, lessonsDoneAt, videosPassed, habitChecks, habitDays: [...habitDaysSet], goalsDone, eventsCount, txCount }
}

// --- XP и уровни ---

export const XP_LESSON = 50
export const XP_VIDEO = 10
export const XP_HABIT = 2
export const XP_GOAL = 100
export const XP_EVENT = 3
export const XP_TX = 1

export function computeXp(s: RawStats): number {
  return s.lessonsDone * XP_LESSON + s.videosPassed * XP_VIDEO + s.habitChecks * XP_HABIT + s.goalsDone * XP_GOAL + s.eventsCount * XP_EVENT + s.txCount * XP_TX
}

/** Порог XP для достижения уровня n (1-based). */
export function xpForLevel(n: number): number {
  return 100 * ((n - 1) * n) / 2 // L2=100, L3=300, L4=600, L5=1000…
}

export interface LevelInfo {
  level: number
  /** XP в текущем уровне. */
  cur: number
  /** XP нужно для следующего уровня. */
  need: number
  pct: number
}

export function levelOf(xp: number): LevelInfo {
  let level = 1
  while (xp >= xpForLevel(level + 1)) level++
  const floor = xpForLevel(level)
  const next = xpForLevel(level + 1)
  return { level, cur: xp - floor, need: next - floor, pct: Math.round(((xp - floor) / (next - floor)) * 100) }
}

/** Дни активности (учёба + привычки) подряд, считая сегодня или вчера. */
export function studyStreak(s: RawStats): number {
  const days = new Set([...s.lessonsDoneAt, ...s.habitDays])
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const today = new Date()
  let start = 0
  if (!days.has(iso(today))) start = 1 // сегодня ещё не отмечался — серия со вчера
  let n = 0
  for (let i = start; i < 3650; i++) {
    const d = new Date(today)
    d.setDate(d.getDate() - i)
    if (days.has(iso(d))) n++
    else break
  }
  return n
}

// --- Достижения ---

export interface AchievementDef {
  id: string
  title: string
  desc: string
  emoji: string
  max: number
  progress: (s: RawStats) => number
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_lesson', title: 'Первый шаг', desc: 'Завершите первую тему', emoji: '🎓', max: 1, progress: (s) => s.lessonsDone },
  { id: 'five_lessons', title: 'Заводила', desc: 'Завершите 5 тем', emoji: '📚', max: 5, progress: (s) => s.lessonsDone },
  { id: 'twenty_lessons', title: 'Знаток', desc: 'Завершите 20 тем', emoji: '🧠', max: 20, progress: (s) => s.lessonsDone },
  { id: 'streak_7', title: 'Неделя огня', desc: '7 дней учёбы или привычек подряд', emoji: '🔥', max: 7, progress: () => 0 /* считается отдельно */ },
  { id: 'streak_30', title: 'Месяц стали', desc: '30 дней активности подряд', emoji: '⚡', max: 30, progress: () => 0 },
  { id: 'habit_30', title: 'Дисциплина', desc: '30 отметок привычек', emoji: '✅', max: 30, progress: (s) => s.habitChecks },
  { id: 'goal_first', title: 'Мечтатель', desc: 'Выполните первую цель', emoji: '🎯', max: 1, progress: (s) => s.goalsDone },
  { id: 'goal_3', title: 'Исполнитель', desc: 'Выполните 3 цели', emoji: '🏆', max: 3, progress: (s) => s.goalsDone },
  { id: 'planner_10', title: 'Планировщик', desc: 'Создайте 10 событий в планере', emoji: '🗓️', max: 10, progress: (s) => s.eventsCount },
  { id: 'tx_10', title: 'Финансист', desc: 'Запишите 10 операций в финансах', emoji: '💰', max: 10, progress: (s) => s.txCount },
]

const ACH_KEY = 'bfa-achievements-v1'

export interface AchievementState {
  unlocked: Record<string, string> // id -> дата разблокировки ISO
  /** Только что разблокированные (за этот показ страницы). */
  fresh: string[]
}

/** Проверяет условия, фиксирует новые разблокировки, возвращает состояние. */
export function evaluateAchievements(s: RawStats, streak: number): AchievementState {
  const prev = readJSON<Record<string, string>>(ACH_KEY, {})
  const next: Record<string, string> = { ...prev }
  const fresh: string[] = []
  for (const a of ACHIEVEMENTS) {
    const val = a.id === 'streak_7' ? streak : a.id === 'streak_30' ? streak : a.progress(s)
    if (val >= a.max && !next[a.id]) {
      next[a.id] = new Date().toISOString()
      fresh.push(a.id)
    }
  }
  if (fresh.length) {
    try {
      localStorage.setItem(ACH_KEY, JSON.stringify(next))
    } catch {
      /* хранилище недоступно */
    }
  }
  return { unlocked: next, fresh }
}
