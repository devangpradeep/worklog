import { useEffect, useState } from 'react'
import { api, errorText, type ReminderCard } from './api'
import { useData, useNativeEvent } from './hooks'
import { ErrorNotice } from './ui'

export default function Reminders() {
  useData()
  const [cards, setCards] = useState<ReminderCard[]>([])
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState('')
  const refresh = () => setRevision(value => value + 1)
  useNativeEvent('reminders-changed', refresh, refresh)

  useEffect(() => {
    let active = true
    void api.reminderCards().then(cards => {
      if (active) setCards(cards)
    }).catch(error => {
      if (active) setError(errorText(error))
    })
    return () => { active = false }
  }, [revision])

  async function answer(id: number, action: string | null) {
    setError('')
    try {
      await api.answerReminder(id, action)
      setCards(cards => cards.filter(card => card.id !== id))
    } catch (error) {
      setError(errorText(error))
      refresh()
    }
  }

  return <main className="reminders-window">
    {error && <ErrorNotice>{error}</ErrorNotice>}
    {cards.map(card => <section className="reminder-card" key={card.id}>
      <h1>{card.title}</h1>
      <p>{card.body}</p>
      <div className="reminder-actions">
        {card.buttons.map(button => <button key={button.id} className="button secondary"
          onClick={() => void answer(card.id, button.id)}>{button.label}</button>)}
        <button className="button secondary" onClick={() => void answer(card.id, null)}>Dismiss</button>
      </div>
    </section>)}
  </main>
}
