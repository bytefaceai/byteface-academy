import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { ChevronRight, FileEdit, Plus, Trash2 } from 'lucide-react'
import { AdminBadge, CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { Button } from '@/components/ui/button'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog'
import { useStore } from '@/store/AppStore'
import type { LessonStatus } from '@/types'
import { cn } from '@/lib/utils'

export const LESSON_STATUS_META: Record<LessonStatus, { label: string; cls: string }> = {
  published: { label: 'Опубликован', cls: 'text-primary border-primary/40 bg-primary/10' },
  draft: { label: 'Черновик', cls: 'text-muted-foreground border-border bg-muted' },
  hidden: { label: 'Скрыт', cls: 'text-foreground border-border bg-muted' },
}

export default function AdminLessonsPage() {
  const { id } = useParams()
  const { state, lessonsOf, addLesson, deleteLesson, blocksOf } = useStore()
  const navigate = useNavigate()
  const dir = state.directions.find((d) => d.id === id)
  if (!dir) return <Navigate to="/admin/directions" replace />

  const lessons = lessonsOf(dir.id, true)

  const create = () => {
    const lessonId = addLesson(dir.id)
    navigate(`/admin/lessons/${lessonId}`)
  }

  return (
    <CabinetLayout>
      <PageHeader backTo="/admin/directions" title={dir.title} description="Уроки направления" action={<AdminBadge />} />

      <div className="flex justify-end mb-4">
        <Button onClick={create}><Plus className="w-4 h-4" /> Новый урок</Button>
      </div>

      <div className="space-y-3">
        {lessons.map((lesson) => {
          const blocks = blocksOf(lesson.id)
          const meta = LESSON_STATUS_META[lesson.status]
          return (
            <div key={lesson.id} className="bf-card p-4 flex items-center gap-4 flex-wrap">
              <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center font-bold text-sm shrink-0">
                {String(lesson.order).padStart(2, '0')}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold truncate">{lesson.title}</div>
                <div className="text-xs text-muted-foreground">{blocks.length} блоков · порядок {lesson.order}</div>
              </div>
              <span className={cn('rounded-full border px-3 py-1 text-xs font-medium', meta.cls)}>{meta.label}</span>
              <div className="flex items-center gap-1">
                <Button variant="outline" size="sm" asChild>
                  <Link to={`/admin/lessons/${lesson.id}`}>
                    <FileEdit className="w-4 h-4" /> Редактор
                  </Link>
                </Button>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" aria-label="Удалить урок">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Удалить урок?</AlertDialogTitle>
                      <AlertDialogDescription>Урок и все его блоки будут удалены безвозвратно.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Отмена</AlertDialogCancel>
                      <AlertDialogAction onClick={() => deleteLesson(lesson.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                        Удалить
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </div>
          )
        })}
        {lessons.length === 0 && (
          <div className="bf-card p-10 text-center text-muted-foreground">
            Уроков нет. Создайте первый урок — он сохранится как черновик до публикации.
          </div>
        )}
      </div>

      <div className="mt-6">
        <Link to={`/directions/${dir.id}`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
          Как видят ученики <ChevronRight className="w-4 h-4" />
        </Link>
      </div>
    </CabinetLayout>
  )
}
