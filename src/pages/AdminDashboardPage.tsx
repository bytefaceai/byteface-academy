import { Link } from 'react-router'
import {
  Activity, CalendarClock, CreditCard, TrendingUp, UserPlus,
} from 'lucide-react'
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { AdminBadge, CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { formatDate, formatDateTime, formatMoney } from '@/data/seed'
import { useStore } from '@/store/AppStore'
import type { PaymentStatus } from '@/types'

const VIOLET = '#a78bfa'
const CYAN = '#22d3ee'
const PINK = '#f472b6'

const PAYMENT_STATUS_META: Record<PaymentStatus, { label: string; cls: string }> = {
  succeeded: { label: 'Успешно', cls: 'text-primary border-primary/40 bg-primary/10' },
  pending: { label: 'В обработке', cls: 'text-cyan-300 border-cyan-400/40 bg-cyan-400/10' },
  failed: { label: 'Ошибка', cls: 'text-pink-400 border-pink-400/40 bg-pink-400/10' },
}

/** Мини-спарклайн без осей для стат-карточек. */
function Sparkline({ data, color, id }: { data: number[]; color: string; id: string }) {
  const points = data.map((v, i) => ({ i, v }))
  return (
    <ResponsiveContainer width="100%" height={36}>
      <AreaChart data={points} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.35} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <Area type="monotone" dataKey="v" stroke={color} strokeWidth={1.8} fill={`url(#${id})`} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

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

  // регистрации и выручка по месяцам (последние 6)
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
  const registrationsSeries = months.map((m) => m.registrations)
  const revenueSeries = months.map((m) => m.revenue)

  const delta = (series: number[]) =>
    series.length >= 2 && series[series.length - 2] > 0
      ? Math.round(((series[series.length - 1] - series[series.length - 2]) / series[series.length - 2]) * 100)
      : null
  const deltaBadge = (d: number | null) =>
    d === null ? null : (
      <span className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
        d >= 0 ? 'text-primary border-primary/40 bg-primary/10' : 'text-pink-400 border-pink-400/40 bg-pink-400/10'
      }`}>
        {d >= 0 ? '▲' : '▼'} {Math.abs(d)}%
      </span>
    )

  const stats = [
    { icon: UserPlus, label: 'Всего учеников', value: String(students.length), spark: registrationsSeries, color: VIOLET, delta: delta(registrationsSeries) },
    { icon: CreditCard, label: 'Активные подписки', value: String(activeSubs), spark: registrationsSeries, color: CYAN, delta: null },
    { icon: TrendingUp, label: 'Выручка', value: formatMoney(revenue), spark: revenueSeries, color: VIOLET, delta: delta(revenueSeries) },
    { icon: CalendarClock, label: 'Выручка за сутки', value: formatMoney(revenue24h), spark: revenueSeries, color: CYAN, delta: null },
    { icon: Activity, label: 'Неуспешных платежей', value: String(failed), spark: months.map((m) => m.revenue), color: PINK, delta: null },
  ]

  // пончик: статусы платежей
  const payByStatus: Record<PaymentStatus, number> = { succeeded: 0, pending: 0, failed: 0 }
  state.payments.forEach((p) => { payByStatus[p.status] += 1 })
  const donut = ([
    { name: 'Успешные', value: payByStatus.succeeded, color: VIOLET },
    { name: 'В обработке', value: payByStatus.pending, color: CYAN },
    { name: 'Ошибки', value: payByStatus.failed, color: PINK },
  ] as const).filter((s) => s.value > 0)

  const recent = [...students].sort((a, b) => b.registeredAt.localeCompare(a.registeredAt)).slice(0, 6)
  const lastLogins = [...state.users].sort((a, b) => b.lastLoginAt.localeCompare(a.lastLoginAt)).slice(0, 6)
  const recentPayments = [...state.payments].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6)

  return (
    <CabinetLayout>
      <PageHeader title="Дашборд" description="Сводные показатели платформы" action={<AdminBadge />} />

      {/* Стат-карточки со спарклайнами */}
      <div className="grid sm:grid-cols-2 xl:grid-cols-5 gap-4 mb-6">
        {stats.map((s, idx) => (
          <div key={s.label} className="bf-card bf-card-hover p-4">
            <div className="flex items-center justify-between gap-2">
              <span
                className="w-9 h-9 rounded-xl flex items-center justify-center border"
                style={{
                  color: s.color,
                  borderColor: `${s.color}33`,
                  background: `linear-gradient(160deg, ${s.color}2e, ${s.color}0a)`,
                  boxShadow: `0 4px 16px -6px ${s.color}66`,
                }}
              >
                <s.icon className="w-4 h-4" />
              </span>
              {deltaBadge(s.delta)}
            </div>
            <div className="font-display font-bold text-[24px] mt-3 tabular-nums leading-none">{s.value}</div>
            <div className="text-xs text-muted-foreground mt-1.5 mb-1">{s.label}</div>
            <Sparkline data={s.spark} color={s.color} id={`spark-${idx}`} />
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-[1.5fr_1fr] gap-6 items-start mb-6">
        {/* Главный график */}
        <div className="bf-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-bold tracking-tight">Регистрации и выручка</h2>
              <p className="text-xs text-muted-foreground mt-0.5">Последние 6 месяцев</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: VIOLET }} /> Регистрации</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: CYAN }} /> Выручка</span>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={months} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="fillReg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={VIOLET} stopOpacity={0.4} />
                    <stop offset="100%" stopColor={VIOLET} stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="fillRev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={CYAN} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={CYAN} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="l" tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} width={36} />
                <YAxis yAxisId="r" orientation="right" tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} width={56} />
                <Tooltip
                  contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 13 }}
                  labelStyle={{ color: 'hsl(var(--foreground))' }}
                />
                <Area yAxisId="l" type="monotone" dataKey="registrations" name="Регистрации" stroke={VIOLET} fill="url(#fillReg)" strokeWidth={2.2} />
                <Area yAxisId="r" type="monotone" dataKey="revenue" name="Выручка, ₽" stroke={CYAN} fill="url(#fillRev)" strokeWidth={2.2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Пончик платежей */}
        <div className="bf-card p-5">
          <h2 className="font-bold tracking-tight mb-1">Платежи</h2>
          <p className="text-xs text-muted-foreground mb-2">По статусам, всего {state.payments.length}</p>
          <div className="h-48 relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={donut} dataKey="value" nameKey="name" innerRadius={56} outerRadius={80} paddingAngle={3} strokeWidth={0}>
                  {donut.map((s) => (
                    <Cell key={s.name} fill={s.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 13 }}
                  labelStyle={{ color: 'hsl(var(--foreground))' }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <div className="font-display font-bold text-2xl tabular-nums">{state.payments.length}</div>
              <div className="text-[11px] text-muted-foreground">платежей</div>
            </div>
          </div>
          <div className="flex justify-center gap-4 mt-2 text-xs text-muted-foreground flex-wrap">
            {donut.map((s) => (
              <span key={s.name} className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: s.color }} /> {s.name} · {s.value}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Нижний ряд */}
      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <div className="bf-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-bold tracking-tight">Последние платежи</h2>
            <Link to="/admin/payments" className="text-xs text-primary hover:underline shrink-0">Все →</Link>
          </div>
          <div className="space-y-3">
            {recentPayments.map((p) => {
              const user = state.users.find((u) => u.id === p.userId)
              const meta = PAYMENT_STATUS_META[p.status]
              return (
                <div key={p.id} className="flex items-center gap-3 text-sm">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary/25 to-primary/5 border border-primary/25 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                    {(user?.name ?? '?').slice(0, 1)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium truncate">{user?.name ?? 'Удалённый пользователь'}</div>
                    <div className="text-xs text-muted-foreground">{formatDateTime(p.createdAt)}</div>
                  </div>
                  <span className="font-semibold tabular-nums shrink-0">{formatMoney(p.amount)}</span>
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold shrink-0 ${meta.cls}`}>{meta.label}</span>
                </div>
              )
            })}
            {recentPayments.length === 0 && <div className="text-sm text-muted-foreground">Платежей пока нет.</div>}
          </div>
        </div>

        <div className="bf-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-bold tracking-tight">Новые ученики</h2>
            <Link to="/admin/users" className="text-xs text-primary hover:underline shrink-0">Все →</Link>
          </div>
          <div className="space-y-3">
            {recent.map((u) => (
              <div key={u.id} className="flex items-center gap-3 text-sm">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-cyan-400/25 to-cyan-400/5 border border-cyan-400/25 text-cyan-300 flex items-center justify-center font-bold text-xs shrink-0">
                  {u.name.slice(0, 1)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-medium truncate">{u.name}</div>
                  <div className="text-xs text-muted-foreground truncate">@{u.username}</div>
                </div>
                <span className="text-xs text-muted-foreground shrink-0">{formatDate(u.registeredAt)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bf-card p-5">
          <h2 className="font-bold tracking-tight mb-3">Последние входы</h2>
          <div className="space-y-3">
            {lastLogins.map((u) => (
              <div key={u.id} className="flex items-center gap-3 text-sm">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-pink-400/25 to-pink-400/5 border border-pink-400/25 text-pink-300 flex items-center justify-center font-bold text-xs shrink-0">
                  {u.name.slice(0, 1)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-medium truncate">{u.name}</div>
                  <div className="text-xs text-muted-foreground">{u.role === 'admin' ? 'Администратор' : 'Ученик'}</div>
                </div>
                <span className="text-xs text-muted-foreground shrink-0 tabular-nums">{formatDateTime(u.lastLoginAt)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </CabinetLayout>
  )
}
