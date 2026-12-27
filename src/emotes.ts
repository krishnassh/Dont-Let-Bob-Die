// The little faces Bob pulls, and what he says with them. Only the picture: never the game.
import { useEffect, useState } from 'react'
import { feedBus } from './mood'
import type { Mood } from './moods'

export type Emote = 'smile' | 'joy' | 'wink' | 'love' | 'wow' | 'sleepy' | 'silly' | 'hungry' | 'worried' | 'dying' | 'dead'

const PLAY: Emote[] = ['smile', 'joy', 'wink', 'love', 'wow', 'silly', 'sleepy']
export const SAYS: Record<Emote, string[]> = {
  smile: ['hi friend!', 'nice day, huh?', 'tap me!'],
  joy: ['yay!!', 'you came back!', 'best day ever'],
  wink: ['looking good!', 'psst… snacks?'],
  love: ['i love you all', 'so much love'],
  wow: ['whoa, a visitor!', 'oh!! hello'],
  sleepy: ['*yawn*', 'five more minutes…'],
  silly: ['bleh :P', 'catch me!'],
  hungry: ['tummy says grrr', 'got a cookie?'],
  worried: ['um… anyone?', 'i am getting hungry!'],
  dying: ['pls feed me!!', 'i feel tiny…'],
  dead: [''],
}
const SQUISHED = ['boing!!', 'squiiish', 'so bouncy!', 'again! again!', 'hehe stretchy']
const PATTED = ['hehe that tickles', 'boop!', 'hi hi hi', 'i like you', 'pat pat ♥', 'eee!']

const pick = <T,>(list: T[], not?: T) => {
  const rest = list.filter((x) => x !== not)
  return rest[Math.floor(Math.random() * rest.length)] ?? list[0]
}

/** A new face every few seconds while he is well, on every tap, and hearts after a snack. */
export function useEmote(mood: Mood) {
  const [face, setFace] = useState<{ emote: Emote; say: string; touched: boolean }>({ emote: 'smile', say: SAYS.smile[0], touched: false })

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    let last: Emote = 'smile'
    const show = (emote: Emote, ms: number, lines?: string[]) => {
      clearTimeout(timer)
      last = emote
      setFace((was) => ({ emote, say: pick(lines ?? SAYS[emote], was.say), touched: !!lines }))
      timer = setTimeout(next, ms)
    }
    const next = () => show(mood === 'happy' ? pick(PLAY, last) : mood === 'hungry' ? pick<Emote>(['hungry', 'smile', 'wow', 'silly'], last) : mood, 4000)
    const poke = () => show(pick<Emote>(['joy', 'wink', 'love', 'wow', 'silly'], last), 2500, PATTED)
    const squished = () => show(pick<Emote>(['joy', 'wow', 'silly'], last), 2500, SQUISHED)
    const fed = () => show('love', 4500)
    if (mood === 'happy') show('smile', 3000)
    else next()
    if (mood !== 'dead') {
      feedBus.addEventListener('poke', poke)
      feedBus.addEventListener('squish', squished)
      feedBus.addEventListener('feed', fed)
    }
    return () => {
      clearTimeout(timer)
      feedBus.removeEventListener('poke', poke)
      feedBus.removeEventListener('squish', squished)
      feedBus.removeEventListener('feed', fed)
    }
  }, [mood])

  return face
}
