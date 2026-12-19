import { useState } from 'react'
import { Check, ExternalLink, Loader2, Lock, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { useStore } from '@/store/AppStore'
import { cn } from '@/lib/utils'

type Step = 'form' | 'processing' | 'done'

/** Ссылка на товар «Подписка Lite» в Tribute (задаётся в .env, см. .env.example). */
const TRIBUTE_PAY_URL: string = import.meta.env.VITE_TRIBUTE_PAY_URL || ''

/** Сценарий оплаты подписки Lite.
 *  Продакшен: переход на платёжную страницу Tribute, доступ активируется
 *  серверным вебхуком (см. payments/README.md). Без ссылки — демо-режим. */
export function PayDialog({ userId, trigger }: { userId: string; trigger: React.ReactNode }) {
  const { payLite } = useStore()
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<Step>('form')

  const startDemoPayment = () => {
    setStep('processing')
    // имитация ожидания подтверждения провайдера
    setTimeout(() => {
      payLite(userId)
      setStep('done')
    }, 1600)
  }

  const goToTribute = () => {
    window.open(TRIBUTE_PAY_URL, '_blank', 'noopener,noreferrer')
    setStep('processing')
  }

  const close = () => {
    setOpen(false)
    setTimeout(() => setStep('form'), 250)
  }

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        {step === 'form' && (
          <>
            <DialogHeader>
              <DialogTitle>Оплата подписки Lite</DialogTitle>
              <DialogDescription>1 000 ₽ за 30 дней доступа ко всем 10 направлениям</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div className="bf-card p-4 text-sm space-y-2">
                <div className="flex justify-between"><span className="text-muted-foreground">Тариф</span><span className="font-medium">Lite, 30 дней</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">К оплате</span><span className="font-bold">1 000 ₽</span></div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Провайдер</span>
                  <span className="font-medium">{TRIBUTE_PAY_URL ? 'Tribute' : 'Демо-эквайринг'}</span>
                </div>
              </div>
              <p className="text-xs text-muted-foreground flex gap-2">
                <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                {TRIBUTE_PAY_URL
                  ? 'Оплата проходит на защищённой странице Tribute в Telegram. Доступ активируется автоматически после подтверждения платежа.'
                  : 'Демо-режим: добавьте VITE_TRIBUTE_PAY_URL в .env, чтобы принимать реальные платежи через Tribute. Доступ активируется по серверному подтверждению.'}
              </p>
              {TRIBUTE_PAY_URL ? (
                <Button className="w-full" size="lg" onClick={goToTribute}>
                  <ExternalLink className="w-4 h-4" /> Оплатить 1 000 ₽ через Tribute
                </Button>
              ) : (
                <Button className="w-full" size="lg" onClick={startDemoPayment}>
                  <Send className="w-4 h-4" /> Оплатить 1 000 ₽
                </Button>
              )}
            </div>
          </>
        )}

        {step === 'processing' && (
          <div className="flex flex-col items-center py-10 gap-4">
            {TRIBUTE_PAY_URL ? (
              <>
                <div className="w-14 h-14 rounded-full bg-primary/15 text-primary flex items-center justify-center">
                  <ExternalLink className="w-6 h-6" />
                </div>
                <div className="text-center">
                  <div className="font-semibold">Завершите оплату в Telegram</div>
                  <div className="text-sm text-muted-foreground mt-1 max-w-xs">
                    Мы открыли страницу оплаты Tribute в новой вкладке. После оплаты подписка активируется автоматически в течение минуты.
                  </div>
                </div>
                <Button variant="outline" className="w-full" onClick={close}>Готово, я оплатил</Button>
                <p className="text-xs text-muted-foreground text-center">
                  Не открылась вкладка?{' '}
                  <a href={TRIBUTE_PAY_URL} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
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
              {TRIBUTE_PAY_URL ? <Check className="w-6 h-6" /> : <Send className="w-6 h-6 -rotate-12" />}
            </div>
            <div>
              <div className="text-lg font-bold">{TRIBUTE_PAY_URL ? 'Заявка на оплату создана' : 'Оплата прошла'}</div>
              <div className="text-sm text-muted-foreground mt-1">
                {TRIBUTE_PAY_URL
                  ? 'Как только Tribute подтвердит платёж, подписка Lite продлится на 30 дней, а платёж появится в реестре.'
                  : 'Подписка Lite продлена на 30 дней. Платёж записан в реестр.'}
              </div>
            </div>
            <Button className="w-full" onClick={close}>Готово</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
