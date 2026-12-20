import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Clock, CreditCard, RefreshCw } from 'lucide-react'
import { CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { PayDialog } from '@/components/PayDialog'
import { Button } from '@/components/ui/button'
import { formatDate, formatMoney, formatDateTime } from '@/data/seed'
import { useStore } from '@/store/AppStore'
import { fetchEntitlement, fetchPaylinks, getWorkerSyncKey, type Paylinks } from '@/lib/api'
import type { PaymentStatus } from '@/types'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'

const STATUS_META: Record<PaymentStatus, { label: string; cls: string }> = {
  succeeded: { label: 'Успешен', cls: 'text-primary border-primary/40 bg-primary/10' },
  pending: { label: 'Ожидает', cls: 'text-foreground border-border bg-muted' },
  failed: { label: 'Не успешен', cls: 'text-destructive border-destructive/40 bg-destructive/10' },
}

export default function SubscriptionPage() {
  const { state, currentUser, isSubActive, applyEntitlement } = useStore()
  const userId = currentUser!.id
  const sub = state.subscriptions[userId]
  const active = isSubActive(userId)
  const myPayments = state.payments.filter((p) => p.userId === userId).slice(0, 8)
  const [links, setLinks] = useState<Paylinks>({})
  const [checking, setChecking] = useState(false)

  useEffect(() => {
    let live = true
    fetchPaylinks().then((l) => { if (live) setLinks(l) })
    return () => { live = false }
  }, [])

  const checkNow = async () => {
    const key = getWorkerSyncKey()
    if (!key) {
      toast.info('Синхронизация не включена', { description: 'Откройте раздел «Финансы» и нажмите «Включить синхронизацию», затем повторите проверку.' })
      return
    }
    setChecking(true)
    const res = await fetchEntitlement(key)
    setChecking(false)
    if (res?.entitlement && new Date(res.entitlement.until).getTime() > Date.now()) {
      applyEntitlement(userId, res.entitlement.plan, res.entitlement.until, res.payments)
      toast.success('Оплата найдена', { description: `Тариф ${res.entitlement.plan === 'pro' ? 'Pro' : 'Lite'} активен до ${formatDate(res.entitlement.until)}.` })
    } else {
      toast.info('Оплат пока нет', { description: 'Если вы только оплатили, подождите минуту и проверьте снова — подтверждение приходит от Tribute.' })
    }
  }

  return (
    <CabinetLayout>
      <PageHeader title="Подписка" description="Тариф, статус доступа и история оплат" />

      <div className="grid lg:grid-cols-[1fr_1.2fr] gap-6 items-start">
        {/* Карточка текущего тарифа */}
        <div className={cn('bf-card p-6 space-y-5', !active && 'border-destructive/40')}>
          <div className="flex items-center justify-between">
            <span className="font-bold text-lg">Lite</span>
            {active ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                <CheckCircle2 className="w-3.5 h-3.5" /> Активна
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-destructive/40 bg-destructive/10 px-3 py-1 text-xs font-medium text-destructive">
                <AlertTriangle className="w-3.5 h-3.5" /> {sub?.status === 'expired' ? 'Истекла' : 'Не оформлена'}
              </span>
            )}
          </div>

          <div className="text-3xl font-bold">100 ₽ <span className="text-base font-medium text-muted-foreground">/ мес, автопродление</span></div>

          {sub ? (
            <dl className="text-sm space-y-2.5">
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Начало периода</dt><dd>{formatDate(sub.startedAt)}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Доступ до</dt><dd className={cn('font-semibold', !active && 'text-destructive')}>{formatDate(sub.endsAt)}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Способ</dt><dd>{sub.source === 'manual' ? 'Включено администратором' : 'Подписка Tribute (карта / СБП)'}</dd></div>
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">
              Подписка ещё не оформлена. После оплаты откроются все 10 направлений — оплата картой или СБП напрямую в рублях, без наценки за Stars.
            </p>
          )}

          {active ? (
            <PayDialog
              userId={userId}
              payUrl={links.lite?.tg || links.lite?.web}
              trigger={
                <Button className="w-full" size="lg" variant="outline">
                  <Clock className="w-4 h-4" /> Продлить на 30 дней
                </Button>
              }
            />
          ) : (
            <PayDialog
              userId={userId}
              payUrl={links.lite?.tg || links.lite?.web}
              trigger={
                <Button className="w-full" size="lg">
                  <CreditCard className="w-4 h-4" /> Оформить за 100 ₽
                </Button>
              }
            />
          )}

          {!active && (
            <p className="text-sm text-muted-foreground flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-destructive" />
              Доступ к направлениям и урокам закрыт. Оформите подписку, чтобы продолжить обучение — прогресс сохранится.
            </p>
          )}
        </div>

        {/* Pro */}
        {links.pro ? (
          <div className="bf-card p-6 space-y-4 border-primary/40">
            <div className="flex items-center justify-between">
              <span className="font-bold text-lg">Pro</span>
              <span className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">Оплата через Tribute</span>
            </div>
            <div className="text-3xl font-bold">10 000 ₽ <span className="text-base font-medium text-muted-foreground">+ 1 000 ₽ / мес</span></div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Разовый платёж + ежемесячная подписка. Доступ активируется автоматически после оплаты.
            </p>
            <a href={links.pro.tg || links.pro.web} target="_blank" rel="noopener noreferrer" className="block">
              <Button className="w-full" size="lg"><CreditCard className="w-4 h-4" /> Оплатить через Tribute</Button>
            </a>
          </div>
        ) : (
          <div className="bf-card p-6 space-y-4 opacity-90">
            <div className="flex items-center justify-between">
              <span className="font-bold text-lg">Pro</span>
              <span className="rounded-full border border-border px-3 py-1 text-xs font-medium text-muted-foreground">Скоро</span>
            </div>
            <div className="text-3xl font-bold text-muted-foreground">10 000 ₽ <span className="text-base font-medium">+ 1 000 ₽ / мес</span></div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Тариф в разработке: модель «разовый платёж + подписка» согласуется с заказчиком.
              Самостоятельная покупка недоступна — включение будет возможно через админ-панель.
            </p>
            <Button variant="outline" disabled className="w-full">Недоступно в первой версии</Button>
          </div>
        )}
      </div>

      {/* История оплат */}
      <div className="mt-10">
        <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
          <h2 className="text-lg font-bold tracking-tight">История оплат</h2>
          <Button variant="outline" size="sm" onClick={() => void checkNow()} disabled={checking}>
            <RefreshCw className={cn('w-4 h-4', checking && 'animate-spin')} /> Проверить оплату
          </Button>
        </div>
        {myPayments.length === 0 ? (
          <div className="bf-card p-8 text-center text-muted-foreground text-sm">Платежей пока нет.</div>
        ) : (
          <div className="bf-card divide-y divide-border">
            {myPayments.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm flex-wrap">
                <div className="min-w-0">
                  <div className="font-medium">{formatMoney(p.amount)} · подписка Lite</div>
                  <div className="text-xs text-muted-foreground">{formatDateTime(p.createdAt)} · id {p.providerId}</div>
                </div>
                <span className={cn('rounded-full border px-3 py-1 text-xs font-medium', STATUS_META[p.status].cls)}>
                  {STATUS_META[p.status].label}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </CabinetLayout>
  )
}
