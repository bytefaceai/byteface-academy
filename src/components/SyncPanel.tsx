import { useState } from 'react'
import { Cloud, CloudOff, Send, Smartphone, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { API_URL, getWorkerSyncKey, requestWorkerSyncKey, setWorkerSyncKey } from '@/lib/api'
import { useStore } from '@/store/AppStore'

/** Подсказка: как добавлять операции с телефона. */
function SyncGuide({ syncKey, onClose }: { syncKey: string; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Добавление операций с телефона</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2 text-sm leading-relaxed">
          <p className="text-muted-foreground">
            Проще всего — через бота: операция сама появится в «Финансах» в течение 30 секунд,
            страница подтягивает её автоматически.
          </p>
          <ol className="list-decimal list-inside space-y-2">
            <li>Откройте бота <b>@Bytefacegg_bot</b> в Telegram.</li>
            <li>Напишите <b>«500 еда»</b> — это расход 500 ₽ на еду.</li>
            <li>Напишите <b>«+20000 зарплата»</b> — это доход (плюс в начале).</li>
          </ol>

          <div className="rounded-lg border border-border bg-background/40 p-3 space-y-2 text-xs">
            <div className="font-medium text-sm">Для продвинутых: команда на iPhone</div>
            <div>В приложении <b>«Команды»</b> создайте команду: «Запросить ввод» (число) → «Получить содержимое URL»:</div>
            <ul className="list-disc list-inside ml-2 space-y-1">
              <li>Метод: <b>POST</b></li>
              <li>URL: <code className="break-all">{API_URL}/api/tx</code></li>
              <li>Заголовки: <code>Content-Type: application/json</code> и <code className="break-all">Authorization: Bearer {syncKey}</code></li>
              <li>Тело (JSON): <code>{'{"type":"expense","amount":500,"category":"Еда"}'}</code></li>
            </ul>
            <div className="text-muted-foreground">Ваш ключ синхронизации:</div>
            <code className="block rounded bg-muted/60 p-2 break-all">{syncKey}</code>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** Панель синхронизации финансов с ботом. Живёт на Главной. */
export function SyncPanel() {
  const { currentUser } = useStore()
  const [syncKey, setSyncKey] = useState<string | null>(() => getWorkerSyncKey())
  const [connecting, setConnecting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [guideOpen, setGuideOpen] = useState(false)

  const hasTg = !!currentUser?.telegramId

  const enableSync = async () => {
    setConnecting(true)
    setError(null)
    try {
      const key = await requestWorkerSyncKey()
      if (!key) {
        setError('Не получилось включить синхронизацию. Выйдите из кабинета и войдите заново через Telegram.')
        return
      }
      setWorkerSyncKey(key)
      setSyncKey(key)
    } finally {
      setConnecting(false)
    }
  }

  const disableSync = () => {
    setWorkerSyncKey(null)
    setSyncKey(null)
  }

  if (syncKey) {
    return (
      <>
        <div className="bf-card p-4 flex items-center gap-3 flex-wrap">
          <Send className="w-5 h-5 text-primary shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium">Синхронизация с ботом работает</div>
            <div className="text-xs text-muted-foreground">
              Пишите боту @Bytefacegg_bot «500 еда» — операция появится в «Финансах» в течение 30 секунд.
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => setGuideOpen(true)}>
            <Smartphone className="w-3.5 h-3.5" /> С телефона
          </Button>
          <Button variant="ghost" size="sm" onClick={disableSync} className="text-muted-foreground">
            <X className="w-3.5 h-3.5" /> Отключить
          </Button>
        </div>
        {guideOpen && <SyncGuide syncKey={syncKey} onClose={() => setGuideOpen(false)} />}
      </>
    )
  }

  return (
    <div className="bf-card p-4">
      <div className="flex items-start gap-3 flex-wrap">
        <CloudOff className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium">Синхронизация с телефоном выключена</div>
          <div className="text-xs text-muted-foreground mt-0.5 mb-3">
            Включите её — и операции из Telegram-бота будут сами появляться в разделе «Финансы» на всех устройствах.
          </div>
          {hasTg ? (
            <Button onClick={enableSync} disabled={connecting}>
              <Cloud className="w-4 h-4" /> {connecting ? 'Подключение…' : 'Включить синхронизацию'}
            </Button>
          ) : (
            <div className="text-xs text-muted-foreground">
              Войдите в кабинет через Telegram, чтобы включить синхронизацию финансов с ботом.
            </div>
          )}
          {error && <div className="text-xs text-destructive mt-2">{error}</div>}
        </div>
      </div>
    </div>
  )
}
