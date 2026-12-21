import { useState } from 'react'
import { Paperclip, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { fileToDataUrl } from '@/lib/personal'
import { genId } from '@/store/AppStore'
import { usePersonal } from '@/store/PersonalStore'
import { PRIORITY_LABELS, type Task, type TaskPriority, type TaskStatus } from '@/types/personal'
import { Field } from './PersonalUI'
import { controlClass } from './HabitDialog'

export function emptyTask(title = ''): Task {
  return { id: genId('task'), title, status: 'inbox', priority: 'medium', tags: [], durationMin: 30, subtasks: [], attachments: [], repeat: 'none', important: false, urgent: false, createdAt: new Date().toISOString() }
}

export function TaskDialog({ initial, onClose }: { initial: Task; onClose: (task: Task | null) => void }) {
  const { goals } = usePersonal()
  const [task, setTask] = useState<Task>(() => structuredClone(initial))
  const [tags, setTags] = useState(initial.tags.join(', '))
  const [subtask, setSubtask] = useState('')
  const [error, setError] = useState('')
  const patch = (value: Partial<Task>) => setTask((current) => ({ ...current, ...value }))
  const save = () => {
    if (!task.title.trim()) return setError('Введите название задачи')
    if (task.durationMin < 5) return setError('Длительность должна быть не меньше 5 минут')
    onClose({ ...task, title: task.title.trim(), tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean) })
  }
  return <Dialog open onOpenChange={(open) => !open && onClose(null)}><DialogContent className="sm:max-w-2xl max-h-[92dvh] overflow-y-auto"><DialogHeader><DialogTitle>{initial.title ? 'Настроить задачу' : 'Новая задача'}</DialogTitle></DialogHeader>
    <div className="grid sm:grid-cols-2 gap-4 py-2">
      <div className="sm:col-span-2"><Field label="Название"><Input autoFocus value={task.title} onChange={(e) => patch({ title: e.target.value })} placeholder="Что нужно сделать?" /></Field></div>
      <div className="sm:col-span-2"><Field label="Заметки"><textarea className={controlClass} rows={3} value={task.notes ?? ''} onChange={(e) => patch({ notes: e.target.value })} placeholder="Контекст, ссылка, критерий результата" /></Field></div>
      <Field label="Статус"><select className={controlClass} value={task.status} onChange={(e) => patch({ status: e.target.value as TaskStatus })}><option value="inbox">Без плана</option><option value="todo">К выполнению</option><option value="in_progress">В работе</option><option value="done">Выполнено</option></select></Field>
      <Field label="Приоритет"><select className={controlClass} value={task.priority} onChange={(e) => patch({ priority: e.target.value as TaskPriority })}>{Object.entries(PRIORITY_LABELS).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
      <Field label="Длительность, мин"><Input type="number" min="5" step="5" value={task.durationMin} onChange={(e) => patch({ durationMin: Number(e.target.value) })} /></Field>
      <Field label="Дедлайн"><Input type="date" value={task.dueDate ?? ''} onChange={(e) => patch({ dueDate: e.target.value || undefined })} /></Field>
      <Field label="Дата в расписании"><Input type="date" value={task.scheduledDate ?? ''} onChange={(e) => patch({ scheduledDate: e.target.value || undefined })} /></Field>
      <Field label="Время начала"><Input type="time" value={task.start ?? ''} onChange={(e) => patch({ start: e.target.value || undefined })} /></Field>
      <Field label="Напомнить"><select className={controlClass} value={task.reminderMinutes ?? ''} onChange={(e) => patch({ reminderMinutes: e.target.value === '' ? undefined : Number(e.target.value) })}><option value="">Без напоминания</option><option value="0">В момент дедлайна</option><option value="15">За 15 минут</option><option value="60">За час</option><option value="1440">За день</option></select></Field>
      <Field label="Повторение"><select className={controlClass} value={task.repeat} onChange={(e) => patch({ repeat: e.target.value as Task['repeat'] })}><option value="none">Нет</option><option value="daily">Ежедневно</option><option value="weekly">Еженедельно</option><option value="monthly">Ежемесячно</option></select></Field>
      <div className="sm:col-span-2"><Field label="Теги через запятую"><Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="работа, звонки, дом" /></Field></div>
      <div className="sm:col-span-2"><Field label="Связанная цель"><select className={controlClass} value={task.goalId ?? ''} onChange={(e) => patch({ goalId: e.target.value || undefined })}><option value="">Без связи</option>{goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}</select></Field></div>
      <div className="sm:col-span-2 grid grid-cols-2 gap-3"><label className="min-h-11 flex items-center gap-3 rounded-lg border border-border px-3 cursor-pointer"><input type="checkbox" className="w-5 h-5 accent-primary" checked={task.important} onChange={(e) => patch({ important: e.target.checked })} />Важно</label><label className="min-h-11 flex items-center gap-3 rounded-lg border border-border px-3 cursor-pointer"><input type="checkbox" className="w-5 h-5 accent-primary" checked={task.urgent} onChange={(e) => patch({ urgent: e.target.checked })} />Срочно</label></div>
      <section className="sm:col-span-2 rounded-xl border border-border p-4"><h3 className="text-sm font-semibold mb-3">Подзадачи · {task.subtasks.filter((sub) => sub.done).length}/{task.subtasks.length}</h3><div className="space-y-2">{task.subtasks.map((sub) => <div key={sub.id} className="flex items-center gap-2"><label className="min-h-11 flex flex-1 items-center gap-3 cursor-pointer"><input type="checkbox" className="w-5 h-5 accent-primary" checked={sub.done} onChange={(e) => patch({ subtasks: task.subtasks.map((item) => item.id === sub.id ? { ...item, done: e.target.checked } : item) })} /><span className={sub.done ? 'line-through text-muted-foreground' : ''}>{sub.title}</span></label><button type="button" aria-label="Удалить подзадачу" className="w-11 h-11 text-muted-foreground hover:text-destructive" onClick={() => patch({ subtasks: task.subtasks.filter((item) => item.id !== sub.id) })}><Trash2 className="w-4 h-4" /></button></div>)}</div><div className="flex gap-2 mt-3"><Input aria-label="Новая подзадача" value={subtask} onChange={(e) => setSubtask(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && subtask.trim()) { e.preventDefault(); patch({ subtasks: [...task.subtasks, { id: genId('sub'), title: subtask.trim(), done: false }] }); setSubtask('') } }} placeholder="Добавить шаг" /><Button type="button" variant="outline" onClick={() => { if (!subtask.trim()) return; patch({ subtasks: [...task.subtasks, { id: genId('sub'), title: subtask.trim(), done: false }] }); setSubtask('') }}><Plus className="w-4 h-4" /></Button></div></section>
      <section className="sm:col-span-2"><label className="min-h-11 inline-flex items-center gap-2 rounded-md border border-border px-3 text-sm cursor-pointer"><Paperclip className="w-4 h-4" />Прикрепить файл<input className="sr-only" type="file" onChange={(e) => { const file = e.target.files?.[0]; if (file) void fileToDataUrl(file).then((dataUrl) => patch({ attachments: [...task.attachments, { id: genId('file'), name: file.name, type: file.type, dataUrl }] })).catch((error) => toast.error(error.message)) }} /></label><div className="space-y-2 mt-3">{task.attachments.map((file) => <div key={file.id} className="flex items-center gap-2 text-sm"><a className="min-h-11 flex-1 inline-flex items-center text-primary hover:underline" href={file.dataUrl} download={file.name}>{file.name}</a><button type="button" aria-label={`Удалить ${file.name}`} className="w-11 h-11" onClick={() => patch({ attachments: task.attachments.filter((item) => item.id !== file.id) })}><Trash2 className="w-4 h-4" /></button></div>)}</div></section>
    </div>{error && <p role="alert" className="text-sm text-red-300">{error}</p>}<DialogFooter><Button variant="outline" onClick={() => onClose(null)}>Отмена</Button><Button onClick={save}>Сохранить задачу</Button></DialogFooter></DialogContent></Dialog>
}
