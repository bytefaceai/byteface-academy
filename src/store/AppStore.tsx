import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { SEED, iso, now, PRO_PASS_THRESHOLD } from '@/data/seed'
import { registerTelegramUser } from '@/lib/api'
import type {
  AppState, Block, BlockPayload, BlockType, Direction, Lesson, Payment, Progress, User,
} from '@/types'

const STATE_KEY = 'bfa-state-v2'
const SESSION_KEY = 'bfa-session-v1'

/** Профиль, который присылает Telegram Login Widget после подтверждения входа. */
export interface TelegramProfile {
  id: number
  first_name: string
  last_name?: string
  username?: string
  photo_url?: string
  auth_date?: number
  hash?: string
}

function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STATE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as AppState
      if (parsed && Array.isArray(parsed.directions) && Array.isArray(parsed.lessons)) return parsed
    }
  } catch {
    /* повреждённое состояние — пересоздаём из сида */
  }
  return SEED
}

let idSeq = 0
export const genId = (p: string) => `${p}_${Date.now().toString(36)}_${(idSeq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`

function emptyProgress(): Progress {
  return { lessons: {}, videos: {}, opened: {} }
}

interface StoreShape {
  state: AppState
  currentUser: User | null
  login: (userId: string) => void
  /** Вход через Telegram Login Widget: создаёт ученика по telegramId или обновляет профиль. */
  loginWithTelegram: (tg: TelegramProfile) => void
  logout: () => void
  // селекторы
  lessonsOf: (directionId: string, includeDrafts: boolean) => Lesson[]
  blocksOf: (lessonId: string) => Block[]
  progressOf: (userId: string) => Progress
  directionProgress: (userId: string, directionId: string) => { percent: number; completed: number; total: number }
  lessonState: (userId: string, lessonId: string) => 'not_started' | 'in_progress' | 'completed'
  lessonPercent: (userId: string, lessonId: string) => number
  isSubActive: (userId: string) => boolean
  // действия ученика
  recordVideoTick: (userId: string, blockId: string, durationSec: number, positionSec: number, watchedDelta: number) => void
  markOpened: (userId: string, blockId: string) => void
  markLessonCompleted: (userId: string, lessonId: string) => void
  payLite: (userId: string) => 'success'
  /** Применяет подтверждённый сервером платный доступ (оплата через Tribute). */
  applyEntitlement: (userId: string, plan: 'lite' | 'pro', until: string, payments: { id: string; name?: string; amount?: number | null; currency?: string; date?: string; status?: string }[]) => void
  // действия администратора
  saveDirection: (dir: Direction) => void
  addDirection: () => string
  deleteDirection: (id: string) => void
  saveLesson: (lesson: Lesson) => void
  addLesson: (directionId: string) => string
  deleteLesson: (id: string) => void
  addBlock: (lessonId: string, type: BlockType) => void
  updateBlock: (blockId: string, payload: BlockPayload) => void
  deleteBlock: (blockId: string) => void
  moveBlock: (blockId: string, delta: -1 | 1) => void
  extendUser: (userId: string, days: number) => void
}

