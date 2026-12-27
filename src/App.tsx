import { Component, lazy, memo, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Badge } from './badge'
import { FEED_EVERY_MS, GAME, RESCUE } from './config'
import { LEVELS, levelFor } from './levels'
import { useEmote } from './emotes'
import { report } from './fingerprint'
import { Icon } from './icons'
import { NEEDS, needOf } from './needs'
import { countryName, Flag } from './flags'
import { useParams } from 'react-router'
import { clock, span } from './format'
import { useGame } from './game'
import { feedBus } from './mood'
import { nom } from './sound'
import type { State } from './types'

const Scene = memo(lazy(() => import('./Scene')))
// Vite replaces DEV with false in production, so the panel and its import are removed from the build.
const DevPanel = import.meta.env.DEV ? lazy(() => import('./DevPanel')) : null

const still = <img className="still" src="/bob.svg" alt="Bob" />
const num = (n: number) => n.toLocaleString('en')

class Fallback extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  render() {
    return this.state.failed ? still : this.props.children
  }
}

type Game = ReturnType<typeof useGame>

function Saved({ me, now }: { me: NonNullable<Game['me']>; now: number }) {
  const text = `I ${needOf(me.need)?.verb ?? 'saved him'} with ${span(me.saveMs)} left. Bob needs more than me, come help!`
  const link = `${location.origin}/s/${me.id}`
  const tweet = `https://x.com/intent/tweet?${new URLSearchParams({ text, url: link })}`
  // made up front, so the buttons can act inside the click (Safari requires that for share and clipboard)
  const [image, setImage] = useState<File>()
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    import('./card').then((card) => card.makeCard(me))
      .then((png) => setImage(new File([png], 'i-saved-bob.png', { type: 'image/png' })))
      .catch((e) => console.error('share card failed', e))
  }, [me])
  const url = useMemo(() => image && URL.createObjectURL(image), [image])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  // the phone's own share sheet, with the picture when it can take one
  const share = () => {
    const files = image && navigator.canShare?.({ files: [image] }) ? [image] : undefined
    report('share')
    void navigator.share({ files, text, url: link }).catch(() => {})
  }
  return (
    <div className="saved" role="status">
      <p className="big">You {needOf(me.need)?.verb} with {span(me.saveMs)} left</p>
      <p><b>You can't help again yet. Ask a friend!</b></p>
      <AskFriend />
      <p>Feed #{num(me.number)} · <Flag code={me.code} /> {countryName(me.code)}</p>
      <a className="share" href={tweet} onClick={() => report('share_x')} target="_blank" rel="noopener noreferrer">Ask friends on X</a>
      <div className="row">
        {url && <a href={url} download="i-saved-bob.png" onClick={() => report('download_image')}>Download image</a>}
        {'share' in navigator && <button onClick={share}>Share</button>}
        <button onClick={() => { report('copy_link'); void navigator.clipboard.writeText(link).then(() => setCopied(true)) }}>{copied ? 'Copied!' : 'Copy link'}</button>
      </div>
      <p className="note">Your next turn in <span className="num">{clock(Math.max(0, me.at + FEED_EVERY_MS - now))}</span></p>
    </div>
  )
}

const when = (ms: number) => new Date(ms).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })

function Funeral({ game }: { game: Game }) {
  const { state } = game
  const memory = `${location.origin}/memory`
  const text = `Bob is gone. He ate ${num(state?.totalFeeds ?? 0)} snacks.`
  const share = () => {
    report('share_memory')
    if ('share' in navigator) void navigator.share({ text, url: memory }).catch(() => {})
    else open(`https://x.com/intent/tweet?${new URLSearchParams({ text, url: memory })}`, '_blank', 'noopener')
  }
  return (
    <div className="funeral">
      <p>
        {num(state?.totalFeeds ?? 0)} {state?.totalFeeds === 1 ? 'feed' : 'feeds'}.{' '}
        {state?.lastCountry ? <>Last snack from <Flag code={state.lastCountry} /> {countryName(state.lastCountry)}.</> : 'Nobody fed him.'}
      </p>
      <button className="feed" onClick={() => void game.leaveFlower()} disabled={game.flowered}>
        {game.flowered ? 'FLOWER LEFT' : 'LEAVE A FLOWER'}
      </button>
      <button className="memory" onClick={share}>Share his memory</button>
      <p className="note">{num(state?.flowers ?? 0)} {state?.flowers === 1 ? 'flower' : 'flowers'} on his grave.</p>
    </div>
  )
}

