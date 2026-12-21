/**
 * Клиент бэкенда ByteFace Academy (Cloudflare Worker).
 * Идентичность — Telegram ID, подтверждённая подписью Login Widget на /api/verify.
 */

export const API_URL: string = import.meta.env.VITE_API_URL || 'https://bfa-api.byteface.workers.dev'

export interface WorkerTx {
  id: string
  type: 'income' | 'expense'
  amount: number
  category: string
  date: string
  note?: string
}

const TG_PAYLOAD_KEY = 'bfa-tg-payload'
const SYNC_KEY_STORAGE = 'bfa-worker-sync-v1'

export function getTgPayload(): Record<string, unknown> | null {
  try {
    const raw = localStorage.getItem(TG_PAYLOAD_KEY)
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : null
  } catch {
    return null
  }
}

export function getWorkerSyncKey(): string | null {
  return localStorage.getItem(SYNC_KEY_STORAGE)
}

export function setWorkerSyncKey(key: string | null) {
  if (key) localStorage.setItem(SYNC_KEY_STORAGE, key)
  else localStorage.removeItem(SYNC_KEY_STORAGE)
}

async function call(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${API_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  })
}

/** Проверка подлинности данных Telegram Login Widget на сервере. */
export async function verifyTelegramLogin(tg: Record<string, unknown>): Promise<boolean> {
  try {
    const res = await call('/api/verify', { method: 'POST', body: JSON.stringify({ tg }) })
    return res.ok
  } catch {
    return false
  }
}

/** Персональный ключ синхронизации (выдаётся один раз, живёт вечно). */
let lastSyncKeyError = ''
export function getLastSyncKeyError(): string {
  return lastSyncKeyError
}
export async function requestWorkerSyncKey(): Promise<string | null> {
  lastSyncKeyError = ''
  const tg = getTgPayload()
  const initData: string | undefined = (window as any).Telegram?.WebApp?.initData || undefined
  // Достаточно либо подписанного payload Login Widget, либо initData Mini App
  // (открыто внутри Telegram) — последний свежий при каждом открытии из бота.
  if (!tg && !initData) {
    lastSyncKeyError = 'no-auth-data'
    return null
  }
  try {
    const res = await call('/api/key', { method: 'POST', body: JSON.stringify({ ...(tg ? { tg } : {}), ...(initData ? { initData } : {}) }) })
    if (!res.ok) {
      lastSyncKeyError = `HTTP ${res.status}`
      return null
    }
    const data = (await res.json()) as { key?: string }
    if (!data.key) lastSyncKeyError = 'empty-response'
    return data.key ?? null
  } catch (e) {
    lastSyncKeyError = `network: ${(e as Error).message || 'failed'}`
    return null
  }
}

export async function listWorkerTransactions(key: string): Promise<WorkerTx[]> {
  const res = await call(`/api/tx?key=${encodeURIComponent(key)}`)
  if (!res.ok) throw new Error(`API ответил ${res.status}`)
  const data = (await res.json()) as { txs?: WorkerTx[] }
  return (data.txs ?? []).map((t) => ({ ...t, amount: Number(t.amount) || 0 }))
}

export async function pushWorkerTransaction(key: string, tx: Omit<WorkerTx, 'id'>): Promise<WorkerTx> {
  const res = await call(`/api/tx?key=${encodeURIComponent(key)}`, { method: 'POST', body: JSON.stringify(tx) })
  if (!res.ok) throw new Error(`API ответил ${res.status}`)
  const data = (await res.json()) as { tx?: WorkerTx }
  if (!data.tx) throw new Error('пустой ответ')
  return data.tx
}

export async function deleteWorkerTransaction(key: string, id: string): Promise<void> {
  const res = await call(`/api/tx?key=${encodeURIComponent(key)}&id=${encodeURIComponent(id)}`, { method: 'DELETE' })
  if (!res.ok) throw new Error(`API ответил ${res.status}`)
}

/** Профиль Telegram-пользователя из центрального реестра (KV на воркере). */
export interface RegisteredTgUser {
  tgId: string
  name: string
  username: string
  photoUrl: string
  registeredAt: string
  lastLoginAt: string
  verified: boolean
}

/** Регистрация/обновление профиля при входе через Telegram. Fire-and-forget. */
export async function registerTelegramUser(tg: Record<string, unknown>): Promise<void> {
  try {
    const initData: string | undefined = (window as any).Telegram?.WebApp?.initData || undefined
    await call('/api/register', { method: 'POST', body: JSON.stringify({ tg, ...(initData ? { initData } : {}) }) })
  } catch {
    /* сеть/домен недоступны — регистрация пропускается, локальный вход уже состоялся */
  }
}

/** Все зарегистрированные Telegram-пользователи (для админ-панели). [] при недоступности API. */
export async function fetchRegisteredUsers(): Promise<RegisteredTgUser[]> {
  try {
    const res = await call('/api/users')
    if (!res.ok) return []
    const data = (await res.json()) as { users?: RegisteredTgUser[] }
    return data.users ?? []
  } catch {
    return []
  }
}

/** Ссылки на оплату тарифов из центральной конфигурации: { lite?: {tg,web}, pro?: {...} }. */
export interface Paylinks {
  lite?: { tg?: string; web?: string }
  pro?: { tg?: string; web?: string }
}

export async function fetchPaylinks(): Promise<Paylinks> {
  try {
    const res = await call('/api/paylinks')
    if (!res.ok) return {}
    const data = (await res.json()) as { links?: Paylinks }
    return data.links ?? {}
  } catch {
    return {}
  }
}

export interface EntitlementPayment {
  id: string
  productId?: number
  name?: string
  amount?: number | null
  currency?: string
  date?: string
  status?: string
}

/** Платный доступ пользователя + последние платежи (по персональному ключу). */
export async function fetchEntitlement(key: string): Promise<{ entitlement: { plan: 'lite' | 'pro'; until: string } | null; payments: EntitlementPayment[] } | null> {
  try {
    const res = await call(`/api/entitlement?key=${encodeURIComponent(key)}`)
    if (!res.ok) return null
    return (await res.json()) as { entitlement: { plan: 'lite' | 'pro'; until: string } | null; payments: EntitlementPayment[] }
  } catch {
    return null
  }
}

/** Результат разбора голосовой заметки ИИ-агентом (санитизирован на сервере). */
export interface AiAction {
  engine?: 'local' | 'llm'
  transactions: { type: 'income' | 'expense'; amount: number; category: string; date: string; note: string }[]
  events: { title: string; date: string; start: string | null; end: string | null }[]
  habits: { name: string; date: string }[]
  goals: { title: string; add: number }[]
}

export interface AiError { ok: false; error: string; message?: string }

/** Голосовой агент: текст → структурированные действия. Ключ Groq живёт только на сервере. */
export async function aiParse(key: string, text: string): Promise<AiAction> {
  const res = await call('/api/ai', { method: 'POST', body: JSON.stringify({ key, text }) })
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as AiError
    throw new Error(err.message || `Агент ответил ${res.status}`)
  }
  return (await res.json()) as AiAction
}