const StoreCtx = createContext<StoreShape | null>(null)

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(loadState)
  const [sessionId, setSessionId] = useState<string | null>(() => localStorage.getItem(SESSION_KEY))

  useEffect(() => {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state))
    } catch {
      /* квота — не критично для демо */
    }
  }, [state])

  const currentUser = useMemo(() => state.users.find((u) => u.id === sessionId) ?? null, [state.users, sessionId])

  const login = useCallback((userId: string) => {
    setSessionId(userId)
    localStorage.setItem(SESSION_KEY, userId)
    setState((s) => ({
      ...s,
      users: s.users.map((u) => (u.id === userId ? { ...u, lastLoginAt: iso(now()) } : u)),
    }))
  }, [])

  const loginWithTelegram = useCallback((tg: TelegramProfile) => {
    const name = [tg.first_name, tg.last_name].filter(Boolean).join(' ').trim()
      || tg.username || `Пользователь ${tg.id}`
    const existing = state.users.find((u) => u.telegramId === tg.id)
    const userId = existing?.id ?? genId('u')
    setSessionId(userId)
    localStorage.setItem(SESSION_KEY, userId)
    try {
      localStorage.setItem('bfa-tg-payload', JSON.stringify(tg))
    } catch {
      /* квота — не критично */
    }
    setState((s) => {
      const ex = s.users.find((u) => u.telegramId === tg.id)
      if (ex) {
        return {
          ...s,
          users: s.users.map((u) =>
            u.telegramId === tg.id
              ? {
                  ...u,
                  name,
                  username: tg.username ?? u.username,
                  photoUrl: tg.photo_url ?? u.photoUrl,
                  lastLoginAt: iso(now()),
                }
              : u,
          ),
        }
      }
      const nu: User = {
        id: userId,
        telegramId: tg.id,
        name,
        username: tg.username ?? '',
        role: 'student',
        photoUrl: tg.photo_url,
        registeredAt: iso(now()),
        lastLoginAt: iso(now()),
      }
      return { ...s, users: [...s.users, nu] }
    })
    void registerTelegramUser({ ...tg })
  }, [state.users])

  const logout = useCallback(() => {
    setSessionId(null)
    localStorage.removeItem(SESSION_KEY)
    localStorage.removeItem('bfa-tg-payload')
    localStorage.removeItem('bfa-worker-sync-v1')
    localStorage.removeItem('bfa-auth-verified')
  }, [])

  const lessonsOf = useCallback(
    (directionId: string, includeDrafts: boolean) =>
      state.lessons
        .filter((l) => l.directionId === directionId && (includeDrafts || l.status === 'published'))
        .sort((a, b) => a.order - b.order),
    [state.lessons],
  )

  const blocksOf = useCallback(
    (lessonId: string) => state.blocks.filter((b) => b.lessonId === lessonId).sort((a, b) => a.order - b.order),
    [state.blocks],
  )

  const progressOf = useCallback((userId: string) => state.progress[userId] ?? emptyProgress(), [state.progress])

  /** Правила засчитывания (временное допущение из ТЗ):
   *  - все видеоблоки — по 90% фактического просмотра;
   *  - текст/изображение/файл — открыты учеником. */
  const computeLessonCompleted = useCallback(
    (progress: Progress, lessonId: string) => {
      const bs = state.blocks.filter((b) => b.lessonId === lessonId)
      const videos = bs.filter((b) => b.type === 'video')
      const others = bs.filter((b) => b.type !== 'video')
      const videosOk =
        videos.length > 0 && videos.every((v) => progress.videos[v.id]?.passed)
      const othersOk = others.every((b) => progress.opened[b.id])
      return { hasVideo: videos.length > 0, videosOk, othersOk, completed: videos.length > 0 ? videosOk && othersOk : false }
    },
    [state.blocks],
  )

  const lessonPercent = useCallback(
    (userId: string, lessonId: string) => {
      const p = progressOf(userId)
      if (p.lessons[lessonId]?.status === 'completed') return 100
      const bs = state.blocks.filter((b) => b.lessonId === lessonId)
      if (bs.length === 0) return 0
      let sum = 0
      bs.forEach((b) => {
        if (b.type === 'video') {
          const dur = b.payload.durationSec ?? 300
          const v = p.videos[b.id]
          sum += Math.min(1, (v?.watchedSec ?? 0) / (dur * PRO_PASS_THRESHOLD)) * 100
        } else {
          sum += p.opened[b.id] ? 100 : 0
        }
      })
      return Math.round(sum / bs.length)
    },
    [progressOf, state.blocks],
  )

  const lessonState = useCallback(
    (userId: string, lessonId: string): 'not_started' | 'in_progress' | 'completed' => {
      const p = progressOf(userId)
      if (p.lessons[lessonId]?.status === 'completed') return 'completed'
      return lessonPercent(userId, lessonId) > 0 ? 'in_progress' : 'not_started'
    },
    [progressOf, lessonPercent],
  )

  const directionProgress = useCallback(
    (userId: string, directionId: string) => {
      const ls = lessonsOf(directionId, false)
      const total = ls.length
      const completed = ls.filter((l) => lessonState(userId, l.id) === 'completed').length
      return { percent: total === 0 ? 0 : Math.round((completed / total) * 100), completed, total }
    },
    [lessonsOf, lessonState],
  )

  const isSubActive = useCallback(
    (userId: string) => {
      const sub = state.subscriptions[userId]
      if (!sub || sub.status !== 'active') return false
      return new Date(sub.endsAt).getTime() > now()
    },
    [state.subscriptions],
  )

  const mutateProgress = useCallback((userId: string, fn: (p: Progress) => Progress) => {
    setState((s) => {
      const base = s.progress[userId] ?? emptyProgress()
      return { ...s, progress: { ...s.progress, [userId]: fn(structuredClone(base)) } }
    })
  }, [])

  const recordVideoTick = useCallback(
    (userId: string, blockId: string, durationSec: number, positionSec: number, watchedDelta: number) => {
      mutateProgress(userId, (p) => {
        const cur = p.videos[blockId] ?? { positionSec: 0, watchedSec: 0, passed: false }
        const watchedSec = Math.min(durationSec, cur.watchedSec + watchedDelta)
        p.videos[blockId] = {
          positionSec: Math.max(0, Math.min(durationSec, positionSec)),
          watchedSec,
          passed: watchedSec >= durationSec * PRO_PASS_THRESHOLD,
        }
        return p
      })
      // автоматическая отметка урока, если правила выполнены
      setState((s) => {
        const block = s.blocks.find((b) => b.id === blockId)
        if (!block) return s
        const p = s.progress[userId] ?? emptyProgress()
        if (p.lessons[block.lessonId]?.status === 'completed') return s
        const rule = computeLessonCompleted(p, block.lessonId)
        if (!rule.completed) return s
        p.lessons[block.lessonId] = { status: 'completed', completedAt: iso(now()) }
        return { ...s, progress: { ...s.progress, [userId]: p } }
      })
    },
    [mutateProgress, computeLessonCompleted],
  )

  const markOpened = useCallback(
    (userId: string, blockId: string) => {
      mutateProgress(userId, (p) => {
        p.opened[blockId] = true
        return p
      })
      setState((s) => {
        const block = s.blocks.find((b) => b.id === blockId)
        if (!block) return s
        const p = s.progress[userId] ?? emptyProgress()
        if (p.opened[blockId] && p.lessons[block.lessonId]?.status === 'completed') return s
        const rule = computeLessonCompleted(p, block.lessonId)
        if (!rule.completed) return s
        p.lessons[block.lessonId] = { status: 'completed', completedAt: iso(now()) }
        return { ...s, progress: { ...s.progress, [userId]: p } }
      })
    },
    [mutateProgress, computeLessonCompleted],
  )

  const markLessonCompleted = useCallback(
    (userId: string, lessonId: string) => {
      mutateProgress(userId, (p) => {
        p.lessons[lessonId] = { status: 'completed', completedAt: iso(now()) }
        return p
      })
    },
    [mutateProgress],
  )

  const payLite = useCallback((userId: string) => {
    setState((s) => {
      const t = now()
      const cur = s.subscriptions[userId]
      const base = cur && new Date(cur.endsAt).getTime() > t ? new Date(cur.endsAt).getTime() : t
      const endsAt = iso(base + 30 * 24 * 3600 * 1000)
      const payment: Payment = {
        id: genId('pay'),
        userId,
        plan: 'lite',
        amount: 1000,
        status: 'succeeded',
        providerId: `cl_demo_${t.toString(36)}`,
        createdAt: iso(t),
      }
      return {
        ...s,
        payments: [payment, ...s.payments],
        subscriptions: {
          ...s.subscriptions,
          [userId]: { userId, plan: 'lite', status: 'active', startedAt: cur?.startedAt ?? iso(t), endsAt, source: 'payment' },
        },
      }
    })
    return 'success'
  }, [])

  const applyEntitlement = useCallback((userId: string, plan: 'lite' | 'pro', until: string, payments: { id: string; name?: string; amount?: number | null; currency?: string; date?: string; status?: string }[]) => {
    setState((s) => {
      const untilMs = new Date(until).getTime()
      if (Number.isNaN(untilMs)) return s
      const cur = s.subscriptions[userId]
      if (cur && new Date(cur.endsAt).getTime() >= untilMs && cur.plan === plan) {
        // доступ уже применён — только докидываем недостающие платежи
        const known = new Set(s.payments.map((p) => p.providerId))
        const fresh = payments
          .filter((p) => p.status === 'ok' && !known.has(`trb_${p.id}`))
          .map((p) => ({
            id: genId('pay'), userId, plan,
            amount: p.amount ?? 0,
            status: 'succeeded' as const,
            providerId: `trb_${p.id}`,
            createdAt: p.date ? new Date(p.date).toISOString() : iso(now()),
          }))
        return fresh.length ? { ...s, payments: [...fresh, ...s.payments] } : s
      }
      const fresh = payments
        .filter((p) => p.status === 'ok' && !s.payments.some((x) => x.providerId === `trb_${p.id}`))
        .map((p) => ({
          id: genId('pay'), userId, plan,
          amount: p.amount ?? 0,
          status: 'succeeded' as const,
          providerId: `trb_${p.id}`,
          createdAt: p.date ? new Date(p.date).toISOString() : iso(now()),
        }))
      return {
        ...s,
        payments: [...fresh, ...s.payments],
        subscriptions: {
          ...s.subscriptions,
          [userId]: {
            userId, plan,
            status: 'active' as const,
            startedAt: cur?.startedAt ?? iso(now()),
            endsAt: new Date(untilMs).toISOString(),
            source: 'payment' as const,
          },
        },
      }
    })
  }, [])

  // ---------- Админские действия ----------
  const saveDirection = useCallback((dir: Direction) => {
    setState((s) => ({ ...s, directions: s.directions.map((d) => (d.id === dir.id ? dir : d)) }))
  }, [])

  const addDirection = useCallback(() => {
    const id = genId('dir')
    setState((s) => {
      const order = Math.max(0, ...s.directions.map((d) => d.order)) + 1
      const dir: Direction = {
        id,
        title: `Направление ${order}`,
        description: '',
        cover: (order - 1) % 10,
        order,
        status: 'published',
      }
      return { ...s, directions: [...s.directions, dir] }
    })
    return id
  }, [])

  const deleteDirection = useCallback((id: string) => {
    setState((s) => {
      const lessonIds = s.lessons.filter((l) => l.directionId === id).map((l) => l.id)
      return {
        ...s,
        directions: s.directions.filter((d) => d.id !== id),
        lessons: s.lessons.filter((l) => l.directionId !== id),
        blocks: s.blocks.filter((b) => !lessonIds.includes(b.lessonId)),
      }
    })
  }, [])

  const saveLesson = useCallback((lesson: Lesson) => {
    setState((s) => ({ ...s, lessons: s.lessons.map((l) => (l.id === lesson.id ? lesson : l)) }))
  }, [])

  const addLesson = useCallback((directionId: string) => {
    const id = genId('les')
    setState((s) => {
      const order = Math.max(0, ...s.lessons.filter((l) => l.directionId === directionId).map((l) => l.order)) + 1
      const lesson: Lesson = { id, directionId, title: `Урок ${order}`, order, status: 'draft' }
      return { ...s, lessons: [...s.lessons, lesson] }
    })
    return id
  }, [])

  const deleteLesson = useCallback((id: string) => {
    setState((s) => ({
      ...s,
      lessons: s.lessons.filter((l) => l.id !== id),
      blocks: s.blocks.filter((b) => b.lessonId !== id),
    }))
  }, [])

  const addBlock = useCallback((lessonId: string, type: BlockType) => {
    setState((s) => {
      const order = Math.max(0, ...s.blocks.filter((b) => b.lessonId === lessonId).map((b) => b.order)) + 1
      const payloads: Record<BlockType, BlockPayload> = {
        video: { heading: 'Видео', durationSec: 300 },
        text: { heading: 'Текст', text: 'Новый текстовый блок.' },
        image: { heading: 'Изображение' },
        file: { heading: 'Файл', fileName: 'material.txt', note: '' },
      }
      const block: Block = { id: genId('blk'), lessonId, type, order, payload: payloads[type] }
      return { ...s, blocks: [...s.blocks, block] }
    })
  }, [])

  const updateBlock = useCallback((blockId: string, payload: BlockPayload) => {
    setState((s) => ({
      ...s,
      blocks: s.blocks.map((b) => (b.id === blockId ? { ...b, payload: { ...b.payload, ...payload } } : b)),
    }))
  }, [])

  const deleteBlock = useCallback((blockId: string) => {
    setState((s) => ({ ...s, blocks: s.blocks.filter((b) => b.id !== blockId) }))
  }, [])

  const moveBlock = useCallback((blockId: string, delta: -1 | 1) => {
    setState((s) => {
      const block = s.blocks.find((b) => b.id === blockId)
      if (!block) return s
      const siblings = s.blocks.filter((b) => b.lessonId === block.lessonId).sort((a, b) => a.order - b.order)
      const idx = siblings.findIndex((b) => b.id === blockId)
      const swapWith = siblings[idx + delta]
      if (!swapWith) return s
      const newOrder = swapWith.order
      return {
        ...s,
        blocks: s.blocks.map((b) => {
          if (b.id === blockId) return { ...b, order: newOrder }
          if (b.id === swapWith.id) return { ...b, order: block.order }
          return b
        }),
      }
    })
  }, [])

  const extendUser = useCallback((userId: string, days: number) => {
    setState((s) => {
      const t = now()
      const cur = s.subscriptions[userId]
      const base = cur && new Date(cur.endsAt).getTime() > t ? new Date(cur.endsAt).getTime() : t
      return {
        ...s,
        subscriptions: {
          ...s.subscriptions,
          [userId]: {
            userId,
            plan: 'lite',
            status: 'active',
            startedAt: cur?.startedAt ?? iso(t),
            endsAt: iso(base + days * 24 * 3600 * 1000),
            source: 'manual',
          },
        },
      }
    })
  }, [])

  const value: StoreShape = {
    state, currentUser, login, loginWithTelegram, logout,
    lessonsOf, blocksOf, progressOf, directionProgress, lessonState, lessonPercent, isSubActive,
    recordVideoTick, markOpened, markLessonCompleted, payLite, applyEntitlement,
    saveDirection, addDirection, deleteDirection, saveLesson, addLesson, deleteLesson,
    addBlock, updateBlock, deleteBlock, moveBlock, extendUser,
  }

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>
}

export function useStore(): StoreShape {
  const ctx = useContext(StoreCtx)
  if (!ctx) throw new Error('useStore вне провайдера')
  return ctx
}
