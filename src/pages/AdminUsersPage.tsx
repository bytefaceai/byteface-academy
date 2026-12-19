import { useState } from 'react'
import { CalendarPlus, ChevronDown, ChevronUp, Search } from 'lucide-react'
import { AdminBadge, CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { formatDate, formatDateTime, formatMoney } from '@/data/seed'
import { useStore } from '@/store/AppStore'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'

export default function AdminUsersPage() {
  const { state, isSubActive, extendUser } = useStore()
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState<string | null>(null)

  const students = state.users
    .filter((u) => u.role === 'student')
    .filter((u) => !query || u.name.toLowerCase().includes(query.toLowerCase()) || u.username.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt))

  const give = (userId: string, name: string) => {
    extendUser(userId, 30)
    toast.success(`Доступ продлён: ${name}`, { description: 'Lite +30 дней, включено вручную администратором.' })
  }

  return (
    <CabinetLayout>
      <PageHeader title="Пользователи" description={`${students.length} учеников зарегистрировано`} action={<AdminBadge />} />

      <div className="relative mb-4 max-w-sm">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Поиск по имени или @username" className="pl-9" />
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
        {students.length === 0 && <div className="bf-card p-10 text-center text-muted-foreground">Никого не найдено.</div>}
      </div>
    </CabinetLayout>
  )
}
