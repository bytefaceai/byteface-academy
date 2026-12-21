import { useEffect, useRef, useState } from 'react'
import { Check, ExternalLink, Loader2, Lock, RefreshCw, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { useStore } from '@/store/AppStore'
import { fetchEntitlement, getWorkerSyncKey } from '@/lib/api'
import { cn } from '@/lib/utils'

type Step = 'form' | 'processing' | 'done'

const DEMO_PAYMENTS_ENABLED = import.meta.env.VITE_ENABLE_DEMO_PAYMENTS === 'true'

/**
 * Сценарий оплаты подписки Lite.
 * С payUrl: переход на платёжную страницу Tribute, доступ активируется серверным
 * вебхуком, диалог проверяет entitlement и применяет его локально.
 * Без payUrl: демо-режим для презентации.
 */
export function PayDialog({ userId, payUrl, trigger }: { userId: string; payUrl?: string; trigger: React.ReactNode }) {
  const { payLite, applyEntitlement } = useStore()
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<Step>('form')
  const [activated, setActivated] = useState(false)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const demoMode = !payUrl && DEMO_PAYMENTS_ENABLED

  const stopPolling = () => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null }
  }

  // Опрашиваем сервер: как только Tribute-платёж подтверждён — применяем доступ
  useEffect(() => {
    if (!open || step !== 'processing' || !payUrl) return
    const check = async () => {
      const key = getWorkerSyncKey()
      if (!key) return
      const res = await fetchEntitlement(key)
      if (res?.entitlement && new Date(res.entitlement.until).getTime() > Date.now()) {
        stopPolling()
        applyEntitlement(userId, res.entitlement.plan, res.entitlement.until, res.payments)
        setActivated(true)
        setStep('done')
      }
    }
    void check()
    timerRef.current = setInterval(() => void check(), 5000)
    return stopPolling
  }, [open, step, payUrl, userId, applyEntitlement])

  const startDemoPayment = () => {
    setStep('processing')
    setTimeout(() => {
      payLite(userId)
      setActivated(true)
      setStep('done')
    }, 1600)
  }

  const goToTribute = () => {
    if (payUrl) window.open(payUrl, '_blank', 'noopener,noreferrer')
    setStep('processing')
  }

  const close = () => {
    stopPolling()
    setOpen(false)
    setTimeout(() => { setStep('form'); setActivated(false) }, 250)
  }

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        {step === 'form' && (
          <>
            <DialogHeader>
              <DialogTitle>Оплата подписки Lite</DialogTitle>
              <DialogDescription>Подписка 100 ₽/мес с автопродлением — доступ ко всем 10 направлениям. Оплата картой или СБП напрямую в рублях.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div className="bf-card p-4 text-sm space-y-2">
                <div className="flex justify-between"><span className="text-muted-foreground">Тариф</span><span className="font-medium">Lite, помесячно</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">К оплате</span><span className="font-bold">100 ₽ / мес</span></div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Провайдер</span>
                  <span className="font-medium">{payUrl ? 'Tribute' : demoMode ? 'Демо-эквайринг' : 'Не настроен'}</span>
                </div>
              </div>
              <p className="text-xs text-muted-foreground flex gap-2">
                <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                {payUrl
                  ? 'Оплата картой или СБП напрямую в рублях на странице Tribute. Tribute добавляет сервисный сбор (~12%) поверх цены — доступ активируется автоматически сразу после оплаты.'
                  : demoMode
                    ? 'Демо-режим: оплата симулируется без списания средств. Не используйте этот режим в боевой сборке.'
                    : 'Платёжная ссылка ещё не настроена. Симуляция оплаты отключена.'}
              </p>
              {payUrl ? (
                <Button className="w-full" size="lg" onClick={goToTribute}>
                  <ExternalLink className="w-4 h-4" /> Оплатить 100 ₽ через Tribute
                </Button>
              ) : demoMode ? (
                <Button className="w-full" size="lg" onClick={startDemoPayment}>
                  <Send className="w-4 h-4" /> Оплатить 100 ₽
                </Button>
              ) : (
                <Button className="w-full" size="lg" disabled>Оплата временно недоступна</Button>
              )}
            </div>
          </>
        )}

        {step === 'processing' && (
          <div className="flex flex-col items-center py-10 gap-4">
            {payUrl ? (
              <>
                <div className="w-14 h-14 rounded-full bg-primary/15 text-primary flex items-center justify-center">
                  <ExternalLink className="w-6 h-6" />
                </div>
                <div className="text-center">
                  <div className="font-semibold">Завершите оплату в Telegram</div>
                  <div className="text-sm text-muted-foreground mt-1 max-w-xs">
                    Мы открыли страницу оплаты Tribute. Это окно само проверит платёж и активирует подписку — ничего нажимать не нужно.
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Проверяем оплату каждые 5 секунд…
                </div>
                <Button variant="outline" className="w-full" onClick={close}>Закрыть, проверю позже</Button>
                <p className="text-xs text-muted-foreground text-center">
                  Не открылась вкладка?{' '}
                  <a href={payUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                    Перейти к оплате
                  </a>
                </p>
              </>
            ) : (
              <>
                <Loader2 className="w-9 h-9 animate-spin text-primary" />
                <div className="text-center">
                  <div className="font-semibold">Ожидаем подтверждение оплаты</div>
                  <div className="text-sm text-muted-foreground mt-1">Проверяем уведомление провайдера на сервере…</div>
                </div>
              </>
            )}
          </div>
        )}

        {step === 'done' && (
          <div className="flex flex-col items-center py-8 gap-4 text-center">
            <div className={cn('w-14 h-14 rounded-full bg-primary/15 text-primary flex items-center justify-center')}>
              {activated ? <Check className="w-6 h-6" /> : <Send className="w-6 h-6 -rotate-12" />}
            </div>
            <div>
              <div className="text-lg font-bold">{payUrl ? (activated ? 'Подписка активирована' : 'Заявка на оплату создана') : 'Оплата прошла'}</div>
              <div className="text-sm text-muted-foreground mt-1">
                {payUrl
                  ? (activated
                      ? 'Оплата подтверждена Tribute, доступ открыт. Приятного обучения!'
                      : 'Как только Tribute подтвердит платёж, подписка активируется автоматически при следующей проверке.')
                  : 'Подписка Lite продлена на 30 дней. Платёж записан в реестр.'}
              </div>
            </div>
            {payUrl && !activated && (
              <Button variant="outline" className="w-full" onClick={() => setStep('processing')}>
                <RefreshCw className="w-4 h-4" /> Проверить оплату ещё раз
              </Button>
            )}
            <Button className="w-full" onClick={close}>Готово</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
