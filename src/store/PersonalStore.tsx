import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { toast } from 'sonner'
import { useLocalState } from '@/hooks/use-local-state'
import { dayISO, parseISO } from '@/lib/dates'
import { dailyValue, habitDone, nextRepeatDate, toMinutes } from '@/lib/personal'
import { deleteWorkerTransaction, getWorkerSyncKey, listWorkerTransactions, pushWorkerTransaction, requestWorkerSyncKey, setWorkerSyncKey, type WorkerTx } from '@/lib/api'
import { genId } from '@/store/AppStore'
import {
  DEFAULT_SETTINGS, type Account, type AssetDebt, type CategoryRule, type Challenge, type Countdown,
  type FinancialGoal, type FocusSession, type Goal, type Habit, type HabitEntry, type HabitLog,
  type HabitStatus, type PersonalSettings, type PlannedEvent, type Reward, type Subscription,
  type Task, type Transaction,
} from '@/types/personal'

type Setter<T> = Dispatch<SetStateAction<T>>
type NewTransaction = Omit<Transaction, 'id'>

interface PersonalStore {
  habits: Habit[]; setHabits: Setter<Habit[]>
  entries: HabitEntry[]; setEntries: Setter<HabitEntry[]>
  habitLog: HabitLog; setHabitLog: Setter<HabitLog>
  events: PlannedEvent[]; setEvents: Setter<PlannedEvent[]>
  tasks: Task[]; setTasks: Setter<Task[]>
  focusSessions: FocusSession[]; setFocusSessions: Setter<FocusSession[]>
  transactions: Transaction[]
  localTransactions: Transaction[]; setLocalTransactions: Setter<Transaction[]>
  transfers: Transaction[]; setTransfers: Setter<Transaction[]>
  accounts: Account[]; setAccounts: Setter<Account[]>
  assets: AssetDebt[]; setAssets: Setter<AssetDebt[]>
  subscriptions: Subscription[]; setSubscriptions: Setter<Subscription[]>
  rules: CategoryRule[]; setRules: Setter<CategoryRule[]>
  financialGoals: FinancialGoal[]; setFinancialGoals: Setter<FinancialGoal[]>
  goals: Goal[]; setGoals: Setter<Goal[]>
  countdowns: Countdown[]; setCountdowns: Setter<Countdown[]>
  challenges: Challenge[]; setChallenges: Setter<Challenge[]>
  rewards: Reward[]; setRewards: Setter<Reward[]>
  settings: PersonalSettings; setSettings: Setter<PersonalSettings>
  syncKey: string | null
  syncing: boolean
  syncError: string | null
  reloadRemote: () => Promise<void>
  addTransaction: (input: NewTransaction) => Promise<Transaction>
  updateTransaction: (id: string, patch: Partial<Transaction>) => Promise<void>
  deleteTransaction: (transaction: Transaction) => Promise<void>
  addHabitEntry: (input: Omit<HabitEntry, 'id' | 'createdAt'>) => HabitEntry
  removeHabitEntry: (id: string) => void
  markHabit: (habit: Habit, date: string, status: HabitStatus, note?: string, mood?: number) => void
  completeTask: (task: Task) => void
  scheduleTask: (task: Task, date: string, start: string) => void
  requestNotifications: () => Promise<boolean>
}

const PersonalContext = createContext<PersonalStore | null>(null)
const EMPTY_TX_META: Record<string, Partial<Transaction>> = {}

function extraTransactionFields(tx: Transaction): Partial<Transaction> {
  return {
    accountId: tx.accountId, toAccountId: tx.toAccountId, tags: tx.tags, receipt: tx.receipt,
    verified: tx.verified, refundOf: tx.refundOf, splits: tx.splits, goalId: tx.goalId, externalId: tx.externalId,
  }
}

