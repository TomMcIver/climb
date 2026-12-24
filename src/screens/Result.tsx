import { formatXp } from '../lib/format'
import { levelFromXp, rankLabel } from '../lib/levels'
import { useGame } from '../state/GameContext'

interface ResultProps {
  onClose: () => void
}

export function Result({ onClose }: ResultProps) {
  const { lastResult, quests } = useGame()
  if (!lastResult) return null

  const before = levelFromXp(lastResult.leveledFrom)
  const after = levelFromXp(lastResult.leveledTo)
  const leveled = after.level > before.level
  const claimed = quests.filter((quest) => lastResult.questIds.includes(quest.id))

  return (
    <div className="overlay">
      <div className="result-sheet">
        <div className="result-body">
          <p className="eyebrow">{leveled ? 'Level up' : 'Workout complete'}</p>
          <h1>+{formatXp(lastResult.session.xp)} XP</h1>
          <p className="lede">
            {leveled
              ? `You reached level ${after.level} · ${rankLabel(after.level)}`
              : `${formatXp(after.remaining)} XP to level ${after.level + 1}`}
          </p>
          <ul className="breakdown">
            <li>
              <span>Movement</span>
              <strong>{formatXp(lastResult.session.breakdown.movement)}</strong>
            </li>
            <li>
              <span>Effort</span>
              <strong>{formatXp(lastResult.session.breakdown.effort)}</strong>
            </li>
            <li>
              <span>Finish bonus</span>
              <strong>{formatXp(lastResult.session.breakdown.finish)}</strong>
            </li>
            <li>
              <span>Streak bonus</span>
              <strong>{formatXp(lastResult.session.breakdown.streak)}</strong>
            </li>
            <li>
              <span>Quest bonus</span>
              <strong>{formatXp(lastResult.session.breakdown.quests)}</strong>
            </li>
          </ul>
          {claimed.length > 0 && (
            <div className="claimed">
              {claimed.map((quest) => (
                <p key={quest.id}>
                  Quest cleared: {quest.title} · +{quest.bonusXp} XP
                </p>
              ))}
            </div>
          )}
        </div>
        <button className="btn primary" onClick={onClose}>
          Back to climb
        </button>
      </div>
    </div>
  )
}
