export type ISODate = string
export type LifeArea = 'health' | 'work' | 'learning' | 'relationships' | 'finance' | 'personal'
export type DayPart = 'morning' | 'day' | 'evening'
export type HabitStatus = 'done' | 'partial' | 'skip' | 'fail' | 'rest'
export type HealthMetric = 'steps' | 'sleep' | 'water' | 'workout'

export interface HabitLocation {
  label: string
  lat: number
  lng: number
  radiusMeters: number
}

export interface HabitReminder {
  enabled: boolean
  time?: string
  afterHabitId?: string
  onlyIfIncomplete: boolean
  location?: HabitLocation
}

export interface Habit {
  id: string
  name: string
  color: string
  goalDays: number
  durationDays?: number
  createdAt: string
  kind?: 'build' | 'quit'
  target?: number
  unit?: string
  area?: LifeArea
  dayPart?: DayPart
  paused?: boolean
  pauseUntil?: ISODate
  reminder?: HabitReminder
  timer?: {
    enabled: boolean
    mode: 'stopwatch' | 'pomodoro'
    focusMinutes: number
    breakMinutes: number
  }
  health?: {
    metric: HealthMetric
    threshold: number
  }
  goalId?: string
}

export interface HabitEntry {
  id: string
  habitId: string
  date: ISODate
  value: number
  status?: HabitStatus
  note?: string
  mood?: number
  photo?: string
  createdAt: string
  source: 'manual' | 'timer' | 'health' | 'voice'
}

export type HabitLog = Record<string, boolean>

export interface Attachment {
  id: string
  name: string
  type: string
  dataUrl: string
}

export interface Subtask {
  id: string
  title: string
  done: boolean
}

export type TaskStatus = 'inbox' | 'todo' | 'in_progress' | 'done'
export type TaskPriority = 'urgent' | 'high' | 'medium' | 'low'

export interface Task {
  id: string
  title: string
  notes?: string
  status: TaskStatus
  priority: TaskPriority
  tags: string[]
  durationMin: number
  actualMin?: number
  dueDate?: ISODate
  scheduledDate?: ISODate
  start?: string
  reminderMinutes?: number
  subtasks: Subtask[]
  attachments: Attachment[]
  repeat: 'none' | 'daily' | 'weekly' | 'monthly'
  important: boolean
  urgent: boolean
  createdAt: string
  completedAt?: string
  goalId?: string
  eventId?: string
}

export interface PlannedEvent {
  id: string
  title: string
  date: ISODate
  start: string | null
  end: string | null
  color: string
  notes?: string
  location?: string
  taskId?: string
  goalId?: string
  externalUid?: string
}

export interface FocusSession {
  id: string
  taskId?: string
  habitId?: string
  startedAt: string
  endedAt: string
  plannedMin: number
  actualMin: number
  mode: 'focus' | 'stopwatch' | 'pomodoro'
}

export type TransactionType = 'income' | 'expense' | 'transfer'
export interface TransactionSplit {
  id: string
  category: string
  amount: number
}

export interface Transaction {
  id: string
  type: TransactionType
  amount: number
  category: string
  date: ISODate
  note?: string
  accountId?: string
  toAccountId?: string
  tags?: string[]
  receipt?: string
  verified?: boolean
  refundOf?: string
  splits?: TransactionSplit[]
  goalId?: string
  externalId?: string
}

export interface Account {
  id: string
  name: string
  type: 'cash' | 'card' | 'bank' | 'savings' | 'investment' | 'other'
  openingBalance: number
  color: string
}

export interface AssetDebt {
  id: string
  kind: 'asset' | 'debt'
  name: string
  value: number
  interestRate?: number
  minimumPayment?: number
  dueDate?: ISODate
}

export interface Subscription {
  id: string
  name: string
  amount: number
  category: string
  nextDate: ISODate
  interval: 'weekly' | 'monthly' | 'quarterly' | 'yearly'
  accountId?: string
  active: boolean
  autoDetected?: boolean
}

export interface CategoryRule {
  id: string
  keyword: string
  category: string
}

export interface FinancialGoal {
  id: string
  title: string
  target: number
  current: number
  deadline?: ISODate
  monthlyContribution: number
  autoFromSavings: boolean
  accountId?: string
}

export interface Goal {
  id: string
  title: string
  color: string
  deadline: string | null
  target: number | null
  unit: string
  current: number
  linkedHabitIds?: string[]
  linkedTaskIds?: string[]
  linkedEventIds?: string[]
  linkedFinanceGoalId?: string
  autoFromLinks?: boolean
}

export interface Countdown {
  id: string
  title: string
  date: ISODate
  color: string
}

export interface Challenge {
  id: string
  title: string
  habitId: string
  startDate: ISODate
  days: number
  participants: Array<{ id: string; name: string; progress: number }>
  cheers: string[]
}

export interface Reward {
  id: string
  title: string
  targetStreak: number
  habitId?: string
  claimedAt?: string
}

export interface PersonalSettings {
  todayWidgets: string[]
  largeExpenseThreshold: number
  lowBalanceThreshold: number
  notificationsEnabled: boolean
  locationEnabled: boolean
}

export const DEFAULT_TODAY_WIDGETS = ['capture', 'habits', 'tasks', 'timeline', 'focus', 'finance', 'goals', 'countdowns', 'review']

export const DEFAULT_SETTINGS: PersonalSettings = {
  todayWidgets: DEFAULT_TODAY_WIDGETS,
  largeExpenseThreshold: 10000,
  lowBalanceThreshold: 5000,
  notificationsEnabled: false,
  locationEnabled: false,
}

export const AREA_LABELS: Record<LifeArea, string> = {
  health: 'Здоровье', work: 'Работа', learning: 'Обучение', relationships: 'Отношения', finance: 'Финансы', personal: 'Личное',
}

export const DAY_PART_LABELS: Record<DayPart, string> = { morning: 'Утро', day: 'День', evening: 'Вечер' }
export const PRIORITY_LABELS: Record<TaskPriority, string> = { urgent: 'Срочный', high: 'Высокий', medium: 'Средний', low: 'Низкий' }
