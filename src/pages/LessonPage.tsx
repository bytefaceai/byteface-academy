import { useEffect, useRef } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { CheckCircle2, ChevronLeft, ChevronRight, PartyPopper } from 'lucide-react'
import { toast } from 'sonner'
import { BlockView } from '@/components/BlockView'
import { CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { Button } from '@/components/ui/button'
import { useStore } from '@/store/AppStore'

export default function LessonPage() {
  const { id } = useParams()
  const { state, currentUser, blocksOf, lessonState, isSubActive, markLessonCompleted, lessonsOf } = useStore()
  const userId = currentUser!.id
  const lesson = state.lessons.find((l) => l.id === id)

  const completed = lesson ? lessonState(userId, lesson.id) === 'completed' : false
  const wasCompleted = useRef(completed)

  useEffect(() => {
    if (!wasCompleted.current && completed && lesson) {
      toast.success('Урок пройден', {
        description: 'Прогресс направления обновлён автоматически.',
        icon: <PartyPopper className="w-4 h-4" />,
      })
    }
    wasCompleted.current = completed
  }, [completed, lesson])

  if (!lesson) return <Navigate to="/directions" replace />
  if (!isSubActive(userId)) return <Navigate to="/subscription" replace />

  const blocks = blocksOf(lesson.id)
  const hasVideo = blocks.some((b) => b.type === 'video')
  const siblings = lessonsOf(lesson.directionId, false)
  const idx = siblings.findIndex((l) => l.id === lesson.id)
  const prev = siblings[idx - 1]
  const next = siblings[idx + 1]
  const dir = state.directions.find((d) => d.id === lesson.directionId)

  return (
    <CabinetLayout>
      <PageHeader
        backTo={`/directions/${lesson.directionId}`}
        title={lesson.title}
        description={dir ? `${dir.title} · урок ${lesson.order} из ${siblings.length}` : undefined}
      />

      <div className="max-w-3xl space-y-10">
        {blocks.map((b, i) => (
          <BlockView key={b.id} block={b} userId={userId} index={i} />
        ))}

        {blocks.length === 0 && (
          <div className="bf-card p-10 text-center text-muted-foreground">В уроке пока нет материалов.</div>
        )}

        {!hasVideo && !completed && (
          <div className="bf-card border-dashed p-6 flex flex-wrap items-center gap-4">
            <p className="text-sm text-muted-foreground flex-1 min-w-52">
              В этом уроке нет видео. Отметьте его пройденным вручную — прогресс направления обновится.
            </p>
            <Button onClick={() => markLessonCompleted(userId, lesson.id)}>
              <CheckCircle2 className="w-4 h-4" /> Отметить пройденным
            </Button>
          </div>
        )}

        <nav className="flex items-center justify-between gap-3 pt-2 border-t border-border">
          {prev ? (
            <Button variant="outline" asChild>
              <Link to={`/lessons/${prev.id}`}>
                <ChevronLeft className="w-4 h-4" /> {prev.title}
              </Link>
            </Button>
          ) : <span />}
          {next ? (
            <Button variant="outline" asChild>
              <Link to={`/lessons/${next.id}`}>
                {next.title} <ChevronRight className="w-4 h-4" />
              </Link>
            </Button>
          ) : (
            <Button variant="outline" asChild>
              <Link to={`/directions/${lesson.directionId}`}>К направлению</Link>
            </Button>
          )}
        </nav>
      </div>
    </CabinetLayout>
  )
}
