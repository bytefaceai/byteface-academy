import { Link } from 'react-router'
import { Activity, CalendarClock, CreditCard, TrendingUp, UserPlus } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AdminBadge, CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { formatDate, formatDateTime, formatMoney } from '@/data/seed'
import { useStore } from '@/store/AppStore'

export default function AdminDashboardPage() {
  const { state, isSubActive } = useStore()

  const students = state.users.filter((u) => u.role === 'student')
  const activeSubs = students.filter((u) => isSubActive(u.id)).length
  const succeeded = state.payments.filter((p) => p.status === 'succeeded')
  const failed = state.payments.filter((p) => p.status === 'failed').length
  const revenue = succeeded.reduce((sum, p) => sum + p.amount, 0)
  const dayAgo = Date.now() - 24 * 3600 * 1000
  const revenue24h = succeeded
    .filter((p) => new Date(p.createdAt).getTime() >= dayAgo)
    .reduce((sum, p) => sum + p.amount, 0)

  // регистрации по месяцам (последние 6)
  const months: { label: string; registrations: number; revenue: number }[] = []
  const nowD = new Date()
  for (let i = 5; i >= 0; i--) {
    const d = new Date(nowD.getFullYear(), nowD.getMonth() - i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    months.push({
      label: d.toLocaleDateString('ru-RU', { month: 'short' }),
      registrations: students.filter((u) => u.registeredAt.slice(0, 7) === key).length,
      revenue: succeeded.filter((p) => p.createdAt.slice(0, 7) === key).reduce((s, p) => s + p.amount, 0),
    })
  }

  const stats = [
    { icon: UserPlus, label: 'Всего учеников', value: students.length },
    { icon: CreditCard, label: 'Активные подписки', value: activeSubs },
    { icon: TrendingUp, label: 'Выручка', value: formatMoney(revenue) },
    { icon: CalendarClock, label: 'Выручка за сутки', value: formatMoney(revenue24h) },
    { icon: Activity, label: 'Неуспешных платежей', value: failed },
  ]

  const recent = [...students].sort((a, b) => b.registeredAt.localeCompare(a.registeredAt)).slice(0, 6)
  const lastLogins = [...state.users].sort((a, b) => b.lastLoginAt.localeCompare(a.lastLoginAt)).slice(0, 6)

  return (
    <CabinetLayout>
      <PageHeader title="Дашборд" description="Сводные показатели платформы" action={<AdminBadge />} />

      <div className="grid sm:grid-cols-2 xl:grid-cols-5 gap-4 mb-8">
        {stats.map((s) => (
          <div key={s.label} className="bf-card bf-card-hover p-5">
            <div className="flex items-center gap-2.5 text-muted-foreground text-sm">
              <span className="w-9 h-9 rounded-xl bg-gradient-to-b from-primary/25 to-primary/10 text-primary flex items-center justify-center border border-primary/20 shadow-[0_4px_16px_-6px_hsl(0_0%_100%/0.35)]">
                <s.icon className="w-4 h-4" />
              </span>
              {s.label}
            </div>
            <div className="font-display font-bold text-[26px] mt-3 tabular-nums">{s.value}</div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-6 items-start">
        <div className="bf-card p-5">
          <h2 className="font-bold tracking-tight mb-4">Регистрации и выручка</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={months} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="l" tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} width={36} />
                <YAxis yAxisId="r" orientation="right" tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} width={56} />
                <Tooltip
                  contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 13 }}
                  labelStyle={{ color: 'hsl(var(--foreground))' }}
                />
                <Area yAxisId="l" type="monotone" dataKey="registrations" name="Регистрации" stroke="hsl(var(--primary))" fill="hsl(var(--primary) / 0.15)" strokeWidth={2} />
                <Area yAxisId="r" type="monotone" dataKey="revenue" name="Выручка, ₽" stroke="hsl(0 0% 45%)" fill="hsl(0 0% 45% / 0.18)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bf-card p-5">
            <h2 className="font-bold tracking-tight mb-3">Новые ученики</h2>
            <div className="space-y-2.5">
              {recent.map((u) => (
                <div key={u.id} className="flex items-center justify-between text-sm gap-3">
                  <div className="min-w-0">
                    <div className="font-medium truncate">{u.name}</div>
                    <div className="text-xs text-muted-foreground">@{u.username}</div>
                  </div>
                  <span className="text-xs text-muted-foreground shrink-0">{formatDate(u.registeredAt)}</span>
                </div>
              ))}
            </div>
            <Link to="/admin/users" className="inline-block mt-4 text-sm text-primary hover:underline">Все пользователи →</Link>
          </div>

          <div className="bf-card p-5">
            <h2 className="font-bold tracking-tight mb-3">Последние входы</h2>
            <div className="space-y-2.5">
              {lastLogins.map((u) => (
                <div key={u.id} className="flex items-center justify-between text-sm gap-3">
                  <div className="font-medium truncate">{u.name}</div>
                  <span className="text-xs text-muted-foreground shrink-0 tabular-nums">{formatDateTime(u.lastLoginAt)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </CabinetLayout>
  )
}
