import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import type { Category, CategoryRule } from './api'
import Dropdown from './Dropdown'
import { categoryOptions } from './ui'

interface Props {
  categories: Category[]
  rules: CategoryRule[]
  disabled: boolean
  onChange: (rules: CategoryRule[]) => void
}

export default function CategoryRules({ categories, rules, disabled, onChange }: Props) {
  const firstActive = categories.find(category => category.isActive)

  function update(index: number, patch: Partial<CategoryRule>) {
    onChange(rules.map((rule, position) => position === index ? { ...rule, ...patch } : rule))
  }

  function move(index: number, offset: number) {
    const next = [...rules]
    next.splice(index + offset, 0, ...next.splice(index, 1))
    onChange(next)
  }

  return <section className="category-rules" aria-labelledby="category-rules-heading">
    <h3 id="category-rules-heading">Automatic category rules</h3>
    <p className="help">The first enabled rule that matches wins. Matching ignores case, and inactive categories are skipped.</p>
    <p className="help">For example, put <strong>Ends with “meeting”</strong> above <strong>Contains “testing”</strong> so “Project testing meeting” uses the category assigned to the first rule.</p>
    {rules.map((rule, index) => <fieldset disabled={disabled} key={index}>
      <legend>Rule {index + 1}</legend>
      <div className="category-rule-fields">
        <label className="field">Match type
          <Dropdown label="Match type" value={rule.matchType} disabled={disabled}
            options={[
              { value: 'startsWith', label: 'Starts with' },
              { value: 'endsWith', label: 'Ends with' },
              { value: 'contains', label: 'Contains' },
            ]}
            onChange={matchType => update(index, { matchType })} />
        </label>
        <label className="field">Pattern
          <input required maxLength={4000} value={rule.pattern} onChange={event => update(index, { pattern: event.target.value })} />
        </label>
        <label className="field">Category
          <Dropdown label="Category" value={rule.categoryId} disabled={disabled}
            options={[
              ...(!categories.some(category => category.id === rule.categoryId)
                ? [{ value: rule.categoryId, label: 'Missing category' }] : []),
              ...categoryOptions(categories, rule.categoryId),
            ]}
            onChange={categoryId => update(index, { categoryId })} />
        </label>
      </div>
      <div className="category-rule-actions">
        <label className="inline-field"><input type="checkbox" checked={rule.enabled}
          onChange={event => update(index, { enabled: event.target.checked })} /> Enabled</label>
        <div className="category-actions">
          <button type="button" className="icon-button" aria-label={`Move rule ${index + 1} up`}
            title="Move up" disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={15} /></button>
          <button type="button" className="icon-button" aria-label={`Move rule ${index + 1} down`}
            title="Move down" disabled={index === rules.length - 1} onClick={() => move(index, 1)}><ArrowDown size={15} /></button>
          <button type="button" className="icon-button" aria-label={`Delete rule ${index + 1}`}
            title="Delete rule" onClick={() => onChange(rules.filter((_, position) => position !== index))}><Trash2 size={15} /></button>
        </div>
      </div>
    </fieldset>)}
    <button type="button" className="button secondary settings-add-category" disabled={disabled || !firstActive}
      onClick={() => firstActive && onChange([...rules, { categoryId: firstActive.id, matchType: 'contains', pattern: '', enabled: true }])}>
      <Plus size={16} /> Add rule
    </button>
  </section>
}
