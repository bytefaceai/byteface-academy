export type Role = 'student' | 'admin'
export type PlanCode = 'lite' | 'pro'
export type DirectionStatus = 'published' | 'hidden'
export type LessonStatus = 'draft' | 'published' | 'hidden'
export type BlockType = 'video' | 'text' | 'image' | 'file'
export type PaymentStatus = 'pending' | 'succeeded' | 'failed'
export type SubscriptionStatus = 'active' | 'expired'

export interface User {
  id: string
  telegramId: number
  name: string
  username: string
  role: Role
  photoUrl?: string // аватар из Telegram (photo_url виджета), если у пользователя есть фото
  registeredAt: string // ISO
  lastLoginAt: string // ISO
}

export interface Plan {
  code: PlanCode
  name: string
  price: number
  periodDays: number
  selfBuy: boolean
}

export interface Subscription {
  userId: string
  plan: PlanCode
  status: SubscriptionStatus
  startedAt: string
  endsAt: string
  source: 'payment' | 'manual'
}

export interface Payment {
  id: string
  userId: string
  plan: PlanCode
  amount: number
  status: PaymentStatus
  providerId: string
  createdAt: string
}

export interface Direction {
  id: string
  title: string
  description: string
  cover: number // индекс палитры обложек 0..9 (SVG-заглушка)
  coverImage?: string // фирменная картинка-обложка (если задана — приоритетнее SVG)
  order: number
  status: DirectionStatus
}

export interface Lesson {
  id: string
  directionId: string
  title: string
  order: number
  status: LessonStatus
}

export interface BlockPayload {
  heading?: string // подпись блока
  text?: string // текстовый блок
  durationSec?: number // видео
  fileName?: string // файл
  note?: string // файл: пояснение
}

export interface Block {
  id: string
  lessonId: string
  type: BlockType
  order: number
  payload: BlockPayload
}

export interface LessonProgressEntry {
  status: 'in_progress' | 'completed'
  completedAt?: string
}

export interface VideoProgressEntry {
  positionSec: number
  watchedSec: number
  passed: boolean
}

export interface Progress {
  lessons: Record<string, LessonProgressEntry>
  videos: Record<string, VideoProgressEntry>
  opened: Record<string, true>
}

export interface AppState {
  users: User[]
  directions: Direction[]
  lessons: Lesson[]
  blocks: Block[]
  payments: Payment[]
  subscriptions: Record<string, Subscription>
  progress: Record<string, Progress> // userId -> Progress
}