/** Shown on a shared link: what the friend who sent it did. */
function Friend() {
  const { id } = useParams()
  const [save, setSave] = useState<{ saveMs: number; code: string }>()
  useEffect(() => {
    if (id) void fetch(`/api/save/${id}`).then((r) => (r.ok ? r.json() : undefined)).then(setSave).catch(() => {})
  }, [id])
  if (!save) return null
  return <p className="friend"><Flag code={save.code} /> A friend saved him with {span(save.saveMs)} left. Your turn.</p>
}

function Leaderboard({ countries, dead }: { countries: State['countries']; dead: boolean }) {
  return (
    <aside className="board">
      <h2>{dead ? "Bob's best friends" : 'Who looks after Bob'}</h2>
      {countries.length === 0 && <p>No feeds yet. Be the first.</p>}
      <ol className="rows">
        {countries.slice(0, dead ? 5 : 10).map((c, i) => (
          <li key={c.code}><span className="rank">{i + 1}</span><Flag code={c.code} /> {countryName(c.code)}<b>{num(c.feeds)}</b></li>
        ))}
      </ol>
    </aside>
  )
}

const FEELING = { happy: 'Happy', hungry: 'Peckish', worried: 'Worried', dying: 'In trouble', dead: 'Gone' }

/** How Bob is doing right now: tummy and next level. */
/** What is left of each need, as a share of the current maximum. */
const leftOf = (game: Game) =>
  NEEDS.map((n) => ({
    ...n,
    pct: game.state ? Math.round(Math.min(100, Math.max(0, ((game.state.needs[n.id] - game.now) / game.maxMs) * 100))) : 100,
  }))

function Needs({ game, waiting }: { game: Game; waiting: boolean }) {
  return (
    <div className="needs">
      {leftOf(game).map((n) => (
        <button key={n.id} className={n.pct < 30 ? 'low' : ''} disabled={!game.state || game.feeding || waiting} onClick={() => void game.feed(n.id)}>
          <Icon name={n.id} size={38} />
          {n.label}
          <progress max={100} value={n.pct} aria-label={`${n.label} left`} />
        </button>
      ))}
    </div>
  )
}

/** Asks someone else to take the next turn. */
function AskFriend() {
  const [copied, setCopied] = useState(false)
  const ask = () => {
    report('ask_friend')
    const data = { text: 'Bob needs food, water, a bath and playtime. I can only do one. Help me?', url: location.origin }
    if (typeof navigator.share === 'function') void navigator.share(data).catch(() => {})
    else void navigator.clipboard.writeText(`${data.text} ${data.url}`).then(() => setCopied(true))
  }
  return <button className="memory ask" onClick={ask}>{copied ? 'Copied! Send it to a friend' : <><Icon name="letter" size={22} /> Ask a friend to help</>}</button>
}

/** How Bob is doing right now: every need, and the next level. */
function About({ game, feeds, level }: { game: Game; feeds: number; level: number }) {
  const next = LEVELS[level + 1]
  return (
    <aside className="about">
      <h2>How's Bob?</h2>
      <p className="feeling">{FEELING[game.mood]}</p>
      {leftOf(game).map((n) => (
        <label key={n.id}><Icon name={n.id} size={20} /> {n.label} <b>{n.pct}%</b><progress className="tummy" max={100} value={n.pct} /></label>
      ))}
      <label>
        {LEVELS[level].name} <b>{next ? `${num(feeds)} / ${num(next.at)}` : 'max!'}</b>
        <progress max={next ? next.at - LEVELS[level].at : 1} value={next ? feeds - LEVELS[level].at : 1} />
      </label>
      <p className="tip"><Icon name="star" size={16} /> Psst: tap Bob to say hi</p>
    </aside>
  )
}

