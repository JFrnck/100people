export type Answer = { text: string; points: number }
export type Question = { title: string; answers: Answer[]; order: number }
export type Bank = Record<string, Question>
export const positions = [1, 2, 3, 4, 5]
type Effect = 'bell' | 'buzz' | 'silent'
export type Board = {
  round: string
  rev: number
  title: string
  strikes: number
  volume: number
  muted: boolean
  scores: [number, number]
  rows?: Record<string, Answer>
  effect: Effect
}
export type Game = {
  publico: Board
  privado: {
    question: Question
    key: string
    recent?: string[]
    last?: number
    adjustment?: { team: number; delta: number; id: string }
  }
}
export type Action =
  | { type: 'start'; question: Question; key: string; fresh: boolean }
  | { type: 'reset' | 'new' }
  | { type: 'all' }
  | { type: 'strike' | 'remove' }
  | { type: 'show' | 'hide'; row: number }
  | { type: 'award'; team: number }
  | { type: 'score'; team: number; delta: number }
  | { type: 'undo'; target: string }
  | { type: 'volume'; value: number }
  | { type: 'mute'; value: boolean }

export type Operation = { action: Action; id: string; expected: string; rev: number }

export function valid(q: Question) {
  return (
    q.title.trim() &&
    q.title.length <= 160 &&
    q.answers.length === 5 &&
    q.answers.every(
      (a) =>
        a.text.trim() &&
        a.text.length <= 60 &&
        Number.isInteger(a.points) &&
        a.points >= 0 &&
        a.points <= 100,
    )
  )
}

export function reduce(game: Game | null, op: Operation): Game | null {
  const { action: a, id } = op
  const old = game?.publico
  const recent = game?.privado.recent ?? []
  if (recent.includes(id) || op.expected !== (old?.round ?? '')) return game
  const scores: [number, number] = old ? [...old.scores] : [0, 0]
  let round = op.expected,
    strikes = old?.strikes ?? 0,
    muted = old?.muted ?? false,
    volume = old?.volume ?? 75
  let effect: Effect = 'silent'
  const rows = { ...old?.rows }
  let p = game ? { ...game.privado } : undefined
  if (a.type === 'start' || a.type === 'reset' || a.type === 'new') {
    if (op.rev !== (old?.rev ?? 0)) return game
    if (a.type === 'start') {
      if (!valid(a.question)) return game
      p = { question: a.question, key: a.key }
    }
    if (!p) return game
    delete p.last
    if (a.type === 'new' || (a.type === 'start' && a.fresh)) {
      scores.fill(0)
      delete p.adjustment
    }
    round = id
    strikes = 0
    for (const key in rows) delete rows[key]
  } else {
    if (!p) return game
    switch (a.type) {
      case 'show':
      case 'hide':
      case 'all': {
        const targets = a.type === 'all' ? positions : [a.row]
        let changed = false
        for (const n of targets) {
          const key = 'r' + n
          if (!positions.includes(n) || !!rows[key] === (a.type !== 'hide')) continue
          changed = true
          if (a.type === 'hide') {
            if (rows[key].points === p.last) delete p.last
            delete rows[key]
          } else {
            const { text, points } = p.question.answers[n - 1]
            rows[key] = { text, points }
            if (a.type === 'show') p.last = points
            effect = 'bell'
          }
        }
        if (!changed) return game
        if (a.type === 'all') delete p.last
        break
      }
      case 'strike':
        if (strikes >= 3) return game
        strikes++
        effect = 'buzz'
        break
      case 'remove':
        if (!strikes) return game
        strikes--
        break
      case 'award':
      case 'score': {
        const quick = a.type === 'award'
        if (quick && op.rev !== old?.rev) return game
        const delta = quick ? p.last : a.delta
        if (![0, 1].includes(a.team) || !delta || !Number.isSafeInteger(delta)) return game
        scores[a.team] += delta
        // La revisión permite reasignar un acierto deshecho sin recuperar puntos de otra ronda.
        const adjustmentId = quick ? `award:${op.rev + 1}:${id}` : id
        p.adjustment = { team: a.team, delta, id: adjustmentId }
        if (quick) delete p.last
        break
      }
      case 'undo':
        if (p.adjustment?.id !== a.target) return game
        scores[p.adjustment.team] -= p.adjustment.delta
        if (p.adjustment.id.startsWith(`award:${old?.rev}:`)) p.last = p.adjustment.delta
        delete p.adjustment
        break
      case 'mute':
        if (muted === a.value) return game
        muted = a.value
        break
      case 'volume':
        if (volume === a.value || !Number.isInteger(a.value) || a.value < 0 || a.value > 100)
          return game
        volume = a.value
    }
  }
  if (!scores.every(Number.isSafeInteger)) return game
  p.recent = [...recent.slice(-49), id]
  return {
    privado: p,
    publico: {
      round,
      rev: (old?.rev ?? 0) + 1,
      title: p.question.title,
      strikes,
      muted,
      volume,
      scores,
      effect,
      ...(Object.keys(rows).length ? { rows } : {}),
    },
  }
}