export function PersonalStoreProvider({ children }: { children: ReactNode }) {
  const [habits, setHabits] = useLocalState<Habit[]>('bfa-habits-v1', [])
  const [entries, setEntries] = useLocalState<HabitEntry[]>('bfa-habit-entries-v2', [])
  const [habitLog, setHabitLog] = useLocalState<HabitLog>('bfa-habit-log-v1', {})
  const [events, setEvents] = useLocalState<PlannedEvent[]>('bfa-events-v1', [])
  const [tasks, setTasks] = useLocalState<Task[]>('bfa-tasks-v2', [])
  const [focusSessions, setFocusSessions] = useLocalState<FocusSession[]>('bfa-focus-v2', [])
  const [localTransactions, setLocalTransactions] = useLocalState<Transaction[]>('bfa-finance-v1', [])
  const [transfers, setTransfers] = useLocalState<Transaction[]>('bfa-transfers-v2', [])
  const [txMeta, setTxMeta] = useLocalState<Record<string, Partial<Transaction>>>('bfa-transaction-meta-v2', EMPTY_TX_META)
  const [accounts, setAccounts] = useLocalState<Account[]>('bfa-accounts-v2', [])
  const [assets, setAssets] = useLocalState<AssetDebt[]>('bfa-assets-debts-v2', [])
  const [subscriptions, setSubscriptions] = useLocalState<Subscription[]>('bfa-subscriptions-v2', [])
  const [rules, setRules] = useLocalState<CategoryRule[]>('bfa-category-rules-v2', [])
  const [financialGoals, setFinancialGoals] = useLocalState<FinancialGoal[]>('bfa-financial-goals-v2', [])
  const [goals, setGoals] = useLocalState<Goal[]>('bfa-goals-v1', [])
  const [countdowns, setCountdowns] = useLocalState<Countdown[]>('bfa-countdowns-v2', [])
  const [challenges, setChallenges] = useLocalState<Challenge[]>('bfa-challenges-v2', [])
  const [rewards, setRewards] = useLocalState<Reward[]>('bfa-rewards-v2', [])
  const [storedSettings, setSettings] = useLocalState<PersonalSettings>('bfa-personal-settings-v2', DEFAULT_SETTINGS)
  const entriesRef = useRef(entries)
  entriesRef.current = entries
  const settings = useMemo(() => ({ ...DEFAULT_SETTINGS, ...storedSettings }), [storedSettings])

  const [syncKey, setSyncKey] = useState<string | null>(() => getWorkerSyncKey())
  const [remoteTxs, setRemoteTxs] = useState<WorkerTx[] | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [syncError, setSyncError] = useState<string | null>(null)

  const reloadRemote = useCallback(async () => {
    if (!syncKey) return
    setSyncing(true)
    try {
      setRemoteTxs(await listWorkerTransactions(syncKey))
      setSyncError(null)
    } catch (error) {
      setSyncError(`Серверная синхронизация недоступна: ${(error as Error).message}`)
    } finally {
      setSyncing(false)
    }
  }, [syncKey])

  useEffect(() => {
    if (syncKey) return
    let active = true
    void requestWorkerSyncKey().then((key) => {
      if (!active || !key) return
      setWorkerSyncKey(key)
      setSyncKey(key)
    })
    return () => { active = false }
  }, [syncKey])

  useEffect(() => {
    if (!syncKey) return
    void reloadRemote()
    const timer = window.setInterval(() => void reloadRemote(), 30000)
    return () => window.clearInterval(timer)
  }, [syncKey, reloadRemote])

  const transactions = useMemo<Transaction[]>(() => {
    const base: Transaction[] = (syncKey ? (remoteTxs ?? []) : localTransactions) as Transaction[]
    return [...base.map((tx) => ({ ...tx, ...txMeta[tx.id] })), ...transfers]
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [syncKey, remoteTxs, localTransactions, transfers, txMeta])

  const addTransaction = useCallback(async (input: NewTransaction) => {
    if (input.type === 'transfer') {
      const transfer = { ...input, id: genId('tx') }
      setTransfers((current) => [...current, transfer])
      return transfer
    }
    if (syncKey) {
      const saved = await pushWorkerTransaction(syncKey, {
        type: input.type, amount: input.amount, category: input.category, date: input.date, note: input.note,
      })
      const transaction: Transaction = { ...input, ...saved }
      setRemoteTxs((current) => [...(current ?? []), saved])
      setTxMeta((current) => ({ ...current, [saved.id]: extraTransactionFields(transaction) }))
      return transaction
    }
    const transaction = { ...input, id: genId('tx') }
    setLocalTransactions((current) => [...current, transaction])
    return transaction
  }, [syncKey, setLocalTransactions, setRemoteTxs, setTxMeta, setTransfers])

  const updateTransaction = useCallback(async (id: string, patch: Partial<Transaction>) => {
    const current = transactions.find((tx) => tx.id === id)
    if (!current || current.type === 'transfer') {
      setTransfers((items) => items.map((tx) => tx.id === id ? { ...tx, ...patch } : tx))
      return
    }
    const updated = { ...current, ...patch }
    const baseChanged = (['type', 'amount', 'category', 'date', 'note'] as const).some((key) => patch[key] !== undefined)
    if (syncKey && baseChanged) {
      await deleteWorkerTransaction(syncKey, id)
      const saved = await pushWorkerTransaction(syncKey, {
        type: updated.type as 'income' | 'expense', amount: updated.amount, category: updated.category, date: updated.date, note: updated.note,
      })
      setRemoteTxs((items) => [...(items ?? []).filter((tx) => tx.id !== id), saved])
      setTxMeta((items) => {
        const next = { ...items, [saved.id]: extraTransactionFields(updated) }
        delete next[id]
        return next
      })
      return
    }
    if (syncKey) {
      setTxMeta((items) => ({ ...items, [id]: { ...items[id], ...extraTransactionFields(updated) } }))
    } else {
      setLocalTransactions((items) => items.map((tx) => tx.id === id ? updated : tx))
    }
  }, [transactions, syncKey, setLocalTransactions, setRemoteTxs, setTxMeta, setTransfers])

  const deleteTransaction = useCallback(async (transaction: Transaction) => {
    if (transaction.type === 'transfer') {
      setTransfers((items) => items.filter((tx) => tx.id !== transaction.id))
      return
    }
    if (syncKey) {
      await deleteWorkerTransaction(syncKey, transaction.id)
      setRemoteTxs((items) => (items ?? []).filter((tx) => tx.id !== transaction.id))
      setTxMeta((items) => { const next = { ...items }; delete next[transaction.id]; return next })
    } else {
      setLocalTransactions((items) => items.filter((tx) => tx.id !== transaction.id))
    }
  }, [syncKey, setLocalTransactions, setRemoteTxs, setTxMeta, setTransfers])

  const addHabitEntry = useCallback((input: Omit<HabitEntry, 'id' | 'createdAt'>) => {
    const entry: HabitEntry = { ...input, id: genId('hentry'), createdAt: new Date().toISOString() }
    const nextEntries = [...entriesRef.current, entry]
    entriesRef.current = nextEntries
    setEntries(nextEntries)
    const habit = habits.find((item) => item.id === input.habitId)
    if (habit) {
      const value = dailyValue(nextEntries, habit.id, input.date)
      const done = input.status === 'done' || (habit.kind === 'quit' ? value <= (habit.target ?? 0) : value >= (habit.target ?? 1))
      setHabitLog((current) => {
        const next = { ...current }
        if (done && input.status !== 'fail' && input.status !== 'skip' && input.status !== 'rest') next[`${habit.id}|${input.date}`] = true
        else delete next[`${habit.id}|${input.date}`]
        return next
      })
    }
    return entry
  }, [entries, habits, setEntries, setHabitLog])

  const removeHabitEntry = useCallback((id: string) => {
    const entry = entries.find((item) => item.id === id)
    if (!entry) return
    const nextEntries = entriesRef.current.filter((item) => item.id !== id)
    entriesRef.current = nextEntries
    setEntries(nextEntries)
    const habit = habits.find((item) => item.id === entry.habitId)
    if (habit) {
      const value = dailyValue(nextEntries, habit.id, entry.date)
      const done = habit.kind === 'quit' ? dailyEntriesExist(nextEntries, habit.id, entry.date) && value <= (habit.target ?? 0) : value >= (habit.target ?? 1)
      setHabitLog((current) => {
        const next = { ...current }
        if (done) next[`${habit.id}|${entry.date}`] = true
        else delete next[`${habit.id}|${entry.date}`]
        return next
      })
    }
  }, [entries, habits, setEntries, setHabitLog])

  const markHabit = useCallback((habit: Habit, date: string, status: HabitStatus, note?: string, mood?: number) => {
    const value = status === 'done' ? (habit.target ?? 1) : status === 'fail' && habit.kind === 'quit' ? (habit.target ?? 0) + 1 : 0
    addHabitEntry({ habitId: habit.id, date, value, status, note, mood, source: 'manual' })
  }, [addHabitEntry])

  const completeTask = useCallback((task: Task) => {
    const completedAt = new Date().toISOString()
    setTasks((items) => {
      const next = items.map((item) => item.id === task.id ? { ...item, status: 'done' as const, completedAt } : item)
      if (task.repeat !== 'none') {
        const nextDate = nextRepeatDate(task.dueDate || task.scheduledDate || dayISO(new Date()), task.repeat)
        next.push({ ...task, id: genId('task'), status: 'todo', dueDate: task.dueDate ? nextDate : undefined, scheduledDate: task.scheduledDate ? nextDate : undefined, start: undefined, completedAt: undefined, createdAt: completedAt, subtasks: task.subtasks.map((sub) => ({ ...sub, id: genId('sub'), done: false })) })
      }
      return next
    })
  }, [setTasks])

  const scheduleTask = useCallback((task: Task, date: string, start: string) => {
    const endMinutes = toMinutes(start) + task.durationMin
    const end = `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`
    const eventId = task.eventId ?? genId('evt')
    const event: PlannedEvent = { id: eventId, title: task.title, date, start, end, color: '#a78bfa', taskId: task.id, goalId: task.goalId }
    setEvents((items) => items.some((item) => item.id === eventId) ? items.map((item) => item.id === eventId ? event : item) : [...items, event])
    setTasks((items) => items.map((item) => item.id === task.id ? { ...item, scheduledDate: date, start, eventId, status: item.status === 'inbox' ? 'todo' : item.status } : item))
  }, [setEvents, setTasks])

  const requestNotifications = useCallback(async () => {
    if (!('Notification' in window)) {
      toast.error('Этот браузер не поддерживает системные уведомления')
      return false
    }
    const permission = await Notification.requestPermission()
    const enabled = permission === 'granted'
    setSettings((current) => ({ ...current, notificationsEnabled: enabled }))
    toast[enabled ? 'success' : 'error'](enabled ? 'Уведомления включены' : 'Браузер не разрешил уведомления')
    return enabled
  }, [setSettings])

  /** Напоминания работают, пока приложение открыто. Геолокация запрашивается только при включении настройки. */
  useEffect(() => {
    if (!settings.notificationsEnabled || !('Notification' in window)) return
    const getFired = (): Record<string, string> => {
      try { return JSON.parse(localStorage.getItem('bfa-reminder-fires-v2') || '{}') } catch { return {} }
    }
    const fire = (key: string, message: string) => {
      const current = getFired()
      if (current[key]) return
      current[key] = new Date().toISOString()
      localStorage.setItem('bfa-reminder-fires-v2', JSON.stringify(current))
      toast.info(message)
      if (Notification.permission === 'granted') new Notification('ByteFace', { body: message })
    }
    const tick = () => {
      const now = new Date()
      const today = dayISO(now)
      const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      habits.filter((habit) => !habit.paused && habit.reminder?.enabled).forEach((habit) => {
        const reminder = habit.reminder!
        if (reminder.onlyIfIncomplete && habitDone(habit, entries, habitLog, today)) return
        if (reminder.time === time) fire(`time|${habit.id}|${today}|${time}`, `Время для привычки «${habit.name}»`)
        const previousHabit = habits.find((h) => h.id === reminder.afterHabitId)
        if (previousHabit && habitDone(previousHabit, entries, habitLog, today)) {
          fire(`after|${habit.id}|${today}`, `Продолжите цепочку: «${habit.name}»`)
        }
        if (settings.locationEnabled && reminder.location && navigator.geolocation) {
          navigator.geolocation.getCurrentPosition((position) => {
            const { latitude, longitude } = position.coords
            const radius = reminder.location!.radiusMeters / 1000
            const distance = Math.sqrt(Math.pow((latitude - reminder.location!.lat) * 111, 2) + Math.pow((longitude - reminder.location!.lng) * 85, 2))
            if (distance <= radius) fire(`place|${habit.id}|${today}`, `Вы на месте: «${habit.name}»`)
          }, () => undefined, { timeout: 5000, maximumAge: 300000 })
        }
      })
      tasks.filter((task) => task.status !== 'done' && task.reminderMinutes !== undefined && task.dueDate).forEach((task) => {
        const base = task.start ? `${task.dueDate}T${task.start}:00` : `${task.dueDate}T09:00:00`
        const trigger = new Date(base).getTime() - task.reminderMinutes! * 60000
        if (now.getTime() >= trigger && now.getTime() < trigger + 60000) fire(`task|${task.id}|${task.dueDate}`, `Задача «${task.title}» скоро по плану`)
      })
      subscriptions.filter((sub) => sub.active).forEach((sub) => {
        const days = Math.ceil((parseISO(sub.nextDate).getTime() - parseISO(today).getTime()) / 86400000)
        if (days >= 0 && days <= 3) fire(`sub|${sub.id}|${sub.nextDate}`, `Скоро платёж «${sub.name}»: ${sub.amount.toLocaleString('ru-RU')} ₽`)
      })
    }
    tick()
    const timer = window.setInterval(tick, 30000)
    return () => window.clearInterval(timer)
  }, [settings.notificationsEnabled, settings.locationEnabled, habits, entries, habitLog, tasks, subscriptions])

  const value: PersonalStore = {
    habits, setHabits, entries, setEntries, habitLog, setHabitLog, events, setEvents, tasks, setTasks,
    focusSessions, setFocusSessions, transactions, localTransactions, setLocalTransactions, transfers, setTransfers,
    accounts, setAccounts, assets, setAssets, subscriptions, setSubscriptions, rules, setRules,
    financialGoals, setFinancialGoals, goals, setGoals, countdowns, setCountdowns, challenges, setChallenges,
    rewards, setRewards, settings, setSettings, syncKey, syncing, syncError, reloadRemote,
    addTransaction, updateTransaction, deleteTransaction, addHabitEntry, removeHabitEntry, markHabit,
    completeTask, scheduleTask, requestNotifications,
  }
  return <PersonalContext.Provider value={value}>{children}</PersonalContext.Provider>
}

function dailyEntriesExist(entries: HabitEntry[], habitId: string, date: string) {
  return entries.some((entry) => entry.habitId === habitId && entry.date === date)
}

export function usePersonal() {
  const context = useContext(PersonalContext)
  if (!context) throw new Error('usePersonal должен быть внутри PersonalStoreProvider')
  return context
}