function Stats({ game }: { game: Game }) {
  const { state } = game
  const days = state ? Math.floor(((state.diedAt ?? game.now) - state.bornAt) / 86_400_000) : 0
  return (
    <section className="stats">
      <dl className="totals">
        <div><dt>Total feeds</dt><dd>{num(state?.totalFeeds ?? 0)}</dd></div>
        <div><dt>Days alive</dt><dd>{days}</dd></div>
      </dl>
      <h2>Closest calls</h2>
      {!state?.closest.length && <p>No close calls yet.</p>}
      <ol className="rows">
        {state?.closest.map((c, i) => (
          <li key={i}><Flag code={c.code} /> {countryName(c.code)}<b>{span(c.saveMs)}</b></li>
        ))}
      </ol>
      <h2>How it works</h2>
      <ul>
        <li>There is only one Bob. The whole planet shares him.</li>
        <li>He needs {NEEDS.map((n) => n.label.toLowerCase()).join(', ')}, and each runs out on its own. You can do one thing every {FEED_EVERY_MS / 60_000} minutes, so bring friends.</li>
        <li>
          The more Bob eats, the faster he gets hungry. The timer starts at {GAME.baseSeconds / 60} minutes and halves every{' '}
          {num(GAME.halfLifeFeeds)} feeds, down to {GAME.minSeconds} seconds. Right now it is <b>{clock(game.maxMs)}</b>.
        </li>
        <li>Bob levels up as people feed him: {LEVELS.slice(1).map((l) => `${l.name} at ${num(l.at)} feeds`).join(', ')}.</li>
        {!RESCUE.on && <li>If the timer hits zero, Bob is gone. No second chance.</li>}
      </ul>
      <footer>
        <p>Bob has no official coin.</p>
        <Badge />
      </footer>
    </section>
  )
}

export default function App() {
  const game = useGame()
  const { state, left, me, now, mood } = game
  const dead = mood === 'dead'
  // ?feeds=300 previews a level, in development only
  const preview = import.meta.env.DEV ? new URLSearchParams(location.search).get('feeds') : null
  const feeds = preview ? Number(preview) : (state?.totalFeeds ?? 0)
  const level = levelFor(feeds)
  const next = LEVELS[level + 1]
  const [sound, setSound] = useState(false)
  const { emote, say } = useEmote(mood)
  const lowest = leftOf(game).reduce((a, b) => (b.pct < a.pct ? b : a))

  useEffect(() => {
    if (!sound) return
    const play = () => nom(1.35) // when the snack reaches his mouth
    feedBus.addEventListener('feed', play)
    return () => feedBus.removeEventListener('feed', play)
  }, [sound])

  return (
    <main className={mood}>
      <div className="layout">
        <About game={game} feeds={feeds} level={level} />
        <div className="first">
          <header>
            <span className="mark"><img src="/bob.svg" alt="" width={24} height={24} />Don't Let Bob Die</span>
            <span className="viewers"><i />{state ? num(state.viewers) : '–'}<span className="sr"> people </span> watching</span>
            <button className="sound" aria-pressed={sound} onClick={() => { if (!sound) nom(); report(sound ? 'sound_off' : 'sound_on'); setSound(!sound) }}>
              Sound {sound ? 'on' : 'off'}
            </button>
          </header>
          <h1>{dead ? 'Bob is gone.' : "Don't let Bob die."}</h1>
          {dead && state ? (
          <p className="life">Born {when(state.bornAt)}<br />Died {when(state.diedAt ?? now)}</p>
        ) : (
          <p className="timer num" role="timer" aria-label="Time left until Bob runs out of something">{left === null ? '–:––' : clock(left)}</p>
        )}
        {!dead && <Friend />}
          {!dead && state && (
            <p className="level num">Level {level + 1} · <b>{LEVELS[level].name}</b>{next ? ` · ${next.name}: ${num(feeds)} / ${num(next.at)} feeds` : ''}</p>
          )}
          <div className="stage" onClick={(e) => { if (e.target instanceof HTMLCanvasElement) report('tap_bob') }}>
            {!dead && <p className="bubble" key={say} aria-hidden="true">{mood === 'happy' ? say : lowest.ask}</p>}
            <Fallback>
              <Suspense fallback={still}>
                <Scene mood={mood} emote={emote} level={level} flowers={state?.flowers ?? 0} fallback={still} />
              </Suspense>
            </Fallback>
          </div>
          {dead ? (
            <Funeral game={game} />
          ) : (
            <>
              <Needs game={game} waiting={!!me} />
              {game.problem && <p className="note problem" role="alert">{game.problem}</p>}
              {me ? (
                <Saved me={me} now={now} />
              ) : (
                <>
                  <p className="note">Pick one! Then you wait {FEED_EVERY_MS / 60_000} minutes, so ask a friend for the rest. {!RESCUE.on && "If any runs out, he's gone forever."}</p>
                  <AskFriend />
                </>
              )}
            </>
          )}
        </div>
        <Leaderboard countries={state?.countries ?? []} dead={dead} />
      </div>
      <Stats game={game} />
      {DevPanel && (
        <Suspense>
          <DevPanel pct={game.pct} mood={mood} setPct={game.setPct} />
        </Suspense>
      )}
    </main>
  )
}
