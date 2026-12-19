import { useState } from 'react'
import { Search } from 'lucide-react'
import { AdminBadge, CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatDateTime, formatMoney } from '@/data/seed'
import { useStore } from '@/store/AppStore'
import type { PaymentStatus } from '@/types'
import { cn } from '@/lib/utils'

const STATUS_META: Record<PaymentStatus, { label: string; cls: string }> = {
  succeeded: { label: 'Успешен', cls: 'text-primary border-primary/40 bg-primary/10' },
  pending: { label: 'Ожидает', cls: 'text-foreground border-border bg-muted' },
  failed: { label: 'Не успешен', cls: 'text-destructive border-destructive/40 bg-destructive/10' },
}

export default function AdminPaymentsPage() {
  const { state } = useStore()
  const [status, setStatus] = useState<'all' | PaymentStatus>('all')
  const [query, setQuery] = useState('')

  const payments = state.payments
    .filter((p) => status === 'all' || p.status === status)
    .filter((p) => !query || p.providerId.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  const userName = (id: string) => state.users.find((u) => u.id === id)?.name ?? '—'

  return (
    <CabinetLayout>
      <PageHeader title="Платежи" description="Реестр платежей с идентификаторами провайдера" action={<AdminBadge />} />

      <div className="flex gap-3 mb-4 flex-wrap">
        <div className="relative flex-1 min-w-52 max-w-sm">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Поиск по id провайдера" className="pl-9" />
        </div>
        <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Все статусы</SelectItem>
            <SelectItem value="succeeded">Успешные</SelectItem>
            <SelectItem value="pending">Ожидающие</SelectItem>
            <SelectItem value="failed">Неуспешные</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="bf-card overflow-x-auto">
        <table className="w-full text-sm min-w-[640px]">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wider text-muted-foreground">
              <th className="px-5 py-3 font-medium">Платёж</th>
              <th className="px-5 py-3 font-medium">Пользователь</th>
              <th className="px-5 py-3 font-medium">Тариф</th>
              <th className="px-5 py-3 font-medium">ID провайдера</th>
              <th className="px-5 py-3 font-medium">Дата</th>
              <th className="px-5 py-3 font-medium text-right">Статус</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {payments.map((p) => (
              <tr key={p.id} className="hover:bg-muted/40 transition-colors">
                <td className="px-5 py-3.5 font-medium tabular-nums">{formatMoney(p.amount)}</td>
                <td className="px-5 py-3.5">{userName(p.userId)}</td>
                <td className="px-5 py-3.5 capitalize">{p.plan}</td>
                <td className="px-5 py-3.5 text-xs text-muted-foreground">{p.providerId}</td>
                <td className="px-5 py-3.5 text-muted-foreground tabular-nums">{formatDateTime(p.createdAt)}</td>
                <td className="px-5 py-3.5 text-right">
                  <span className={cn('rounded-full border px-2.5 py-1 text-xs font-medium', STATUS_META[p.status].cls)}>
                    {STATUS_META[p.status].label}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {payments.length === 0 && (
          <div className="p-10 text-center text-muted-foreground text-sm">Платежи не найдены.</div>
        )}
      </div>
    </CabinetLayout>
  )
}
