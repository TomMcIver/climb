import { useState } from 'react'
import { FuelIcon, HomeIcon, SeasonIcon, StatsIcon, TrainIcon } from './components/Icons'
import { Fuel } from './screens/Fuel'
import { Body } from './screens/Body'
import { Home } from './screens/Home'
import { Onboarding } from './screens/Onboarding'
import { Result } from './screens/Result'
import { Season } from './screens/Season'
import { ProfileSheet, XpSheet } from './screens/Sheets'
import { Stats } from './screens/Stats'
import { Train } from './screens/Train'
import { useGame } from './state/GameContext'
import { GameProvider } from './state/GameProvider'

type Tab = 'home' | 'train' | 'fuel' | 'stats' | 'season' | 'body'

function Shell() {
  const { state, lastResult, clearResult, startSession, discardSession, finishSession, liveXp } = useGame()
  const [tab, setTab] = useState<Tab>('home')
  const [xpOpen, setXpOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)

  if (!state.profile) {
    return (
      <div className="stage">
        <div className="phone">
          <img className="city-skyline" src="/art/city.jpg" alt="" />
          <Onboarding />
        </div>
      </div>
    )
  }

  return (
    <div className="stage">
      <div className="phone">
        <img className="city-skyline" src="/art/city.jpg" alt="" />
        {tab === 'home' && (
          <Home
            onTrain={() => {
              startSession()
              setTab('train')
            }}
            onOpenXp={() => setXpOpen(true)}
            onOpenProfile={() => setProfileOpen(true)}
            onOpenBody={() => setTab('body')}
          />
        )}
        {tab === 'train' && <Train />}
        {tab === 'fuel' && <Fuel />}
        {tab === 'stats' && <Stats onOpenBody={() => setTab('body')} />}
        {tab === 'body' && <Body onBack={() => setTab('stats')} />}
        {tab === 'season' && <Season />}

        {tab === 'train' && state.activeSession && (
          <div className="session-bar">
            <button className="btn ghost" onClick={discardSession}>
              Discard
            </button>
            <button
              className="btn primary"
              disabled={liveXp <= 0}
              onClick={() => {
                const result = finishSession()
                if (result) setTab('home')
              }}
            >
              Finish workout
            </button>
          </div>
        )}

        <nav className="tabbar" aria-label="Main">
          <button className={tab === 'home' ? 'on' : ''} onClick={() => setTab('home')}>
            <HomeIcon />
            Home
          </button>
          <button className={tab === 'train' ? 'on' : ''} onClick={() => setTab('train')}>
            <TrainIcon />
            Train
          </button>
          <button className={tab === 'fuel' ? 'on' : ''} onClick={() => setTab('fuel')}>
            <FuelIcon />
            Fuel
          </button>
          <button className={tab === 'stats' || tab === 'body' ? 'on' : ''} onClick={() => setTab('stats')}>
            <StatsIcon />
            Stats
          </button>
          <button className={tab === 'season' ? 'on' : ''} onClick={() => setTab('season')}>
            <SeasonIcon />
            Season
          </button>
        </nav>

        {xpOpen && <XpSheet onClose={() => setXpOpen(false)} />}
        {profileOpen && <ProfileSheet onClose={() => setProfileOpen(false)} />}
        {lastResult && (
          <Result
            onClose={() => {
              clearResult()
              setTab('home')
            }}
          />
        )}
      </div>
    </div>
  )
}

export default function App() {
  return (
    <GameProvider>
      <Shell />
    </GameProvider>
  )
}
