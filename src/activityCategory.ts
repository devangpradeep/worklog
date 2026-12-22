import type { Category } from './api'

const aliases = new Map([
  ['bug fixing', ['bug fix', 'bug fixes', 'bugfix', 'bugfixes', 'fix bug']],
  ['deployment', ['deploy', 'deploys', 'deployed', 'deploying', 'deployments', 'release', 'releases', 'released', 'releasing']],
  ['development', ['coding', 'implement', 'implementation']],
  ['meetings', ['meeting']],
  ['testing', ['test', 'tests', 'tested', 'qa']],
])

function words(text: string) {
  return (text.normalize('NFC').toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu) ?? []).join(' ')
}

export function suggestCategory(description: string, categories: Category[]) {
  const text = ` ${words(description)} `
  const matches = categories.filter(category => category.isActive).flatMap(category => {
    const name = words(category.name)
    if (!name) return []
    return [name, ...(aliases.get(name) ?? [])].flatMap((keyword, index) => {
      const position = text.indexOf(` ${keyword} `)
      return position < 0 ? [] : [{ category, position, length: keyword.length, alias: index > 0 }]
    })
  })

  // Prefer a category named in the task, then the earliest match and the more specific phrase.
  matches.sort((a, b) => Number(a.alias) - Number(b.alias) || a.position - b.position || b.length - a.length)
  return matches[0]?.category ?? null
}
