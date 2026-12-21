import { useEffect, useRef, useState } from 'react'
import { Bell, Cloud, Database, Download, HardDrive, Heart, Import, RotateCcw, ShieldAlert } from 'lucide-react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { CabinetLayout, PageHeader } from '@/components/CabinetLayout'
import { Button } from '@/components/ui/button'
import { usePersonal } from '@/store/PersonalStore'
import { downloadFile } from '@/lib/personal'
import { PanelTitle } from '@/components/personal/PersonalUI'

interface BackupFile { app: string; version: number; exportedAt: string; data: Record<string,unknown> }

export default function SettingsPage() {
  const { settings, requestNotifications, syncKey, transactions, localTransactions, transfers } = usePersonal()
  const [usage, setUsage] = useState<{usage:number;quota:number}|null>(null)
  const [backup, setBackup] = useState<BackupFile|null>(null)
  const [backupName, setBackupName] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => { void navigator.storage?.estimate().then((estimate) => setUsage({usage:estimate.usage??0,quota:estimate.quota??0})).catch(()=>undefined) }, [])
  const exportBackup = () => {
    const data: Record<string,unknown> = {}
    for (let index=0;index<localStorage.length;index++) {
      const key=localStorage.key(index)
      if (!key?.startsWith('bfa-')) continue
      try { data[key]=JSON.parse(localStorage.getItem(key)??'null') } catch { data[key]=localStorage.getItem(key) }
    }
    const payload: BackupFile={app:'ByteFace Academy',version:2,exportedAt:new Date().toISOString(),data}
    downloadFile(`byteface-backup-${new Date().toISOString().slice(0,10)}.json`,JSON.stringify(payload,null,2),'application/json')
    toast.success(`Резервная копия: ${Object.keys(data).length} наборов данных`)
  }
  const readBackup = async (file: File) => {
    try {
      const parsed=JSON.parse(await file.text()) as BackupFile
      if(parsed.app!=='ByteFace Academy'||!parsed.data||typeof parsed.data!=='object') throw new Error('Это не резервная копия ByteFace')
      setBackup(parsed);setBackupName(file.name)
    } catch(error){toast.error((error as Error).message)} finally{if(fileRef.current)fileRef.current.value=''}
  }
  const restore = () => {
    if(!backup) return
    if(!window.confirm(`Восстановить ${Object.keys(backup.data).length} наборов данных? Текущие локальные данные ByteFace будут заменены. Серверные операции не изменятся.`)) return
    const current:string[]=[]
    for(let index=0;index<localStorage.length;index++){const key=localStorage.key(index);if(key?.startsWith('bfa-'))current.push(key)}
    current.forEach((key)=>localStorage.removeItem(key))
    Object.entries(backup.data).forEach(([key,value])=>{if(key.startsWith('bfa-'))localStorage.setItem(key,typeof value==='string'?value:JSON.stringify(value))})
    toast.success('Данные восстановлены. Обновляем приложение.')
    window.setTimeout(()=>window.location.reload(),500)
  }
  const megabytes=(bytes:number)=>`${(bytes/1024/1024).toFixed(1)} МБ`

  return <CabinetLayout><PageHeader title="Данные и интеграции" description="Локальное хранилище, серверная синхронизация и резервные копии — без скрытых обещаний" />
    <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-4 mb-5 flex gap-3"><ShieldAlert className="w-5 h-5 text-amber-300 shrink-0"/><div className="text-sm leading-relaxed"><b>Сделайте резервную копию.</b><p className="text-amber-100/80 mt-1">Привычки, задачи, планы, настройки, вложения, переводы и расширенные поля хранятся в этом браузере. Очистка данных браузера удалит их. Сервер синхронизирует только базовые финансовые операции при доступном канале.</p></div></div>
    <div className="grid lg:grid-cols-2 gap-4"><section className="bf-card p-5"><PanelTitle title="Состояние хранилища" description="Фактические данные текущего профиля" /><div className="space-y-3 text-sm"><div className="flex items-center gap-3"><HardDrive className="w-5 h-5 text-primary"/><span>Занято в браузере: {usage?`${megabytes(usage.usage)}${usage.quota?` из ${megabytes(usage.quota)}`:''}`:'оценка недоступна'}</span></div><div className="flex items-center gap-3"><Database className="w-5 h-5 text-cyan-300"/><span>Операций в текущем представлении: {transactions.length}; локальных: {localTransactions.length}; переводов: {transfers.length}</span></div><div className="flex items-center gap-3"><Cloud className="w-5 h-5 text-emerald-300"/><span>{syncKey?'Серверный канал базовых операций настроен':'Серверный канал не настроен — данные локальные'}</span></div></div></section><section className="bf-card p-5"><PanelTitle title="Уведомления" description="Привычки, задачи и платежи, пока сайт открыт" /><Button onClick={()=>void requestNotifications()}><Bell className="w-4 h-4"/>{settings.notificationsEnabled?'Проверить разрешение':'Включить уведомления'}</Button></section></div>
    <section className="bf-card p-5 mt-4"><PanelTitle title="JSON backup / restore" description="Полная локальная копия включая настройки и небольшие вложения. Серверные записи копируются только если уже загружены в локальные данные." /><div className="flex gap-2 flex-wrap"><Button onClick={exportBackup}><Download className="w-4 h-4"/>Скачать JSON-копию</Button><Button variant="outline" onClick={()=>fileRef.current?.click()}><Import className="w-4 h-4"/>Выбрать копию</Button><Link to="/finance"><Button variant="outline">Экспорт CSV в финансах</Button></Link></div><input ref={fileRef} className="sr-only" type="file" accept=".json,application/json" onChange={(e)=>{const file=e.target.files?.[0];if(file)void readBackup(file)}}/>{backup&&<div className="mt-5 rounded-xl border border-border p-4"><h3 className="font-semibold text-sm">Предпросмотр: {backupName}</h3><p className="text-sm text-muted-foreground mt-2">Создана: {new Date(backup.exportedAt).toLocaleString('ru-RU')} · наборов: {Object.keys(backup.data).length} · версия: {backup.version}</p><div className="max-h-36 overflow-y-auto mt-3 text-xs text-muted-foreground">{Object.keys(backup.data).map((key)=><div key={key}>{key}</div>)}</div><Button className="mt-4" variant="destructive" onClick={restore}><RotateCcw className="w-4 h-4"/>Восстановить с заменой</Button></div>}</section>
    <section className="bf-card p-5 mt-4"><PanelTitle title="Внешние источники" description="Работают реальные файловые сценарии без несуществующих подключений" /><div className="grid sm:grid-cols-2 gap-3"><Link to="/tracker" className="min-h-20 rounded-xl border border-border p-4 hover:border-primary/40"><Heart className="w-5 h-5 text-pink-300 mb-2"/><b className="text-sm">Health / CSV</b><p className="text-xs text-muted-foreground mt-1">Автоотметки по шагам, сну, воде и тренировкам</p></Link><Link to="/planner-tools" className="min-h-20 rounded-xl border border-border p-4 hover:border-primary/40"><Import className="w-5 h-5 text-cyan-300 mb-2"/><b className="text-sm">ICS-календарь</b><p className="text-xs text-muted-foreground mt-1">Импорт и экспорт событий с защитой от дубликатов</p></Link></div><p className="text-xs text-muted-foreground mt-4 leading-relaxed">Прямые банковские API, Apple Health / Google Fit и двусторонняя синхронизация календаря требуют внешних ключей и серверных интеграций; здесь они не выдаются за подключённые.</p></section>
  </CabinetLayout>
}
