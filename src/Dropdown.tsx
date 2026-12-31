import { Check, ChevronDown } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export interface DropdownOption<Value extends string | number> {
  value: Value
  label: string
  disabled?: boolean
}

interface Props<Value extends string | number> {
  label: string
  value: Value
  options: readonly DropdownOption<Value>[]
  onChange: (value: Value) => void
  disabled?: boolean
  icon?: ReactNode
}

function positionPopup(trigger: HTMLButtonElement, popup: HTMLDivElement) {
  const bounds = trigger.getBoundingClientRect()
  const { clientWidth, clientHeight } = document.documentElement
  const gutter = 8
  const gap = 4
  const above = bounds.top - gap - gutter
  const below = clientHeight - bounds.bottom - gap - gutter
  const availableWidth = clientWidth - gutter * 2
  popup.style.minWidth = `${Math.min(Math.max(bounds.width, 120), availableWidth)}px`
  popup.style.maxWidth = `${Math.min(320, availableWidth)}px`
  popup.style.maxHeight = `${Math.max(0, Math.min(272, Math.max(above, below)))}px`
  popup.style.left = `${Math.max(gutter, Math.min(bounds.left, clientWidth - popup.offsetWidth - gutter))}px`
  const height = popup.offsetHeight
  popup.style.top = `${below < height && above > below ? bounds.top - gap - height : bounds.bottom + gap}px`
}

export default function Dropdown<Value extends string | number>({
  label, value, options, onChange, disabled, icon,
}: Props<Value>) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const typeahead = useRef({ text: '', time: 0 })
  const [host, setHost] = useState<HTMLElement | null>(null)
  const [active, setActive] = useState(-1)
  const expanded = host !== null && !disabled
  const selected = options.findIndex(option => option.value === value)
  const enabled = options.flatMap((option, index) => option.disabled ? [] : [index])
  const initial = enabled.includes(selected) ? selected : enabled[0] ?? -1
  const activeIndex = enabled.includes(active) ? active : initial
  const optionId = (index: number) => `${id}-option-${index}`

  function close() {
    setHost(null)
    typeahead.current.text = ''
  }

  function open(index = initial) {
    const button = trigger.current
    if (!button || button.matches(':disabled') || options.length === 0) return
    button.focus({ preventScroll: true })
    setActive(index)
    setHost(button.closest('dialog') ?? document.body)
  }

  function choose(index: number) {
    close()
    const option = options[index]
    if (option && !option.disabled && option.value !== value && !trigger.current?.matches(':disabled')) onChange(option.value)
  }

  useLayoutEffect(() => {
    if (disabled) close()
    const button = trigger.current
    const menu = popup.current
    if (!expanded || !button || !menu) return
    const position = () => positionPopup(button, menu)
    position()
    const observer = new ResizeObserver(position)
    observer.observe(button)
    observer.observe(menu)
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !button.contains(event.target) && !menu.contains(event.target)) close()
    }
    const scroll = (event: Event) => {
      if (event.target !== menu) close()
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('scroll', scroll, true)
    window.addEventListener('resize', position)
    return () => {
      observer.disconnect()
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('scroll', scroll, true)
      window.removeEventListener('resize', position)
    }
  }, [disabled, expanded])

  useLayoutEffect(() => {
    const menu = popup.current
    const option = menu?.children[activeIndex] as HTMLElement | undefined
    if (!menu || !option) return
    const top = option.offsetTop
    const bottom = top + option.offsetHeight
    if (top < menu.scrollTop) menu.scrollTop = top
    else if (bottom > menu.scrollTop + menu.clientHeight) menu.scrollTop = bottom - menu.clientHeight
  }, [expanded, activeIndex])

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const { key } = event
    if (key === 'Tab') {
      if (expanded) choose(activeIndex)
      return
    }
    if (key === 'Escape' && !expanded) return
    const consume = () => {
      event.preventDefault()
      event.stopPropagation()
    }
    if (key === 'Escape') {
      consume()
      close()
    } else if (key === 'Enter' || key === ' ') {
      consume()
      if (event.repeat) return
      if (expanded) choose(activeIndex)
      else open()
    } else if (key === 'Home' || key === 'End' || key === 'ArrowUp' || key === 'ArrowDown') {
      consume()
      typeahead.current.text = ''
      const position = enabled.indexOf(activeIndex)
      const next = key === 'Home' ? enabled[0] : key === 'End' ? enabled.at(-1)
        : enabled[Math.max(0, Math.min(enabled.length - 1, position + (key === 'ArrowUp' ? -1 : 1)))]
      if (!expanded) open(key === 'Home' || key === 'End' ? next : initial)
      else if (event.altKey && key === 'ArrowUp') choose(activeIndex)
      else if (!event.altKey) setActive(next ?? -1)
    } else if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      consume()
      const previous = typeahead.current
      const now = Date.now()
      const letter = key.toLowerCase()
      const text = now - previous.time < 700 ? previous.text + letter : letter
      typeahead.current = { text, time: now }
      const repeated = [...text].every(char => char === letter)
      const position = enabled.indexOf(expanded ? activeIndex : selected)
      const start = text.length === 1 || repeated ? position + 1 : Math.max(position, 0)
      const order = [...enabled.slice(start), ...enabled.slice(0, start)]
      const match = order.find(index => options[index].label.toLowerCase().startsWith(repeated ? letter : text))
      if (!expanded) open(match ?? initial)
      else if (match !== undefined) setActive(match)
    }
  }

  return <>
    <button ref={trigger} type="button" className="dropdown" role="combobox" aria-label={label}
      aria-describedby={`${id}-value`} aria-expanded={expanded} aria-controls={expanded ? `${id}-list` : undefined}
      aria-activedescendant={expanded && activeIndex >= 0 ? optionId(activeIndex) : undefined}
      disabled={disabled || options.length === 0} onKeyDown={onKeyDown} onBlur={close}
      onClick={() => expanded ? close() : open()}>
      {icon}
      <span id={`${id}-value`} className="dropdown-value">{options[selected]?.label ?? ''}</span>
      <ChevronDown size={15} aria-hidden="true" />
    </button>
    {expanded && createPortal(
      <div ref={popup} id={`${id}-list`} role="listbox" aria-label={label} className="dropdown-popup">
        {options.map((option, index) => (
          <div key={option.value} id={optionId(index)} role="option" aria-selected={index === selected}
            aria-disabled={option.disabled || undefined} data-active={index === activeIndex}
            className="dropdown-option" onMouseDown={event => event.preventDefault()}
            onClick={() => { if (!option.disabled) choose(index) }}>
            <span>{option.label}</span>
            {index === selected && <Check size={15} aria-hidden="true" />}
          </div>
        ))}
      </div>, host,
    )}
  </>
}
