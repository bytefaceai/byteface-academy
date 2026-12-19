/**
 * Синхронизация через приватный GitHub-репозиторий (append-only модель):
 * каждая операция — отдельный JSON-файл data/{syncKey}/{id}.json.
 * Чтение = список файлов + загрузка каждого; запись = PUT нового файла
 * (создание не требует sha, поэтому телефон и браузер не конфликтуют).
 */

export interface SyncConfig {
  pat: string
  syncKey: string
}

const CONFIG_KEY = 'bfa-sync-config-v1'
const REPO = 'bytefaceai/bfa-sync'
const GH = 'https://api.github.com'

export interface RemoteTx {
  id: string
  type: 'income' | 'expense'
  amount: number
  category: string
  date: string
  note?: string
}

export function getSyncConfig(): SyncConfig | null {
  try {
    const raw = localStorage.getItem(CONFIG_KEY)
    if (!raw) return null
    const cfg = JSON.parse(raw) as SyncConfig
    return cfg.pat && cfg.syncKey ? cfg : null
  } catch {
    return null
  }
}

export function setSyncConfig(cfg: SyncConfig | null) {
  if (cfg) localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg))
  else localStorage.removeItem(CONFIG_KEY)
}

/** Ключ синхронизации — случайная строка, имя папки данных пользователя. */
export function newSyncKey(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789'
  let s = ''
  const rnd = new Uint32Array(24)
  crypto.getRandomValues(rnd)
  rnd.forEach((n) => { s += chars[n % chars.length] })
  return s
}

function headers(pat: string): HeadersInit {
  return {
    Authorization: `Bearer ${pat}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  }
}

function b64encode(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(bin)
}

interface GhFileEntry {
  name: string
  path: string
  sha: string
  download_url: string | null
  type: string
}

export async function checkPat(pat: string): Promise<string | null> {
  const res = await fetch(`${GH}/user`, { headers: headers(pat) })
  if (!res.ok) return null
  const data = (await res.json()) as { login?: string }
  return data.login ?? null
}

export async function listRemoteTransactions(cfg: SyncConfig): Promise<RemoteTx[]> {
  const res = await fetch(`${GH}/repos/${REPO}/contents/data/${cfg.syncKey}`, { headers: headers(cfg.pat) })
  if (res.status === 404) return [] // папки ещё нет — операций нет
  if (!res.ok) throw new Error(`GitHub ответил ${res.status}`)
  const files = (await res.json()) as GhFileEntry[]
  const txs: RemoteTx[] = []
  for (const f of files.filter((x) => x.type === 'file' && x.name.endsWith('.json'))) {
    if (!f.download_url) continue
    const r = await fetch(f.download_url)
    if (!r.ok) continue
    try {
      const tx = (await r.json()) as RemoteTx
      tx.amount = Number(tx.amount) || 0 // телефон может прислать строку
      if (tx.id && tx.type && tx.amount > 0 && tx.date) txs.push(tx)
    } catch {
      /* повреждённый файл пропускаем */
    }
  }
  return txs.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
}

export async function pushRemoteTransaction(cfg: SyncConfig, tx: RemoteTx): Promise<void> {
  const path = `data/${cfg.syncKey}/${tx.id}.json`
  const body = {
    message: `tx ${tx.type} ${tx.amount} ${tx.category}`,
    content: b64encode(JSON.stringify(tx, null, 2)),
  }
  const res = await fetch(`${GH}/repos/${REPO}/contents/${path}`, {
    method: 'PUT',
    headers: { ...headers(cfg.pat), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`GitHub ответил ${res.status}`)
}

export async function deleteRemoteTransaction(cfg: SyncConfig, id: string): Promise<void> {
  const path = `data/${cfg.syncKey}/${id}.json`
  const get = await fetch(`${GH}/repos/${REPO}/contents/${path}`, { headers: headers(cfg.pat) })
  if (!get.ok) return // файла нет — и удалять нечего
  const file = (await get.json()) as { sha: string }
  const res = await fetch(`${GH}/repos/${REPO}/contents/${path}`, {
    method: 'DELETE',
    headers: { ...headers(cfg.pat), 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: `delete ${id}`, sha: file.sha }),
  })
  if (!res.ok) throw new Error(`GitHub ответил ${res.status}`)
}
