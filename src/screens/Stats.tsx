import { formatDay, formatXp } from '../lib/format'
import { levelFromXp } from '../lib/levels'
import { STAT_META } from '../lib/progress'
import { useGame, useStats } from '../state/GameContext'

const SEGMENTS = 18

export function Stats({ onOpenBody }: { onOpenBody: () => void }) {
  const { state, totalXp } = useGame()
  const stats = useStats()
  const level = levelFromXp(totalXp)
  const filled = Math.round(level.progress * SEGMENTS)
  const history = [...state.sessions].reverse()

  return (
    <div className="screen rating-screen">
      <img className="rating-figure" src="/art/figure.jpg" alt="" />
      <header className="rating-head">
        <h2>Your Rating</h2>
        <p>Current rating</p>
      </header>

      <section className="rating-hero">
        <div className="level-tile">
          <strong>{level.level}</strong>
          <span>LEVEL</span>
        </div>
        <div className="rating-xp">
          <strong>{formatXp(totalXp)}</strong>
          <span>XP earned</span>
        </div>
      </section>

      <div className="seg-track" aria-hidden="true">
        {Array.from({ length: SEGMENTS }, (_, index) => (
          <span key={index} className={index < filled ? 'on' : ''} />
        ))}
      </div>
      <p className="rating-next">{formatXp(level.remaining)} XP to level {level.level + 1}</p>

      <button className="btn secondary body-link" onClick={onOpenBody}>Body measurements</button>

      <section className="rating-stats">
        {STAT_META.map((stat) => (
          <article key={stat.key} className="rating-stat">
            <div>
              <small>{stat.label}</small>
              <p>{stat.blurb}</p>
            </div>
            <strong>{formatXp(stats[stat.key])}</strong>
          </article>
        ))}
      </section>

      <section className="card history-card">
        <div className="section-head">
          <h3>History</h3>
          <span>{history.length} sessions</span>
        </div>
        {history.length === 0 ? (
          <p className="muted">No workouts yet. Finish a session and the XP lands here.</p>
        ) : (
          <ul className="history-list">
            {history.map((session) => {
              const sets = session.exercises.reduce((sum, block) => sum + block.sets.length, 0)
              return (
                <li key={session.id}>
                  <div>
                    <strong>{formatDay(session.endedAt)}</strong>
                    <p>
                      {session.exercises.length} {session.exercises.length === 1 ? 'move' : 'moves'} · {sets} {sets === 1 ? 'set' : 'sets'}
                    </p>
                  </div>
                  <span>+{formatXp(session.xp)} XP</span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
