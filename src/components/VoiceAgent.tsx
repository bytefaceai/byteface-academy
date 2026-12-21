import { useEffect, useRef, useState } from 'react'
import { Mic, Square, Check, X, Loader2, Sparkles, CalendarDays, Target, Wallet, Flag, Pencil } from 'lucide-react'
import { aiParse, getLastSyncKeyError, getWorkerSyncKey, pushWorkerTransaction, requestWorkerSyncKey, setWorkerSyncKey, type AiAction } from '@/lib/api'
import { loadVoskModel, startVoskSession, type VoskSession } from '@/lib/vosk-stt'
import { canonicalCategory } from '@/lib/categories'
import { genId } from '@/store/AppStore'

/**
 * Голосовой ИИ-агент.
 * Надиктовал день («заработал 30к, завтра в 7 вечера тренировка, сходил в зал») —
 * агент разбирает текст на действия, показывает превью, после подтверждения
 * сам проставляет данные по разделам кабинета.
 * Права — только пользовательские данные: транзакции, события, привычки, цели.
 */

type Phase = 'idle' | 'listening' | 'thinking' | 'preview' | 'applying' | 'done'

interface ActionState {
  tx: { on: boolean; t: AiAction['transactions'][number] }[]
  events: { on: boolean; e: AiAction['events'][number] }[]
  habits: { on: boolean; h: AiAction['habits'][number]; found: boolean; habitId?: string }[]
  goals: { on: boolean; g: AiAction['goals'][number]; found: boolean; goalId?: string }[]
}

const EVENT_COLORS = ['#a78bfa', '#60a5fa', '#34d399', '#fbbf24', '#f472b6', '#22d3ee']

const fmtMoney = (n: number) => new Intl.NumberFormat('ru-RU').format(n)
const fmtDate = (iso: string) => {
  try {
    return new Date(iso + 'T00:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })
  } catch {
    return iso
  }
}

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
function writeJSON(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value))
  window.dispatchEvent(new StorageEvent('storage', { key }))
}

