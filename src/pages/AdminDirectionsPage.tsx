import { useState } from 'react'
import { Link } from 'react-router'
import { Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react'
import { AdminBadge, CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog'
import { COVER_PALETTE, coverSvg, directionCover } from '@/data/seed'
import { useStore } from '@/store/AppStore'
import type { Direction } from '@/types'
import { cn } from '@/lib/utils'

function DirectionDialog({ initial, onClose }: { initial: Direction | 'new' | null; onClose: () => void }) {
  const { saveDirection, addDirection, state } = useStore()
  const maxOrder = Math.max(0, ...state.directions.map((d) => d.order))
  const [form, setForm] = useState<Direction>(
    initial === 'new' || initial === null
      ? { id: '', title: `Направление ${maxOrder + 1}`, description: '', cover: maxOrder % 10, order: maxOrder + 1, status: 'published' }
      : initial,
  )
  const open = true

  const save = () => {
    if (initial === 'new') addDirectionWithData(form)
    else saveDirection(form)
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{initial === 'new' ? 'Новое направление' : 'Редактирование направления'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="d-title">Название</Label>
            <Input id="d-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="d-desc">Краткое описание</Label>
            <Textarea id="d-desc" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="d-order">Порядок</Label>
              <Input id="d-order" type="number" min={1} value={form.order} onChange={(e) => setForm({ ...form, order: Number(e.target.value) })} />
            </div>
            <div className="space-y-1.5">
              <Label>Статус</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as Direction['status'] })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="published">Опубликовано</SelectItem>
                  <SelectItem value="hidden">Скрыто</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Обложка</Label>
            <div className="grid grid-cols-5 gap-2">
              {COVER_PALETTE.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setForm({ ...form, cover: i })}
                  className={cn(
                    'rounded-lg overflow-hidden border-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    form.cover === i ? 'border-primary' : 'border-transparent opacity-70 hover:opacity-100',
                  )}
                  aria-label={`Обложка ${i + 1}`}
                >
                  <img src={coverSvg({ ...form, cover: i, id: form.id || 'preview' })} alt="" className="w-full aspect-[5/3] object-cover" />
                </button>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Отмена</Button>
          <Button onClick={save}>{initial === 'new' ? 'Создать' : 'Сохранить'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )

  function addDirectionWithData(data: Direction) {
    const id = addDirection()
    saveDirection({ ...data, id })
  }
}

export default function AdminDirectionsPage() {
  const { state, lessonsOf, deleteDirection } = useStore()
  const [editing, setEditing] = useState<Direction | 'new' | null>(null)

  const directions = [...state.directions].sort((a, b) => a.order - b.order)

  return (
    <CabinetLayout>
      <PageHeader
        title="Направления и уроки"
        description="Создание, редактирование, скрытие и публикация контента"
        action={<AdminBadge />}
      />

      <div className="flex justify-end mb-4">
        <Button onClick={() => setEditing('new')}>
          <Plus className="w-4 h-4" /> Новое направление
        </Button>
      </div>

      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
        {directions.map((dir) => {
          const lessons = lessonsOf(dir.id, true)
          const published = lessons.filter((l) => l.status === 'published').length
          return (
            <div key={dir.id} className={cn('bf-card overflow-hidden', dir.status === 'hidden' && 'opacity-60')}>
              <div className="relative">
                <img src={directionCover(dir)} alt="" className="w-full aspect-[5/3] object-cover" />
                {dir.status === 'hidden' && (
                  <div className="absolute inset-0 bg-background/60 flex items-center justify-center">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-background border border-border px-3 py-1 text-xs font-medium">
                      <EyeOff className="w-3.5 h-3.5" /> Скрыто
                    </span>
                  </div>
                )}
              </div>
              <div className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold truncate">{dir.title}</div>
                    <div className="text-xs text-muted-foreground">порядок {dir.order} · опубликовано {published} из {lessons.length}</div>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setEditing(dir)} aria-label="Редактировать">
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" aria-label="Удалить">
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Удалить направление?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Вместе с ним удалятся все уроки и блоки. Прогресс учеников по этому направлению станет недоступен.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Отмена</AlertDialogCancel>
                          <AlertDialogAction onClick={() => deleteDirection(dir.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                            Удалить
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
                <Button variant="outline" className="w-full" asChild>
                  <Link to={`/admin/directions/${dir.id}/lessons`}>
                    <Eye className="w-4 h-4" /> Уроки и редактор
                  </Link>
                </Button>
              </div>
            </div>
          )
        })}
      </div>

      {editing !== null && <DirectionDialog initial={editing} onClose={() => setEditing(null)} />}
    </CabinetLayout>
  )
}
