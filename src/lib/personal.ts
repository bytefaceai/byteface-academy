import { addDays, addMonths, dayISO, parseISO } from '@/lib/dates'
import type {
  Account, AssetDebt, FinancialGoal, Goal, Habit, HabitEntry, HabitLog, HabitStatus,
  PlannedEvent, Subscription, Task, Transaction,
} from '@/types/personal'

export const money = (value: number) => `${Math.round(value).toLocaleString('ru-RU')} ₽`
export const clamp = (value: number, min = 0, max = 100) => Math.min(max, Math.max(min, value))
export const cx = (...values: Array<string | false | null | undefined>) => values.filter(Boolean).join(' ')

export function downloadFile(name: string, content: string | Blob, type = 'text/plain;charset=utf-8') {
  const blob = typeof content === 'string' ? new Blob([content], { type }) : content
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function fileToDataUrl(file: File, maxBytes = 1_500_000): Promise<string> {
  if (file.size > maxBytes) return Promise.reject(new Error('Файл больше 1,5 МБ. Сожмите его перед прикреплением.'))
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'))
    reader.readAsDataURL(file)
  })
}

export function dailyEntries(entries: HabitEntry[], habitId: string, date: string) {
  return entries.filter((entry) => entry.habitId === habitId && entry.date === date)
}

export function dailyValue(entries: HabitEntry[], habitId: string, date: string) {
  return dailyEntries(entries, habitId, date).reduce((sum, entry) => sum + (Number(entry.value) || 0), 0)
}

export function habitStatus(habit: Habit, entries: HabitEntry[], log: HabitLog, date: string): HabitStatus | null {
  if (log[`${habit.id}|${date}`]) return 'done'
  const list = dailyEntries(entries, habit.id, date)
  if (!list.length) return null
  const explicit = [...list].reverse().find((entry) => entry.status && entry.status !== 'partial')
  if (explicit?.status) return explicit.status
  const value = dailyValue(entries, habit.id, date)
  if (habit.kind === 'quit') return value <= (habit.target ?? 0) ? 'done' : 'fail'
  return value >= (habit.target ?? 1) ? 'done' : value > 0 ? 'partial' : null
}

export function habitDone(habit: Habit, entries: HabitEntry[], log: HabitLog, date: string) {
  return habitStatus(habit, entries, log, date) === 'done'
}

export function habitProgress(habit: Habit, entries: HabitEntry[], log: HabitLog, date: string) {
  if (habitDone(habit, entries, log, date)) return 100
  const value = dailyValue(entries, habit.id, date)
  if (habit.kind === 'quit') return 0
  return clamp(Math.round((value / Math.max(habit.target ?? 1, 1)) * 100))
}

/** Skip/rest защищают серию: день не увеличивает её, но и не обрывает. */
export function habitStreak(habit: Habit, entries: HabitEntry[], log: HabitLog, today = new Date()) {
  let streak = 0
  const todayIso = dayISO(today)
  const todayStatus = habitStatus(habit, entries, log, todayIso)
  for (let offset = todayStatus === 'done' || todayStatus === 'skip' || todayStatus === 'rest' ? 0 : 1; offset < 3650; offset++) {
    const status = habitStatus(habit, entries, log, dayISO(addDays(today, -offset)))
    if (status === 'done') streak++
    else if (status === 'skip' || status === 'rest' || (offset === 0 && status === null)) continue
    else break
  }
  return streak
}

export function bestHabitStreak(habit: Habit, entries: HabitEntry[], log: HabitLog) {
  const dates = new Set<string>([
    ...entries.filter((entry) => entry.habitId === habit.id).map((entry) => entry.date),
    ...Object.keys(log).filter((key) => key.startsWith(`${habit.id}|`)).map((key) => key.split('|')[1]),
  ])
  let best = 0
  let current = 0
  let previous: string | null = null
  for (const date of [...dates].sort()) {
    const status = habitStatus(habit, entries, log, date)
    if (status === 'skip' || status === 'rest') continue
    if (status === 'done') {
      current = previous && dayISO(addDays(parseISO(previous), 1)) === date ? current + 1 : 1
      best = Math.max(best, current)
      previous = date
    } else {
      current = 0
      previous = null
    }
  }
  return best
}