export function VoiceAgent() {
  const [open, setOpen] = useState(false)
  const [phase, setPhase] = useState<Phase>('idle')
  const [transcript, setTranscript] = useState('')
  const [liveText, setLiveText] = useState('')
  const [manualText, setManualText] = useState('')
  const [error, setError] = useState('')
  const [, setResult] = useState<AiAction | null>(null)
  const [actions, setActions] = useState<ActionState | null>(null)
  const [doneText, setDoneText] = useState('')
  const [sttMode, setSttMode] = useState<'browser' | 'vosk'>(() => {
    try { return localStorage.getItem('bfa-stt-mode-v1') === 'vosk' ? 'vosk' : 'browser' } catch { return 'browser' }
  })
  const [voskLoad, setVoskLoad] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const recRef = useRef<{ stop: () => void } | null>(null)
  const voskRef = useRef<VoskSession | null>(null)
  const voskTextRef = useRef('')
  const lastEndRef = useRef(0)
  const stoppingRef = useRef(false)
  const discardRef = useRef(false)
  const panelRef = useRef<HTMLDivElement>(null)

  const SR =
    typeof window !== 'undefined'
      ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)
      : null

  const stopRecording = () => {
    stoppingRef.current = true
    if (voskRef.current) {
      const session = voskRef.current
      voskRef.current = null
      void session.stop().then((text) => {
        lastEndRef.current = Date.now()
        setLiveText('')
        if (discardRef.current) {
          discardRef.current = false
          setPhase('idle')
          return
        }
        stoppingRef.current = false
        if (text.trim()) void send(text.trim())
        else setPhase((p) => (p === 'listening' ? 'idle' : p))
      })
      return
    }
    try { recRef.current?.stop() } catch { /* уже остановлен */ }
    recRef.current = null
  }

  const startVoskRecording = async () => {
    setError('')
    setLiveText('')
    setTranscript('')
    setPhase('listening')
    setVoskLoad('loading')
    try {
      await loadVoskModel()
      setVoskLoad('ready')
    } catch {
      setVoskLoad('error')
      setPhase('idle')
      setError('Офлайн-модель не загрузилась (нужно ~45 МБ трафика один раз). Проверьте интернет — или переключитесь на стандартное распознавание.')
      return
    }
    try {
      const session = await startVoskSession((partial) => {
        voskTextRef.current = partial
        setLiveText(partial)
      })
      voskRef.current = session
    } catch {
      voskRef.current = null
      setPhase('idle')
      setError('Нет доступа к микрофону. Разрешите запись в настройках браузера или напишите текстом.')
    }
  }

  const switchMode = (mode: 'browser' | 'vosk') => {
    setSttMode(mode)
    try { localStorage.setItem('bfa-stt-mode-v1', mode) } catch { /* ignore */ }
    // предзагружаем модель сразу, чтобы на записи не ждать
    if (mode === 'vosk' && voskLoad === 'idle') {
      setVoskLoad('loading')
      loadVoskModel()
        .then(() => setVoskLoad('ready'))
        .catch(() => setVoskLoad('error'))
    }
  }

  const startRecording = () => {
    if (sttMode === 'vosk') {
      void startVoskRecording()
      return
    }
    setError('')
    setLiveText('')
    setTranscript('')
    if (!SR) {
      setError('Распознавание голоса недоступно в этом браузере — напишите текстом ниже.')
      return
    }
    // iOS не даёт перезапустить микрофон сразу после остановки — ждём немного
    const wait = Math.max(0, 500 - (Date.now() - lastEndRef.current))
    const begin = () => {
      if (recRef.current) return
      const rec = new SR()
      rec.lang = 'ru-RU'
      rec.interimResults = true
      rec.continuous = true // непрерывно: режем только кнопкой «стоп», iOS не обрывает на паузе
      stoppingRef.current = false
      let final = ''
      let lastInterim = '' // iOS часто не помечает результат как final — на стопе берём последний черновик
      rec.onresult = (ev: any) => {
        let interim = ''
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          if (ev.results[i].isFinal) final += ev.results[i][0].transcript
          else interim += ev.results[i][0].transcript
        }
        if (interim) lastInterim = interim
        setLiveText(interim)
        setTranscript(final)
      }
      rec.onerror = (ev: any) => {
        recRef.current = null
        lastEndRef.current = Date.now()
        setLiveText('')
        const code = ev.error || ''
        if (code === 'aborted') {
          setPhase((p) => (p === 'listening' ? 'idle' : p))
          return
        }
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setError('Нет доступа к микрофону. Разрешите запись в настройках браузера или напишите текстом.')
        } else if (code === 'no-speech') {
          setError('Не расслышал речь — попробуйте ближе к микрофону или напишите текстом.')
          setPhase('idle')
          return
        } else if (code === 'network') {
          setError('Голосовое распознавание требует сеть. Проверьте интернет или напишите текстом.')
        } else {
          setError(`Ошибка микрофона (${code}) — попробуйте ещё раз или напишите текстом.`)
        }
        setPhase('idle')
      }
      rec.onend = () => {
        recRef.current = null
        lastEndRef.current = Date.now()
        setLiveText('')
        if (discardRef.current) {
          discardRef.current = false
          setPhase('idle')
          return
        }
        const text = (final.trim() || lastInterim.trim())
        const userStopped = stoppingRef.current
        stoppingRef.current = false
        if (text && userStopped) {
          void send(text)
        } else if (text) {
          // запись оборвалась сама (например iOS) — текст не теряем, оставляем в поле ввода
          setManualText(text)
          setError('Запись прервалась — дополните фразу или нажмите «Отправить».')
          setPhase('idle')
        } else {
          setPhase((p) => (p === 'listening' ? 'idle' : p))
        }
      }
      recRef.current = rec
      setPhase('listening')
      try {
        rec.start()
      } catch {
        recRef.current = null
        setPhase('idle')
        setError('Микрофон занят — подождите секунду и повторите.')
      }
    }
    if (wait > 0) setTimeout(begin, wait)
    else begin()
  }

  const send = async (text: string) => {
    setPhase('thinking')
    setError('')
    try {
      let key = getWorkerSyncKey()
      if (!key) {
        key = await requestWorkerSyncKey()
        setWorkerSyncKey(key)
      }
      if (!key) {
        const inMiniApp = Boolean((window as any).Telegram?.WebApp?.initData)
        const detail = getLastSyncKeyError()
        throw new Error(
          inMiniApp
            ? `Сервер синхронизации недоступен (${detail || 'нет ответа'}). Проверьте интернет и повторите.`
            : 'Ключ синхронизации выдаётся при входе через бота: откройте @Bytefacegg_bot → «🎓 Открыть академию» — агент заработает сразу.',
        )
      }
      const res = await aiParse(key, text)
      const habits = readJSON<Array<{ id: string; name: string }>>('bfa-habits-v1', [])
      const goals = readJSON<Array<{ id: string; title: string }>>('bfa-goals-v1', [])
      const norm = (s: string) => s.trim().toLowerCase()
      setResult(res)
      setActions({
        tx: res.transactions.map((t) => ({ on: true, t })),
        events: res.events.map((e) => ({ on: true, e })),
        habits: res.habits.map((h) => {
          const found = habits.find((x) => norm(x.name) === norm(h.name))
          return { on: Boolean(found), h, found: Boolean(found), habitId: found?.id }
        }),
        goals: res.goals.map((g) => {
          const found = goals.find((x) => norm(x.title) === norm(g.title))
          return { on: Boolean(found), g, found: Boolean(found), goalId: found?.id }
        }),
      })
      const total = res.transactions.length + res.events.length + res.habits.length + res.goals.length
      if (total === 0) {
        setError('Не распознал действий в этой фразе. Попробуйте иначе: «потратил 500 на еду, завтра в 18:00 тренировка».')
        setPhase('idle')
        return
      }
      setPhase('preview')
    } catch (e) {
      setError((e as Error).message || 'Не удалось связаться с агентом')
      setPhase('idle')
    }
  }

  const toggleTxType = (i: number) => {
    if (!actions) return
    setActions({
      ...actions,
      tx: actions.tx.map((x, j) => (j === i ? { ...x, t: { ...x.t, type: x.t.type === 'income' ? 'expense' : 'income' } } : x)),
    })
  }

  const editTx = (i: number) => {
    if (!actions) return
    const t = actions.tx[i].t
    const amountStr = window.prompt('Сумма:', String(t.amount))
    if (amountStr === null) return
    const amount = Math.round(Number(amountStr.replace(/\s/g, '').replace(',', '.')) * 100) / 100
    if (!Number.isFinite(amount) || amount <= 0) return
    const cat = window.prompt('Категория:', t.category)
    if (cat === null) return
    const note = window.prompt('Комментарий (можно пусто):', t.note || '')
    if (note === null) return
    setActions({
      ...actions,
      tx: actions.tx.map((x, j) => (j === i ? { ...x, t: { ...x.t, amount, category: cat.trim().slice(0, 40) || t.category, note: note.trim().slice(0, 120) } } : x)),
    })
  }

  const editEventTitle = (i: number) => {
    if (!actions) return
    const e = actions.events[i].e
    const title = window.prompt('Название события:', e.title)
    if (title === null) return
    const trimmed = title.trim().slice(0, 80)
    if (!trimmed) return
    setActions({
      ...actions,
      events: actions.events.map((x, j) => (j === i ? { ...x, e: { ...x.e, title: trimmed } } : x)),
    })
  }

  const apply = async () => {
    if (!actions) return
    setPhase('applying')
    let key = getWorkerSyncKey()
    let txDone = 0
    let evtDone = 0
    let habitDone = 0
    let goalDone = 0

    for (const a of actions.tx) {
      if (!a.on) continue
      const t = a.t
      const category = canonicalCategory(t.category)
      if (key) {
        try {
          await pushWorkerTransaction(key, { type: t.type, amount: t.amount, category, date: t.date, note: t.note })
          txDone++
          continue
        } catch { /* fallback на локальное хранилище */ }
      }
      const txs = readJSON<Array<Record<string, unknown>>>('bfa-finance-v1', [])
      txs.push({ id: genId('tx'), type: t.type, amount: t.amount, category, date: t.date, note: t.note })
      writeJSON('bfa-finance-v1', txs)
      txDone++
    }

    const checkedEvents = actions.events.filter((a) => a.on)
    if (checkedEvents.length) {
      const events = readJSON<Array<Record<string, unknown>>>('bfa-events-v1', [])
      checkedEvents.forEach((a, i) => {
        events.push({
          id: genId('evt'),
          title: a.e.title,
          date: a.e.date,
          start: a.e.start,
          end: a.e.end,
          color: EVENT_COLORS[i % EVENT_COLORS.length],
        })
      })
      writeJSON('bfa-events-v1', events)
      evtDone = checkedEvents.length
    }

    if (actions.habits.some((a) => a.on)) {
      const log = readJSON<Record<string, boolean>>('bfa-habit-log-v1', {})
      for (const a of actions.habits) {
        if (!a.on || !a.habitId) continue
        log[`${a.habitId}|${a.h.date}`] = true
        habitDone++
      }
      writeJSON('bfa-habit-log-v1', log)
    }

    if (actions.goals.some((a) => a.on)) {
      const gs = readJSON<Array<{ id: string; current: number }>>('bfa-goals-v1', [])
      for (const a of actions.goals) {
        if (!a.on || !a.goalId) continue
        const g = gs.find((x) => x.id === a.goalId)
        if (g) {
          g.current = (Number(g.current) || 0) + a.g.add
          goalDone++
        }
      }
      writeJSON('bfa-goals-v1', gs)
    }

    const parts: string[] = []
    if (txDone) parts.push(`транзакций: ${txDone}`)
    if (evtDone) parts.push(`событий: ${evtDone}`)
    if (habitDone) parts.push(`отметок привычек: ${habitDone}`)
    if (goalDone) parts.push(`пополнений целей: ${goalDone}`)
    setDoneText(parts.length ? `Готово — ${parts.join(', ')}` : 'Ничего не применено (снимите не лишнее — так тоже можно)')
    setPhase('done')
  }

  const reset = () => {
    stopRecording()
    setPhase('idle')
    setTranscript('')
    setLiveText('')
    setManualText('')
    setError('')
    setResult(null)
    setActions(null)
  }

  const close = () => {
    discardRef.current = true
    stopRecording()
    setOpen(false)
    setTimeout(reset, 200)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) close()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const totalChecked =
    (actions?.tx.filter((a) => a.on).length ?? 0) +
    (actions?.events.filter((a) => a.on).length ?? 0) +
    (actions?.habits.filter((a) => a.on).length ?? 0) +
    (actions?.goals.filter((a) => a.on).length ?? 0)

  return (
    <>
      {/* Плавающая кнопка-микрофон */}
      <button
        type="button"
        onClick={() => {
          if (phase === 'listening') {
            // во время записи кнопка только останавливает запись, окно не закрывает
            stopRecording()
            return
          }
          if (open) close()
          else {
            reset()
            setOpen(true)
          }
        }}
        className="fixed bottom-5 right-5 z-50 group cursor-pointer"
        aria-label="Голосовой агент"
        title="Голосовой агент: надиктуйте день"
      >
        <span className="absolute inset-0 rounded-full bg-gradient-to-tr from-violet-500 to-fuchsia-500 blur-lg opacity-40 group-hover:opacity-70 transition-opacity" />
        <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-tr from-violet-600 to-fuchsia-500 text-white shadow-[0_8px_30px_-6px_hsl(272_90%_55%/0.7)] border border-white/20 transition-transform group-hover:scale-105">
          {phase === 'listening' ? <Square className="w-5 h-5" /> : <Mic className="w-6 h-6" />}
        </span>
        {phase === 'listening' && (
          <span className="absolute inset-0 rounded-full border-2 border-fuchsia-400 animate-ping" />
        )}
      </button>

      {open && (
        <div
          ref={panelRef}
          className="fixed bottom-[92px] right-5 z-50 w-[calc(100vw-40px)] max-w-md rounded-2xl border border-border bg-popover/95 backdrop-blur-xl shadow-[0_20px_60px_-15px_rgba(0,0,0,0.6)] overflow-hidden"
        >
          <div className="flex items-center gap-2.5 px-4 py-3 border-b border-border bg-gradient-to-r from-violet-600/15 to-fuchsia-500/10">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-tr from-violet-600 to-fuchsia-500 text-white shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold">Голосовой агент</div>
              <div className="text-[11px] text-muted-foreground truncate">Надиктуйте — сам разложу по разделам · v8</div>
            </div>
            <button type="button" onClick={close} className="text-muted-foreground hover:text-foreground cursor-pointer p-1" aria-label="Закрыть">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 max-h-[65vh] overflow-y-auto">
            {/* Запись */}
            {(phase === 'idle' || phase === 'listening') && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={phase === 'listening' ? () => { stopRecording(); setPhase('idle') } : startRecording}
                  className={`w-full flex items-center justify-center gap-2 rounded-xl py-3.5 font-semibold text-sm cursor-pointer transition-colors ${
                    phase === 'listening'
                      ? 'bg-red-500/15 text-red-400 border border-red-500/30'
                      : 'bg-gradient-to-r from-violet-600 to-fuchsia-500 text-white hover:opacity-90'
                  }`}
                >
                  {phase === 'listening' ? (
                    <><Square className="w-4 h-4" /> Остановить запись</>
                  ) : (
                    <><Mic className="w-4 h-4" /> Надиктовать день</>
                  )}
                </button>
                {(liveText || transcript) && phase === 'listening' && (
                  <div className="rounded-xl border border-border bg-background/60 p-3 text-sm leading-relaxed">
                    {transcript && <span>{transcript} </span>}
                    {liveText && <span className="text-muted-foreground">{liveText}</span>}
                  </div>
                )}
                {/* Выбор движка распознавания */}
                <div className="flex items-center gap-2 rounded-xl border border-border bg-background/40 px-3 py-2">
                  <span className="text-[11px] text-muted-foreground shrink-0">Распознавание:</span>
                  <div className="flex flex-1 gap-1">
                    {([
                      ['browser', 'Быстрое'],
                      ['vosk', 'Точное офлайн'],
                    ] as const).map(([m, label]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => switchMode(m)}
                        className={`flex-1 rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                          sttMode === m
                            ? 'bg-violet-600/25 text-violet-300 border border-violet-500/40'
                            : 'text-muted-foreground border border-transparent hover:bg-background/60'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {sttMode === 'vosk' && voskLoad === 'loading' && <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-400 shrink-0" />}
                  {sttMode === 'vosk' && voskLoad === 'ready' && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                </div>
                {sttMode === 'vosk' && (
                  <div className="text-[11px] text-muted-foreground leading-relaxed">
                    Модель Vosk работает прямо в браузере: первая загрузка ~45 МБ (один раз, потом офлайн), речь не уходит на сторонние серверы.
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <div className="h-px flex-1 bg-border" />
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">или текстом</span>
                  <div className="h-px flex-1 bg-border" />
                </div>
                <div className="flex gap-2">
                  <input
                    value={manualText}
                    onChange={(e) => setManualText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && manualText.trim()) void send(manualText.trim()) }}
                    placeholder="Например: заработал 30к, потратил 500 на еду…"
                    className="flex-1 rounded-xl border border-border bg-background/60 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-violet-500/40"
                  />
                  <button
                    type="button"
                    disabled={!manualText.trim()}
                    onClick={() => void send(manualText.trim())}
                    className="rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-40 cursor-pointer"
                  >
                    Отправить
                  </button>
                </div>
                {error && <div className="text-xs text-amber-400 leading-relaxed">{error}</div>}
                <div className="text-[11px] text-muted-foreground leading-relaxed">
                  Примеры: «потратил 1200 на продукты, завтра в 19:00 тренировка, сегодня позанимался спортом».
                  Перед применением покажу список — вы сможете снять лишнее.
                </div>
              </div>
            )}

            {phase === 'thinking' && (
              <div className="flex flex-col items-center gap-3 py-8 text-muted-foreground">
                <Loader2 className="w-7 h-7 animate-spin text-violet-400" />
                <div className="text-sm">Агент разбирает заметку…</div>
                {transcript && <div className="text-xs max-h-20 overflow-y-auto text-center opacity-70">«{transcript}»</div>}
              </div>
            )}

            {/* Превью */}
            {phase === 'preview' && actions && (
              <div className="space-y-4">
                <div className="text-xs text-muted-foreground">
                  Агент нашёл действия — снимите галочки с лишнего, тапните по строке, чтобы поправить сумму, категорию или тип (ДОХ/РАСХ).
                </div>

                {actions.tx.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                      <Wallet className="w-3.5 h-3.5" /> Финансы
                    </div>
                    <div className="space-y-1.5">
                      {actions.tx.map((a, i) => (
                        <div key={i} className="flex items-center gap-2 rounded-xl border border-border bg-background/50 px-3 py-2">
                          <input type="checkbox" checked={a.on} onChange={(e) => setActions({ ...actions, tx: actions.tx.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)) })} className="accent-violet-500 shrink-0" />
                          <button
                            type="button"
                            onClick={() => toggleTxType(i)}
                            title="Сменить тип (доход/расход)"
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold cursor-pointer shrink-0 transition-colors ${a.t.type === 'income' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'}`}
                          >
                            {a.t.type === 'income' ? 'ДОХ' : 'РАСХ'}
                          </button>
                          <button
                            type="button"
                            onClick={() => editTx(i)}
                            title="Изменить сумму и категорию"
                            className="flex items-center gap-1.5 min-w-0 cursor-pointer text-left"
                          >
                            <span className={`text-sm font-semibold tabular-nums ${a.t.type === 'income' ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {a.t.type === 'income' ? '+' : '−'}{fmtMoney(a.t.amount)} ₽
                            </span>
                            <span className="text-sm truncate">{a.t.category}</span>
                            {a.t.note && <span className="text-[11px] text-muted-foreground italic truncate max-w-[140px]" title={a.t.note}>· {a.t.note}</span>}
                            <Pencil className="w-3 h-3 text-muted-foreground shrink-0" />
                          </button>
                          <span className="text-[11px] text-muted-foreground shrink-0 ml-auto">{fmtDate(a.t.date)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {actions.events.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                      <CalendarDays className="w-3.5 h-3.5" /> Планер
                    </div>
                    <div className="space-y-1.5">
                      {actions.events.map((a, i) => (
                        <div key={i} className="flex items-center gap-3 rounded-xl border border-border bg-background/50 px-3 py-2.5">
                          <input type="checkbox" checked={a.on} onChange={(e) => setActions({ ...actions, events: actions.events.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)) })} className="accent-violet-500" />
                          <button
                            type="button"
                            onClick={() => editEventTitle(i)}
                            title="Изменить название"
                            className="flex items-center gap-1.5 min-w-0 cursor-pointer text-left flex-1"
                          >
                            <span className="text-sm truncate">{a.e.title}</span>
                            <Pencil className="w-3 h-3 text-muted-foreground shrink-0" />
                          </button>
                          <span className="text-[11px] text-muted-foreground shrink-0">
                            {fmtDate(a.e.date)}{a.e.start ? ` · ${a.e.start}–${a.e.end}` : ' · весь день'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {actions.habits.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                      <Target className="w-3.5 h-3.5" /> Привычки
                    </div>
                    <div className="space-y-1.5">
                      {actions.habits.map((a, i) => (
                        <label key={i} className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${a.found ? 'border-border bg-background/50 cursor-pointer' : 'border-dashed border-border/60 opacity-60'}`}>
                          <input
                            type="checkbox"
                            disabled={!a.found}
                            checked={a.on}
                            onChange={(e) => setActions({ ...actions, habits: actions.habits.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)) })}
                            className="accent-violet-500"
                          />
                          <span className="text-sm flex-1 min-w-0 truncate">{a.h.name}</span>
                          <span className="text-[11px] text-muted-foreground shrink-0">
                            {a.found ? fmtDate(a.h.date) : 'нет такой привычки'}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {actions.goals.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                      <Flag className="w-3.5 h-3.5" /> Цели на год
                    </div>
                    <div className="space-y-1.5">
                      {actions.goals.map((a, i) => (
                        <label key={i} className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${a.found ? 'border-border bg-background/50 cursor-pointer' : 'border-dashed border-border/60 opacity-60'}`}>
                          <input
                            type="checkbox"
                            disabled={!a.found}
                            checked={a.on}
                            onChange={(e) => setActions({ ...actions, goals: actions.goals.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)) })}
                            className="accent-violet-500"
                          />
                          <span className="text-sm flex-1 min-w-0 truncate">{a.g.title}</span>
                          <span className="text-sm font-semibold text-emerald-400 tabular-nums shrink-0">+{fmtMoney(a.g.add)} ₽</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {error && <div className="text-xs text-amber-400">{error}</div>}

                <div className="flex gap-2 pt-1">
                  <button type="button" onClick={reset} className="flex-1 rounded-xl border border-border py-2.5 text-sm font-medium cursor-pointer hover:bg-accent transition-colors">
                    Заново
                  </button>
                  <button
                    type="button"
                    onClick={() => void apply()}
                    disabled={totalChecked === 0}
                    className="flex-[2] flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-500 py-2.5 text-sm font-semibold text-white disabled:opacity-40 cursor-pointer hover:opacity-90 transition-opacity"
                  >
                    <Check className="w-4 h-4" /> Применить ({totalChecked})
                  </button>
                </div>
              </div>
            )}

            {phase === 'applying' && (
              <div className="flex flex-col items-center gap-3 py-8 text-muted-foreground">
                <Loader2 className="w-7 h-7 animate-spin text-violet-400" />
                <div className="text-sm">Применяю изменения…</div>
              </div>
            )}

            {phase === 'done' && (
              <div className="flex flex-col items-center gap-3 py-6">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                  <Check className="w-6 h-6" />
                </span>
                <div className="text-sm font-medium">{doneText}</div>
                <div className="flex gap-2 w-full pt-2">
                  <button type="button" onClick={close} className="flex-1 rounded-xl border border-border py-2.5 text-sm font-medium cursor-pointer hover:bg-accent transition-colors">
                    Закрыть
                  </button>
                  <button type="button" onClick={reset} className="flex-1 rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground cursor-pointer">
                    Ещё заметка
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
