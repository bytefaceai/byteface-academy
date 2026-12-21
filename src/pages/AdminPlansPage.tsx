import { Check, Lock } from 'lucide-react'
import { AdminBadge, CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useStore } from '@/store/AppStore'

export default function AdminPlansPage() {
  const { state, isSubActive } = useStore()
  const students = state.users.filter((u) => u.role === 'student')
  const activeSubs = students.filter((u) => isSubActive(u.id)).length

  return (
    <CabinetLayout>
      <PageHeader title="Тарифы и доступ" description="Управление тарифами и ручное включение доступа" action={<AdminBadge />} />

      <div className="grid md:grid-cols-2 gap-6 items-start max-w-4xl">
        {/* Lite */}
        <div className="bf-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <span className="font-bold text-lg">Lite</span>
            <Badge className="bg-primary/15 text-primary hover:bg-primary/15 border-none">Продаётся</Badge>
          </div>
          <div className="text-3xl font-bold">1 000 ₽ <span className="text-base font-medium text-muted-foreground">/ 30 дней</span></div>
          <ul className="space-y-2 text-sm text-foreground/90">
            <li className="flex gap-2.5"><Check className="w-4 h-4 text-primary shrink-0 mt-0.5" /> Все 10 направлений</li>
            <li className="flex gap-2.5"><Check className="w-4 h-4 text-primary shrink-0 mt-0.5" /> Видео, тексты, изображения, файлы</li>
            <li className="flex gap-2.5"><Check className="w-4 h-4 text-primary shrink-0 mt-0.5" /> Сохранение прогресса между устройствами</li>
          </ul>
          <div className="rounded-lg bg-muted px-4 py-3 text-sm">
            Активных подписок: <span className="font-bold">{activeSubs}</span> из {students.length} учеников
          </div>
          <p className="text-xs text-muted-foreground">
            Цена и состав зафиксированы в ТЗ. Изменение цены — отдельным решением заказчика.
          </p>
        </div>

        {/* Pro */}
        <div className="bf-card p-6 space-y-4 opacity-95">
          <div className="flex items-center justify-between">
            <span className="font-bold text-lg">Pro</span>
            <Badge variant="outline" className="text-muted-foreground">
              <Lock className="w-3 h-3 mr-1" /> Закрыт
            </Badge>
          </div>
          <div className="text-3xl font-bold text-muted-foreground">10 000 ₽ <span className="text-base font-medium">+ 1 000 ₽ / мес</span></div>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Предполагаемая модель «разовый платёж + подписка» не утверждена (вопрос В3 ТЗ).
            Самостоятельная покупка отключена — до включения тариф недоступен ученикам.
          </p>
          <div className="flex items-center justify-between rounded-lg border border-border px-4 py-3">
            <div className="text-sm">
              <div className="font-medium">Продажа тарифа Pro</div>
              <div className="text-xs text-muted-foreground">Появится после утверждения модели</div>
            </div>
            <Switch disabled checked={false} aria-label="Продажа Pro" />
          </div>
          <p className="text-xs text-muted-foreground">
            Ручное включение Pro пользователю пока не требуется — тариф закрыт на первом этапе. Доступ вручную выдаётся из раздела «Пользователи».
          </p>
        </div>
      </div>

      <div className="mt-8 max-w-4xl">
        <h2 className="text-lg font-bold tracking-tight mb-3">Правила доступа</h2>
        <div className="bf-card divide-y divide-border text-sm">
          <div className="px-5 py-4 flex items-start justify-between gap-4 flex-wrap">
            <div>
              <div className="font-medium">Активация после оплаты</div>
              <div className="text-muted-foreground text-xs mt-0.5">Доступ открывается автоматически по серверному подтверждению платёжного провайдера</div>
            </div>
            <Badge className="bg-primary/15 text-primary hover:bg-primary/15 border-none">Работает</Badge>
          </div>
          <div className="px-5 py-4 flex items-start justify-between gap-4 flex-wrap">
            <div>
              <div className="font-medium">Истечение подписки</div>
              <div className="text-muted-foreground text-xs mt-0.5">Контент закрывается, ученик видит понятное состояние с предложением продлить</div>
            </div>
            <Badge className="bg-primary/15 text-primary hover:bg-primary/15 border-none">Работает</Badge>
          </div>
          <div className="px-5 py-4 flex items-start justify-between gap-4 flex-wrap">
            <div>
              <div className="font-medium">Рекуррентные списания (автопродление)</div>
              <div className="text-muted-foreground text-xs mt-0.5">Зависит от выбранного провайдера (вопрос В2). Пока — ручное продление учеником</div>
            </div>
            <Button variant="outline" size="sm" disabled>После выбора провайдера</Button>
          </div>
        </div>
      </div>
    </CabinetLayout>
  )
}
