import { useRef, useState } from 'react'
import ICAL from 'ical.js'
import { Bell, CalendarDays, Download, Import, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { usePersonal } from '@/store/PersonalStore'
import { genId } from '@/store/AppStore'
import { dayISO } from '@/lib/dates'
import { daysUntil, downloadFile } from '@/lib/personal'
import type { PlannedEvent } from '@/types/personal'
import { ColorPicker, Field, EmptyState, PanelTitle } from '@/components/personal/PersonalUI'

function icsDate(date: string, time?: string | null) {
  return `${date.replaceAll('-', '')}${time ? `T${time.replace(':', '')}00` : ''}`
}
function escapeIcs(value: string) { return value.replaceAll('\\', '\\\\').replaceAll('\n', '\\n').replaceAll(',', '\\,').replaceAll(';', '\\;') }

export default function PlannerToolsPage() {
  const { events, setEvents, countdowns, setCountdowns, settings, requestNotifications } = usePersonal()
  const [preview, setPreview] = useState<PlannedEvent[]>([])
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [color, setColor] = useState('#a78bfa')
  const fileRef = useRef<HTMLInputElement>(null)

  const exportIcs = () => {
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ByteFace Academy//Planner//RU', 'CALSCALE:GREGORIAN']
    events.forEach((event) => {
      lines.push('BEGIN:VEVENT', `UID:${escapeIcs(event.externalUid ?? event.id + '@byteface.local')}`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`, `SUMMARY:${escapeIcs(event.title)}`)
      if (event.start) {
        lines.push(`DTSTART:${icsDate(event.date, event.start)}`)
        if (event.end) lines.push(`DTEND:${icsDate(event.date, event.end)}`)
      } else lines.push(`DTSTART;VALUE=DATE:${icsDate(event.date)}`)
      if (event.notes) lines.push(`DESCRIPTION:${escapeIcs(event.notes)}`)
      if (event.location) lines.push(`LOCATION:${escapeIcs(event.location)}`)
      lines.push('END:VEVENT')
    })
    lines.push('END:VCALENDAR')
    downloadFile('byteface-calendar.ics', lines.join('\r\n'), 'text/calendar;charset=utf-8')
    toast.success(`Экспортировано событий: ${events.length}`)
  }

  const readIcs = async (file: File) => {
    try {
      const root = new ICAL.Component(ICAL.parse(await file.text()))
      const parsed = root.getAllSubcomponents('vevent').map((component, index) => {
        const event = new ICAL.Event(component)
        const start = event.startDate.toJSDate()
        const end = event.endDate?.toJSDate()
        const allDay = event.startDate.isDate
        const time = (value: Date) => `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`
        return { id: genId('evt'), title: event.summary || 'Событие без названия', date: dayISO(start), start: allDay ? null : time(start), end: allDay || !end ? null : time(end), color: '#60a5fa', externalUid: event.uid || `import-${index}`, notes: event.description || undefined, location: event.location || undefined } satisfies PlannedEvent
      })
      setPreview(parsed)
      toast.success(`Файл прочитан: ${parsed.length} событий. Проверьте предпросмотр.`)
    } catch (error) { toast.error(`Не удалось прочитать ICS: ${(error as Error).message}`) } finally { if (fileRef.current) fileRef.current.value = '' }
  }

  const applyImport = () => {
    const existing = new Set(events.flatMap((event) => [event.externalUid, `${event.title}|${event.date}|${event.start}`].filter(Boolean)))
    const unique = preview.filter((event) => !existing.has(event.externalUid) && !existing.has(`${event.title}|${event.date}|${event.start}`))
    setEvents((items) => [...items, ...unique])
    toast.success(`Добавлено ${unique.length}, дубликатов пропущено ${preview.length - unique.length}`)
    setPreview([])
  }

  return <CabinetLayout><PageHeader title="Календарь и важные даты" description="Импорт и экспорт стандарта ICS, обратные отсчёты и системные напоминания" backTo="/planner" />
    <div className="grid lg:grid-cols-2 gap-4">
      <section className="bf-card p-5"><PanelTitle title="ICS-календарь" description="Google, Apple и Outlook: сначала предпросмотр, затем добавление без дубликатов" /><input ref={fileRef} type="file" accept=".ics,text/calendar" className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; if (file) void readIcs(file) }} /><div className="flex gap-2 flex-wrap"><Button onClick={() => fileRef.current?.click()}><Import className="w-4 h-4" />Импортировать .ics</Button><Button variant="outline" onClick={exportIcs}><Download className="w-4 h-4" />Экспортировать .ics</Button></div><p className="text-xs text-muted-foreground mt-4 leading-relaxed">Это файловый обмен, а не двусторонняя синхронизация. Автоматическое обновление внешнего календаря не заявляется без реальной интеграции.</p>{preview.length > 0 && <div className="mt-5 border-t border-border pt-4"><h3 className="font-semibold text-sm mb-2">Предпросмотр · {preview.length}</h3><div className="max-h-64 overflow-y-auto space-y-2">{preview.slice(0,30).map((event) => <div key={event.id} className="rounded-lg border border-border p-3 text-sm"><b>{event.title}</b><div className="text-xs text-muted-foreground mt-1">{event.date} · {event.start ?? 'весь день'}{event.end ? `–${event.end}` : ''}</div></div>)}</div><div className="flex gap-2 mt-3"><Button onClick={applyImport}>Добавить события</Button><Button variant="outline" onClick={() => setPreview([])}>Отмена</Button></div></div>}</section>
      <section className="bf-card p-5"><PanelTitle title="Уведомления" description="Время, цепочки, место, задачи и регулярные платежи" /><p className="text-sm text-muted-foreground leading-relaxed mb-4">Браузер отправляет уведомления, пока ByteFace открыт. Фоновые push-уведомления при закрытом сайте не имитируются.</p><Button onClick={() => void requestNotifications()}><Bell className="w-4 h-4" />{settings.notificationsEnabled ? 'Проверить разрешение' : 'Разрешить уведомления'}</Button>{settings.notificationsEnabled && <p className="text-sm text-emerald-300 mt-3">Разрешение получено. Условия настраиваются в привычках и задачах.</p>}</section>
    </div>
    <section className="bf-card p-5 mt-4"><PanelTitle title="Новый обратный отсчёт" description="Дедлайн, поездка, запуск или личное событие" /><div className="grid sm:grid-cols-3 gap-3"><Field label="Название"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Запуск проекта" /></Field><Field label="Дата"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field><Field label="Цвет"><ColorPicker value={color} onChange={setColor} /></Field></div><Button className="mt-3" onClick={() => { if (!title.trim() || !date) return toast.error('Введите название и дату'); setCountdowns((items) => [...items, { id: genId('countdown'), title: title.trim(), date, color }]); setTitle(''); setDate('') }}><Plus className="w-4 h-4" />Добавить отсчёт</Button></section>
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">{countdowns.map((item) => { const days = daysUntil(item.date); return <article key={item.id} className="bf-card p-5"><div className="flex items-start justify-between gap-3"><CalendarDays className="w-6 h-6" style={{ color: item.color }} /><button type="button" aria-label={`Удалить отсчёт ${item.title}`} onClick={() => setCountdowns((items) => items.filter((entry) => entry.id !== item.id))} className="w-11 h-11 inline-flex items-center justify-center text-muted-foreground hover:text-destructive"><Trash2 className="w-4 h-4" /></button></div><div className="font-display text-4xl font-bold mt-3" style={{ color: item.color }}>{days >= 0 ? days : `+${-days}`}</div><div className="text-xs text-muted-foreground">{days >= 0 ? 'дней осталось' : 'дней прошло'}</div><h2 className="font-semibold mt-2">{item.title}</h2><p className="text-xs text-muted-foreground mt-1">{item.date}</p></article>})}</div>{!countdowns.length && <div className="mt-4"><EmptyState title="Важных дат пока нет" description="Добавьте дату выше — она появится на настраиваемом экране «Сегодня»." icon={<CalendarDays className="w-6 h-6" />} /></div>}
  </CabinetLayout>
}