export function nextRepeatDate(date: string, repeat: Task['repeat']) {
  const base = parseISO(date)
  if (repeat === 'daily') return dayISO(addDays(base, 1))
  if (repeat === 'weekly') return dayISO(addDays(base, 7))
  if (repeat === 'monthly') return dayISO(addMonths(base, 1))
  return date
}

export const toMinutes = (time: string) => {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}
export const toTime = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

/** Раскладывает задачи в свободные 30-минутные слоты с учётом событий. */
export function autoSchedule(tasks: Task[], events: PlannedEvent[], date: string, workStart = '09:00', workEnd = '18:00') {
  const candidates = tasks.filter((task) => task.status !== 'done' && task.status !== 'inbox' && !task.start && (!task.dueDate || task.dueDate >= date))
  const rank = { urgent: 0, high: 1, medium: 2, low: 3 }
  candidates.sort((a, b) => rank[a.priority] - rank[b.priority] || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'))
  const fixed = events.filter((event) => event.date === date && event.start && !event.taskId)
  const result: Array<{ task: Task; start: string; end: string }> = []
  for (const task of candidates) {
    let placed = false
    for (let start = toMinutes(workStart); start + task.durationMin <= toMinutes(workEnd); start += 15) {
      const end = start + task.durationMin
      const overlaps = [...fixed, ...result.map((item) => ({ date, start: item.start, end: item.end }))].some((event) => {
        const eventStart = toMinutes(event.start!)
        const eventEnd = event.end ? toMinutes(event.end) : eventStart + 60
        return start < eventEnd && end > eventStart
      })
      if (!overlaps) {
        result.push({ task, start: toTime(start), end: toTime(end) })
        placed = true
        break
      }
    }
    if (!placed) {
      const scheduledIds = new Set(result.map((item) => item.task.id))
      return { scheduled: result, unscheduled: candidates.filter((task) => !scheduledIds.has(task.id)) }
    }
  }
  return { scheduled: result, unscheduled: [] as Task[] }
}

export function accountBalance(account: Account, transactions: Transaction[]) {
  return account.openingBalance + transactions.reduce((sum, tx) => {
    if (tx.accountId === account.id) {
      if (tx.type === 'income') return sum + tx.amount
      if (tx.type === 'expense' || tx.type === 'transfer') return sum - tx.amount
    }
    if (tx.type === 'transfer' && tx.toAccountId === account.id) return sum + tx.amount
    return sum
  }, 0)
}

export function netWorth(accounts: Account[], assets: AssetDebt[], transactions: Transaction[]) {
  const accountTotal = accounts.reduce((sum, account) => sum + accountBalance(account, transactions), 0)
  const assetTotal = assets.filter((item) => item.kind === 'asset').reduce((sum, item) => sum + item.value, 0)
  const debtTotal = assets.filter((item) => item.kind === 'debt').reduce((sum, item) => sum + item.value, 0)
  return accountTotal + assetTotal - debtTotal
}

export function goalCurrent(goal: FinancialGoal, transactions: Transaction[]) {
  const linked = transactions.filter((tx) => tx.goalId === goal.id).reduce((sum, tx) => sum + tx.amount, 0)
  const savings = Math.max(0, transactions.reduce((sum, tx) => sum + (tx.type === 'income' ? tx.amount : tx.type === 'expense' ? -tx.amount : 0), 0))
  return goal.current + linked + (goal.autoFromSavings ? savings : 0)
}

export function detectSubscriptions(transactions: Transaction[]): Subscription[] {
  const groups = new Map<string, Transaction[]>()
  transactions.filter((tx) => tx.type === 'expense').forEach((tx) => {
    const key = `${(tx.note || tx.category).trim().toLowerCase()}|${Math.round(tx.amount)}`
    groups.set(key, [...(groups.get(key) ?? []), tx])
  })
  const detected: Subscription[] = []
  groups.forEach((items) => {
    const dates = [...new Set(items.map((tx) => tx.date))].sort()
    if (dates.length < 2) return
    const intervals = dates.slice(1).map((date, index) => Math.round((parseISO(date).getTime() - parseISO(dates[index]).getTime()) / 86400000))
    const monthly = intervals.filter((days) => days >= 25 && days <= 35).length
    const yearly = intervals.filter((days) => days >= 350 && days <= 380).length
    if (!monthly && !yearly) return
    const last = items[items.length - 1]
    const interval = yearly > monthly ? 'yearly' : 'monthly'
    detected.push({
      id: `detected_${last.id}`,
      name: last.note || last.category,
      amount: last.amount,
      category: last.category,
      nextDate: dayISO(interval === 'yearly' ? addMonths(parseISO(last.date), 12) : addMonths(parseISO(last.date), 1)),
      interval,
      active: true,
      autoDetected: true,
    })
  })
  return detected
}

export function debtPlan(debt: AssetDebt, monthlyPayment: number, extraPayment = 0) {
  let balance = debt.value
  let months = 0
  let interest = 0
  const payment = monthlyPayment + extraPayment
  const schedule: Array<{ month: number; balance: number; interest: number }> = []
  if (payment <= 0) return { months: 0, interest: 0, schedule, possible: false }
  while (balance > 0.01 && months < 600) {
    const monthlyInterest = balance * ((debt.interestRate ?? 0) / 100 / 12)
    interest += monthlyInterest
    balance = Math.max(0, balance + monthlyInterest - payment)
    months++
    if (months <= 60 || months % 12 === 0) schedule.push({ month: months, balance: Math.round(balance), interest: Math.round(interest) })
    if (monthlyInterest >= payment && balance > 0) return { months, interest, schedule, possible: false }
  }
  return { months, interest, schedule, possible: balance <= 0.01 }
}

export function linkedGoalCurrent(goal: Goal, tasks: Task[], events: PlannedEvent[], financialGoals: FinancialGoal[], transactions: Transaction[], entries: HabitEntry[]) {
  if (goal.linkedFinanceGoalId) {
    const financial = financialGoals.find((item) => item.id === goal.linkedFinanceGoalId)
    if (financial) return goalCurrent(financial, transactions)
  }
  if (!goal.autoFromLinks) return goal.current
  if (goal.linkedHabitIds?.length) return entries.filter((entry) => goal.linkedHabitIds!.includes(entry.habitId)).reduce((sum, entry) => sum + entry.value, 0)
  if (goal.linkedTaskIds?.length) return tasks.filter((task) => goal.linkedTaskIds!.includes(task.id) && task.status === 'done').length
  if (goal.linkedEventIds?.length) return events.filter((event) => goal.linkedEventIds!.includes(event.id) && event.date <= dayISO(new Date())).length
  return goal.current
}

export function moodCorrelation(habit: Habit, entries: HabitEntry[]) {
  const own = entries.filter((entry) => entry.habitId === habit.id && entry.mood)
  const groups = new Map<number, { total: number; done: number }>()
  own.forEach((entry) => {
    const current = groups.get(entry.mood!) ?? { total: 0, done: 0 }
    current.total++
    if (entry.status === 'done' || (habit.kind === 'quit' ? entry.value <= (habit.target ?? 0) : entry.value >= (habit.target ?? 1))) current.done++
    groups.set(entry.mood!, current)
  })
  return [...groups.entries()].map(([mood, data]) => ({ mood, ...data, rate: Math.round(data.done / data.total * 100) })).sort((a, b) => a.mood - b.mood)
}

export function daysUntil(date: string) {
  const today = parseISO(dayISO(new Date()))
  return Math.ceil((parseISO(date).getTime() - today.getTime()) / 86400000)
}
