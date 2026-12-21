import { useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, CalendarPlus, ChevronDown, ChevronUp, Search, Send } from 'lucide-react'
import { AdminBadge, CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { formatDate, formatDateTime, formatMoney } from '@/data/seed'
import { useStore } from '@/store/AppStore'
import { fetchRegisteredUsers, type RegisteredTgUser } from '@/lib/api'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'

type SortKey = 'registered' | 'lastLogin' | 'name' | 'subscription' | 'spent'

const SORTS: Array<[SortKey, string]> = [
  ['registered', 'Дата регистрации'],
  ['lastLogin', 'Последний вход'],
  ['name', 'Имя'],
  ['subscription', 'Подписка'],
  ['spent', 'Сумма оплат'],
]

export default function AdminUsersPage() {
  const { state, isSubActive, extendUser } = useStore()
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [remoteUsers, setRemoteUsers] = useState<RegisteredTgUser[] | null>(null)
  const [adminToken, setAdminToken] = useState('')
  const [remoteLoading, setRemoteLoading] = useState(false)
  const [remoteError, setRemoteError] = useState<string | null>(null)
  const [sortKey, setSortKey] = useState<SortKey>('registered')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')

  const loadRemoteUsers = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!adminToken) return
    setRemoteLoading(true)
    setRemoteError(null)
    try {
      setRemoteUsers(await fetchRegisteredUsers(adminToken))
      setAdminToken('')
    } catch (error) {
      setRemoteError(error instanceof Error ? error.message : 'Не удалось загрузить центральную базу')
    } finally {
      setRemoteLoading(false)
    }
  }

  const spentOf = (userId: string) =>
    state.payments.filter((p) => p.userId === userId).reduce((s, p) => s + p.amount, 0)

  const students = state.users
    .filter((u) => u.role === 'student')
    .filter((u) => !query || u.name.toLowerCase().includes(query.toLowerCase()) || u.username.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => {
      let cmp = 0
      switch (sortKey) {
        case 'registered':
          cmp = a.registeredAt.localeCompare(b.registeredAt)
          break
        case 'lastLogin':
          cmp = (a.lastLoginAt ?? '').localeCompare(b.lastLoginAt ?? '')
          break
        case 'name':
          cmp = a.name.localeCompare(b.name, 'ru')
          break
        case 'subscription': {
          const actA = isSubActive(a.id)
          const actB = isSubActive(b.id)
          // desc: сначала с активной подпиской, у них — кто дольше оплачен
          cmp = actA === actB ? (state.subscriptions[a.id]?.endsAt ?? '').localeCompare(state.subscriptions[b.id]?.endsAt ?? '') : actA ? 1 : -1
          break
        }
        case 'spent':
          cmp = spentOf(a.id) - spentOf(b.id)
          break
      }
      return sortDir === 'asc' ? cmp : -cmp
    })

  // Telegram-пользователи из центрального реестра, которых нет в локальной базе устройства
  const localTgIds = new Set(state.users.map((u) => u.telegramId).filter(Boolean))
  const remoteOnly = (remoteUsers ?? [])
    .filter((r) => !localTgIds.has(Number(r.tgId)))
    .filter((r) => !query || r.name.toLowerCase().includes(query.toLowerCase()) || r.username.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => (sortDir === 'asc' ? 1 : -1) * a.registeredAt.localeCompare(b.registeredAt))

  const total = students.length + remoteOnly.length

  const give = (userId: string, name: string) => {
    extendUser(userId, 30)
    toast.success(`Доступ продлён: ${name}`, { description: 'Lite +30 дней, включено вручную администратором.' })
  }

  return (
    <CabinetLayout>
      <PageHeader
        title="Пользователи"
        description={remoteUsers === null
          ? `${total} локальных учеников · центральная база требует админ-токен`
          : `${total} учеников зарегистрировано · ${remoteOnly.length} из Telegram (центральная база)`}
        action={<AdminBadge />}
      />

      <form onSubmit={(event) => void loadRemoteUsers(event)} className="bf-card p-4 mb-4 flex items-center gap-3 flex-wrap">
        <div className="min-w-[220px] flex-1">
          <Input
            type="password"
            value={adminToken}
            onChange={(e) => setAdminToken(e.target.value)}
            placeholder="Админ-токен для центральной базы"
            autoComplete="off"
          />
          <p className="text-xs text-muted-foreground mt-1.5">Токен используется только для этого запроса и не сохраняется в браузере.</p>
        </div>
        <Button type="submit" variant="outline" disabled={!adminToken || remoteLoading}>
          {remoteLoading ? 'Загрузка…' : 'Загрузить Telegram-пользователей'}
        </Button>
        {remoteError && <p className="w-full text-sm text-destructive">{remoteError}</p>}
      </form>

      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <div className="relative max-w-sm flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Поиск по имени или @username" className="pl-9" />
        </div>
        <div className="flex gap-2 flex-wrap">
          {SORTS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => { if (sortKey === k) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc')); else setSortKey(k) }}
              className={cn(
                'rounded-full border px-3.5 py-1.5 text-sm font-medium transition-all cursor-pointer inline-flex items-center gap-1.5',
                sortKey === k
                  ? 'border-primary/50 bg-primary/15 text-primary shadow-[0_0_14px_-4px_hsl(272,90%,60%/0.6)]'
                  : 'border-border text-muted-foreground hover:text-foreground hover:border-muted-foreground/40',
              )}
            >
              {label}
              {sortKey === k && (sortDir === 'asc' ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />)}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
            title="Сменить направление сортировки"
            aria-label="Сменить направление сортировки"
            className="rounded-full border border-border px-2.5 py-1.5 text-muted-foreground hover:text-foreground hover:border-muted-foreground/40 transition-all cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {students.map((u) => {
          const active = isSubActive(u.id)
          const sub = state.subscriptions[u.id]
          const payments = state.payments.filter((p) => p.userId === u.id)
          const open = expanded === u.id
          return (
            <div key={u.id} className="bf-card">
              <div className="p-4 flex items-center gap-4 flex-wrap">
                <Avatar className="w-10 h-10">
                  {u.photoUrl && <AvatarImage src={u.photoUrl} alt={u.name} />}
                  <AvatarFallback className="bg-primary/15 text-primary font-bold">{u.name.slice(0, 1)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{u.name}</div>
                  <div className="text-xs text-muted-foreground">
                    @{u.username} · id {u.telegramId} · регистрация {formatDate(u.registeredAt)}
                  </div>
                </div>
                <div className="text-right text-xs text-muted-foreground hidden sm:block">
                  <div>последний вход</div>
                  <div className="tabular-nums">{formatDateTime(u.lastLoginAt)}</div>
                </div>
                <span
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-medium',
                    active ? 'text-primary border-primary/40 bg-primary/10' : 'text-muted-foreground border-border bg-transparent',
                  )}
                >
                  {active ? `Lite до ${formatDate(sub?.endsAt ?? '')}` : 'Без доступа'}
                </span>
                <div className="flex items-center gap-1">
                  <Button variant="outline" size="sm" onClick={() => give(u.id, u.name)}>
                    <CalendarPlus className="w-4 h-4" /> +30 дней
                  </Button>
                  <Button
                    variant="ghost" size="icon" className="h-8 w-8"
                    onClick={() => setExpanded(open ? null : u.id)}
                    aria-label="История оплат"
                  >
                    {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </Button>
                </div>
              </div>
              {open && (
                <div className="border-t border-border px-5 py-3">
                  {payments.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-2">Оплат нет.</p>
                  ) : (
                    <div className="divide-y divide-border">
                      {payments.map((p) => (
                        <div key={p.id} className="flex items-center justify-between gap-4 py-2.5 text-sm">
                          <span>{formatMoney(p.amount)} · {formatDateTime(p.createdAt)}</span>
                          <span className="text-xs text-muted-foreground">id {p.providerId}</span>
                          <span className={cn('rounded-full border px-2.5 py-0.5 text-xs font-medium', p.status === 'succeeded' ? 'text-primary border-primary/40 bg-primary/10' : 'text-destructive border-destructive/40 bg-destructive/10')}>
                            {p.status === 'succeeded' ? 'Успешен' : p.status === 'pending' ? 'Ожидает' : 'Не успешен'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
        {students.length === 0 && remoteOnly.length === 0 && <div className="bf-card p-10 text-center text-muted-foreground">Никого не найдено.</div>}

        {remoteOnly.map((r) => (
          <div key={`tg-${r.tgId}`} className="bf-card">
            <div className="p-4 flex items-center gap-4 flex-wrap">
              <Avatar className="w-10 h-10">
                {r.photoUrl && <AvatarImage src={r.photoUrl} alt={r.name} />}
                <AvatarFallback className="bg-primary/15 text-primary font-bold">{r.name.slice(0, 1)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <div className="font-semibold flex items-center gap-2 flex-wrap">
                  {r.name}
                  <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/40 bg-sky-400/10 text-sky-300 px-2.5 py-0.5 text-[11px] font-medium">
                    <Send className="w-3 h-3" /> Telegram · центральная база
                  </span>
                </div>
                <div className="text-xs text-muted-foreground">
                  @{r.username || '—'} · id {r.tgId} · регистрация {formatDate(r.registeredAt)}
                </div>
              </div>
              <div className="text-right text-xs text-muted-foreground hidden sm:block">
                <div>последний вход</div>
                <div className="tabular-nums">{formatDateTime(r.lastLoginAt)}</div>
              </div>
              <span className="rounded-full border px-3 py-1 text-xs font-medium text-muted-foreground border-border bg-transparent">
                Подписка: управляется после оплаты
              </span>
            </div>
          </div>
        ))}
        {remoteUsers !== null && remoteUsers.length === 0 && (
          <div className="bf-card p-6 text-center text-sm text-muted-foreground">
            Центральная база Telegram-пользователей пока пуста — профили появятся здесь после первого входа через бота.
          </div>
        )}
      </div>
    </CabinetLayout>
  )
}
