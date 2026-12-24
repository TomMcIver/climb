import { formatDay, formatXp } from '../lib/format'
import { STAT_META } from '../lib/progress'
import { useGame, useStats } from '../state/GameContext'

export function Stats() {
  const { state, totalXp } = useGame()
  const stats = useStats()
  const maxStat = Math.max(40, ...Object.values(stats))
  const history = [...state.sessions].reverse()

  return (
    <div className="screen">
      <header className="topbar">
        <div>
          <p className="eyebrow">Hunter sheet</p>
          <h2>Your stats</h2>
        </div>
      </header>

      <section className="card rating-card">
        <p className="eyebrow">Total rating</p>
        <strong>{formatXp(totalXp)}</strong>
        <span>XP earned</span>
      </section>

      <section className="stat-list">
        {STAT_META.map((stat) => (
          <article key={stat.key} className="stat-row">
            <div>
              <small>{stat.label}</small>
              <p>{stat.blurb}</p>
            </div>
            <strong>{formatXp(stats[stat.key])}</strong>
            <div className="stat-meter" aria-hidden="true">
              <span style={{ width: `${Math.round((stats[stat.key] / maxStat) * 100)}%` }} />
            </div>
          </article>
        ))}
      </section>

      <section className="card">
        <div className="section-head">
          <h3>History</h3>
          <span>{history.length} sessions</span>
        </div>
        {history.length === 0 ? (
          <p className="muted">No workouts yet. Finish a session and the XP lands here.</p>
        ) : (
          <ul className="history-list">
            {history.map((session) => (
              <li key={session.id}>
                <div>
                  <strong>{formatDay(session.endedAt)}</strong>
                  <p>
                    {session.exercises.length} moves · {session.exercises.reduce((sum, block) => sum + block.sets.length, 0)} sets
                  </p>
                </div>
                <span>+{formatXp(session.xp)} XP</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
