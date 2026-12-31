import { AlertCircle, Check, NotebookText } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import type { Category } from './api'
import Dropdown, { type DropdownOption } from './Dropdown'

export function Brand({ small = false }: { small?: boolean }) {
  return <span className={small ? 'brand-icon brand-icon-small' : 'brand-icon'} aria-hidden="true"><NotebookText /></span>
}

export function ErrorNotice({ children }: { children: ReactNode }) {
  return <div className="notice notice-error" role="alert"><AlertCircle size={16} /><span>{children}</span></div>
}

export function SuccessNotice({ children }: { children: ReactNode }) {
  return <div className="notice notice-success" role="status"><Check size={16} /><span>{children}</span></div>
}

export function categoryOptions(categories: Category[], retained?: number | null) {
  return categories.filter(item => item.isActive || item.id === retained).map(item => ({
    value: item.id,
    label: item.isActive ? item.name : `${item.name} (inactive)`,
  }))
}

interface ActivityCategorySelectProps {
  categories: Category[]
  value: number | null | undefined
  automaticCategory?: Category | null
  fallbackCategoryId?: number | null
  retained?: number | null
  disabled?: boolean
  onChange: (value: number | null | undefined) => void
}

export function ActivityCategorySelect({
  categories, value, automaticCategory, fallbackCategoryId, retained, disabled, onChange,
}: ActivityCategorySelectProps) {
  const selected = value === undefined ? (automaticCategory ? 'auto' : fallbackCategoryId) : value
  const options: DropdownOption<number | '' | 'auto'>[] = [
    { value: '', label: 'No category' },
    ...categoryOptions(categories, retained),
  ]
  if (automaticCategory !== undefined) {
    options.unshift({ value: 'auto', label: automaticCategory ? `${automaticCategory.name} (auto)` : 'Automatic' })
  }
  return <Dropdown label="Category" value={selected ?? ''} disabled={disabled} options={options}
    onChange={category => onChange(category === 'auto' ? undefined : typeof category === 'number' ? category : null)} />
}

export function Modal({ title, onDismiss, children }: { title: string; onDismiss: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog className="modal" ref={ref} aria-label={title} onCancel={event => { event.preventDefault(); onDismiss() }}>
      <h2>{title}</h2>
      {children}
    </dialog>
  )
}
