import { formatXp } from '../lib/format'
import { levelFromXp, nextRank, rankLabel } from '../lib/levels'
import { dailyXp } from '../lib/progress'
import { useGame } from '../state/GameContext'

interface HomeProps {
  onTrain: () => void
  onOpenXp: () => void
  onOpenProfile: () => void
  onOpenBody: () => void
}

export function Home({ onTrain, onOpenXp, onOpenProfile, onOpenBody }: HomeProps) {
  const { state, totalXp, seasonXp, streak, quests } = useGame()
  const profile = state.profile
  if (!profile) return null

  const level = levelFromXp(totalXp)
  const upcoming = nextRank(level.level)
  const bars = dailyXp(state.sessions, 10)
  const maxBar = Math.max(40, ...bars.map((bar) => bar.xp))
  const doneQuests = quests.filter((quest) => quest.done).length

  return (
    <div className="screen home-screen">
      <header className="topbar">
        <div>
          <p className="eyebrow">Season live</p>
          <h2>{profile.name}</h2>
        </div>
        <div className="home-tools">
          <button className="ghost-chip" onClick={onOpenBody}>Body</button>
          <button className="ghost-chip" aria-label="Edit profile" onClick={onOpenProfile}>
            {rankLabel(level.level)}
          </button>
        </div>
      </header>

      <section className="home-art">
        <img src="/art/duo.jpg" alt="" />
        <div>
          <p className="eyebrow">Climb</p>
          <h3>Train like a game</h3>
        </div>
      </section>

      <section className="hero-card">
        <div className="hero-top">
          <div>
            <p className="eyebrow">Level {level.level}</p>
            <h1>{formatXp(totalXp)} XP</h1>
          </div>
          <button className="info-btn" onClick={onOpenXp} aria-label="How XP works">
            ?
          </button>
        </div>
        <div className="xp-track" aria-hidden="true">
          <span style={{ width: `${Math.round(level.progress * 100)}%` }} />
        </div>
        <div className="hero-meta">
          <span>{formatXp(level.remaining)} XP to level {level.level + 1}</span>
          <span>{Math.round(level.progress * 100)}%</span>
        </div>
        <div className="hero-pills">
          <div>
            <small>Streak</small>
            <strong>{streak}d</strong>
          </div>
          <div>
            <small>Season</small>
            <strong>{formatXp(seasonXp)}</strong>
          </div>
          <div>
            <small>Quests</small>
            <strong>
              {doneQuests}/{quests.length}
            </strong>
          </div>
        </div>
        <button className="btn primary home-start" onClick={onTrain}>
          {state.activeSession ? 'Resume workout' : 'Start workout'}
        </button>
      </section>

      <section className="card">
        <div className="section-head">
          <h3>Daily quests</h3>
          <span>{doneQuests === quests.length ? 'Cleared' : 'Open'}</span>
        </div>
        <ul className="quest-list">
          {quests.map((quest) => (
            <li key={quest.id} className={quest.done ? 'done' : ''}>
              <div>
                <strong>{quest.title}</strong>
                <p>{quest.detail}</p>
              </div>
              <div className="quest-side">
                <span>
                  {Math.min(quest.current, quest.target)}/{quest.target}
                </span>
                <small>+{quest.bonusXp} XP</small>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <div className="section-head">
          <h3>Last 10 days</h3>
          <span>XP</span>
        </div>
        <div className="bars" aria-hidden="true">
          {bars.map((bar) => (
            <div key={bar.day} className="bar-col">
              <span style={{ height: `${Math.max(8, (bar.xp / maxBar) * 100)}%` }} className={bar.xp ? 'hot' : ''} />
            </div>
          ))}
        </div>
      </section>

      {upcoming && (
        <p className="rank-note">
          Next rank: {upcoming.tier ? `${upcoming.name} ${upcoming.tier}` : upcoming.name} at level {upcoming.minLevel}
        </p>
      )}
    </div>
  )
}
