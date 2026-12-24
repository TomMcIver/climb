import { formatXp, todayKey } from '../lib/format'
import { levelFromXp, rankLabel } from '../lib/levels'
import { dailyXp, seasonRivals } from '../lib/progress'
import { useGame } from '../state/GameContext'

export function Season() {
  const { seasonXp, totalXp, state } = useGame()
  const level = levelFromXp(totalXp)
  const board = seasonRivals(seasonXp)
  const place = board.findIndex((rival) => rival.you) + 1
  const month = new Date(`${todayKey()}T12:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const bars = dailyXp(state.sessions, 14)
  const maxBar = Math.max(40, ...bars.map((bar) => bar.xp))
  const rank = rankLabel(level.level)

  return (
    <div className="screen season-screen">
      <header className="topbar">
        <div>
          <p className="eyebrow">{month}</p>
          <h2>Season</h2>
        </div>
        <span className="ghost-chip">Rank {place}</span>
      </header>

      <section className="season-card">
        <p className="eyebrow">{month}</p>
        <div className="season-rank">
          <div className="rank-badge" aria-hidden="true">
            {rank.slice(0, 1)}
          </div>
          <div>
            <h3>{rank}</h3>
            <p>{formatXp(seasonXp)} season XP</p>
          </div>
        </div>
        <div className="season-progress">
          <span>{formatXp(level.remaining)} XP to level {level.level + 1}</span>
          <span>{Math.round(level.progress * 100)}%</span>
        </div>
        <div className="xp-track" aria-hidden="true">
          <span style={{ width: `${Math.round(level.progress * 100)}%` }} />
        </div>
      </section>

      <section className="card">
        <div className="section-head">
          <h3>Daily XP this season</h3>
          <span>You</span>
        </div>
        <div className="bars season-bars" aria-hidden="true">
          {bars.map((bar) => (
            <div key={bar.day} className="bar-col">
              <span style={{ height: `${Math.max(8, (bar.xp / maxBar) * 100)}%` }} className={bar.xp ? 'hot' : ''} />
            </div>
          ))}
        </div>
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
              <div className="board-person">
                <span className="avatar" aria-hidden="true">
                  {(rival.you ? state.profile?.name ?? 'You' : rival.name).slice(0, 1)}
                </span>
                <div>
                  <strong>{rival.you ? state.profile?.name ?? 'You' : rival.name}</strong>
                  <p>{rival.you ? 'Your season' : 'Season rival'}</p>
                </div>
              </div>
              <span>{formatXp(rival.xp)}</span>
            </li>
          ))}
        </ol>
        <p className="muted season-note">Rivals are pace markers, so you can see the climb.</p>
      </section>
    </div>
  )
}
