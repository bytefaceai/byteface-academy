import { useState } from 'react'
import { Navigate, useParams } from 'react-router'
import {
  ArrowDown, ArrowUp, Eye, FileText, Image as ImageIcon, Pencil, Trash2, Type, Video,
} from 'lucide-react'
import { AdminBadge, CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { BlockView } from '@/components/BlockView'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useStore } from '@/store/AppStore'
import type { Block, BlockPayload, BlockType, LessonStatus } from '@/types'
import { cn } from '@/lib/utils'
import { LESSON_STATUS_META } from '@/pages/AdminLessonsPage'

const BLOCK_TYPES: { type: BlockType; label: string; icon: typeof Video }[] = [
  { type: 'video', label: 'Видео', icon: Video },
  { type: 'text', label: 'Текст', icon: Type },
  { type: 'image', label: 'Изображение', icon: ImageIcon },
  { type: 'file', label: 'Файл', icon: FileText },
]

function BlockEditDialog({ block, onClose }: { block: Block | null; onClose: () => void }) {
  const { updateBlock } = useStore()
  const [payload, setPayload] = useState<BlockPayload>(block?.payload ?? {})

  const save = () => {
    if (block) updateBlock(block.id, payload)
    onClose()
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            Блок: {BLOCK_TYPES.find((t) => t.type === block?.type)?.label}
          </DialogTitle>
        </DialogHeader>
        {block && (
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="b-heading">Заголовок блока</Label>
              <Input id="b-heading" value={payload.heading ?? ''} onChange={(e) => setPayload({ ...payload, heading: e.target.value })} />
            </div>
            {block.type === 'video' && (
              <div className="space-y-1.5">
                <Label htmlFor="b-duration">Длительность, секунд</Label>
                <Input
                  id="b-duration" type="number" min={10}
                  value={payload.durationSec ?? 300}
                  onChange={(e) => setPayload({ ...payload, durationSec: Math.max(10, Number(e.target.value)) })}
                />
                <p className="text-xs text-muted-foreground">Видеофайл подключается после выбора видеохостинга (см. ТЗ, вопрос В4). Сейчас воспроизведение моделируется плеером.</p>
              </div>
            )}
            {block.type === 'text' && (
              <div className="space-y-1.5">
                <Label htmlFor="b-text">Текст</Label>
                <Textarea id="b-text" rows={8} value={payload.text ?? ''} onChange={(e) => setPayload({ ...payload, text: e.target.value })} />
              </div>
            )}
            {block.type === 'image' && (
              <p className="text-sm text-muted-foreground">
                Иллюстрация генерируется автоматически. Загрузка собственных изображений появится вместе с файловым хранилищем.
              </p>
            )}
            {block.type === 'file' && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="b-file">Имя файла</Label>
                  <Input id="b-file" value={payload.fileName ?? ''} onChange={(e) => setPayload({ ...payload, fileName: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="b-note">Пояснение</Label>
                  <Input id="b-note" value={payload.note ?? ''} onChange={(e) => setPayload({ ...payload, note: e.target.value })} />
                </div>
              </>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Отмена</Button>
          <Button onClick={save}>Сохранить блок</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function AdminLessonEditorPage() {
  const { id } = useParams()
  const { state, currentUser, blocksOf, saveLesson, addBlock, deleteBlock, moveBlock } = useStore()
  const lesson = state.lessons.find((l) => l.id === id)
  const [editingBlock, setEditingBlock] = useState<Block | null>(null)
  const [preview, setPreview] = useState(false)

  if (!lesson) return <Navigate to="/admin/directions" replace />
  const dir = state.directions.find((d) => d.id === lesson.directionId)
  const blocks = blocksOf(lesson.id)

  if (preview) {
    return (
      <CabinetLayout>
        <PageHeader
          backTo={`/admin/directions/${lesson.directionId}/lessons`}
          title={`Предпросмотр: ${lesson.title}`}
          description="Так урок видят ученики после публикации"
          action={
            <Button variant="outline" onClick={() => setPreview(false)}>
              Вернуться к редактору
            </Button>
          }
        />
        <div className="max-w-3xl space-y-10">
          {blocks.length === 0 && <div className="bf-card p-10 text-center text-muted-foreground">В уроке нет блоков.</div>}
          {blocks.map((b, i) => (
            <BlockView key={b.id} block={b} userId={currentUser!.id} index={i} />
          ))}
        </div>
      </CabinetLayout>
    )
  }

  return (
    <CabinetLayout>
      <PageHeader
        backTo={`/admin/directions/${lesson.directionId}/lessons`}
        title={lesson.title}
        description={dir ? `${dir.title} · редактор урока` : 'Редактор урока'}
        action={<AdminBadge />}
      />

      <div className="grid lg:grid-cols-[1fr_320px] gap-6 items-start">
        {/* Блоки */}
        <div className="space-y-3">
          {blocks.map((block, i) => {
            const meta = BLOCK_TYPES.find((t) => t.type === block.type)!
            return (
              <div key={block.id} className="bf-card p-4 flex items-center gap-3 flex-wrap">
                <div className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center shrink-0">
                  <meta.icon className="w-4 h-4 text-muted-foreground" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-medium truncate">{block.payload.heading || meta.label}</div>
                  <div className="text-xs text-muted-foreground">
                    {meta.label} · {block.type === 'video' ? `${Math.round((block.payload.durationSec ?? 300) / 60)} мин` : block.type === 'text' ? `${(block.payload.text ?? '').length} знаков` : block.type === 'file' ? (block.payload.fileName ?? 'файл') : 'иллюстрация'}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button variant="ghost" size="icon" className="h-8 w-8" disabled={i === 0} onClick={() => moveBlock(block.id, -1)} aria-label="Выше">
                    <ArrowUp className="w-4 h-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8" disabled={i === blocks.length - 1} onClick={() => moveBlock(block.id, 1)} aria-label="Ниже">
                    <ArrowDown className="w-4 h-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setEditingBlock(block)} aria-label="Редактировать блок">
                    <Pencil className="w-4 h-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => deleteBlock(block.id)} aria-label="Удалить блок">
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )
          })}

          {blocks.length === 0 && (
            <div className="bf-card border-dashed p-10 text-center text-muted-foreground">
              Урок пуст. Добавьте блоки — их можно свободно комбинировать и менять порядок.
            </div>
          )}

          <div className="bf-card border-dashed p-4">
            <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground mb-3">Добавить блок</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {BLOCK_TYPES.map((t) => (
                <button
                  key={t.type}
                  type="button"
                  onClick={() => addBlock(lesson.id, t.type)}
                  className="flex flex-col items-center gap-2 rounded-lg border border-border py-4 text-sm font-medium transition-colors hover:bg-accent cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <t.icon className="w-5 h-5 text-muted-foreground" />
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Панель урока */}
        <div className="bf-card p-5 space-y-4 lg:sticky lg:top-6">
          <div className="space-y-1.5">
            <Label htmlFor="l-title">Название урока</Label>
            <Input id="l-title" value={lesson.title} onChange={(e) => saveLesson({ ...lesson, title: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="l-order">Порядок</Label>
              <Input id="l-order" type="number" min={1} value={lesson.order} onChange={(e) => saveLesson({ ...lesson, order: Number(e.target.value) })} />
            </div>
            <div className="space-y-1.5">
              <Label>Статус</Label>
              <Select value={lesson.status} onValueChange={(v) => saveLesson({ ...lesson, status: v as LessonStatus })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="draft">Черновик</SelectItem>
                  <SelectItem value="published">Опубликован</SelectItem>
                  <SelectItem value="hidden">Скрыт</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className={cn('rounded-lg border px-3 py-2 text-sm font-medium', LESSON_STATUS_META[lesson.status].cls)}>
            {LESSON_STATUS_META[lesson.status].label}
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Черновики и скрытые уроки недоступны ученикам, в том числе по прямой ссылке.
          </p>
          <div className="flex flex-col gap-2 pt-2">
            <Button variant="outline" onClick={() => setPreview(true)} disabled={blocks.length === 0}>
              <Eye className="w-4 h-4" /> Предпросмотр
            </Button>
          </div>
        </div>
      </div>

      {editingBlock !== null && <BlockEditDialog block={editingBlock} onClose={() => setEditingBlock(null)} />}
    </CabinetLayout>
  )
}
