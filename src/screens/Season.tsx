import { formatXp, todayKey } from '../lib/format'
import { levelFromXp, rankLabel } from '../lib/levels'
import { seasonRivals } from '../lib/progress'
import { useGame } from '../state/GameContext'

export function Season() {
  const { seasonXp, totalXp, state } = useGame()
  const level = levelFromXp(totalXp)
  const board = seasonRivals(seasonXp)
  const place = board.findIndex((rival) => rival.you) + 1
  const month = new Date(`${todayKey()}T12:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })

  return (
    <div className="screen">
      <header className="topbar">
        <div>
          <p className="eyebrow">{month}</p>
          <h2>Season climb</h2>
        </div>
      </header>

      <section className="hero-card compact">
        <p className="eyebrow">{rankLabel(level.level)}</p>
        <h1>{formatXp(seasonXp)} XP</h1>
        <p className="muted">
          Rank {place} of {board.length} this season. Rivals are pace markers, so you can see the climb.
        </p>
      </section>

      <section className="card">
        <div className="section-head">
          <h3>Leaderboard</h3>
          <span>Season XP</span>
        </div>
        <ol className="board">
          {board.map((rival, index) => (
            <li key={rival.name} className={rival.you ? 'you' : ''}>
              <span className="place">{index + 1}</span>
              <div>
                <strong>{rival.you ? state.profile?.name ?? 'You' : rival.name}</strong>
                <p>{rival.you ? 'Your season' : 'Season rival'}</p>
              </div>
              <span>{formatXp(rival.xp)}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
