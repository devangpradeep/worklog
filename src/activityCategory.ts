import type { Category, CategoryRule } from './api'

function matchText(text: string) {
  return text.trim().normalize('NFC').toLowerCase()
}

export function suggestCategory(description: string, categories: Category[], rules: CategoryRule[]) {
  const text = matchText(description)
  for (const rule of rules) {
    if (!rule.enabled) continue
    const pattern = matchText(rule.pattern)
    if (!pattern) continue
    const matches = rule.matchType === 'startsWith' ? text.startsWith(pattern)
      : rule.matchType === 'endsWith' ? text.endsWith(pattern)
      : text.includes(pattern)
    if (matches) {
      const category = categories.find(item => item.id === rule.categoryId && item.isActive)
      if (category) return category
    }
  }
  return null
}
