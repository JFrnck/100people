export type Answer = { text: string; points: number }
export type Question = { title: string; answers: Answer[]; order: number }
export type Bank = Record<string, Question>
export const positions = [1, 2, 3, 4, 5]
type Effect = 'bell' | 'buzz' | 'silent'
export const defaultNames: [string, string] = ['Equipo 1', 'Equipo 2']
export const maxStrikes = 2
export const thinkTime = 15000

export function validNames(names: string[]) {
  return (
    names.length === 2 &&
    names.every((name) => name.trim() && name.length <= 20) &&
    names[0].trim().toLowerCase() !== names[1].trim().toLowerCase()
  )
}

export type Board = {
  round: string
  rev: number
  title: string
  names: [string, string]
  strikes: [number, number]
  timerEnd?: number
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
  | { type: 'start'; question: Question; key: string; fresh: boolean; names?: [string, string] }
  | { type: 'reset' | 'new' }
  | { type: 'all' }
  | { type: 'strike' | 'remove'; team: number }
  | { type: 'names'; names: [string, string] }
  | { type: 'timer'; end: number }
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
  let names: [string, string] = [...(old?.names ?? defaultNames)]
  // Las rondas antiguas tenían un contador único y no indicaban qué equipo falló.
  const strikes: [number, number] = Array.isArray(old?.strikes) ? [...old.strikes] : [0, 0]
  let timerEnd = old?.timerEnd
  let round = op.expected,
    muted = old?.muted ?? false,
    volume = old?.volume ?? 90
  let effect: Effect = 'silent'
  const rows = { ...old?.rows }
  let p = game ? { ...game.privado } : undefined
  if (a.type === 'start' || a.type === 'reset' || a.type === 'new') {
    if (op.rev !== (old?.rev ?? 0)) return game
    if (a.type === 'start') {
      if (!valid(a.question)) return game
      if (!old && a.names) {
        if (!validNames(a.names)) return game
        names = [a.names[0].trim(), a.names[1].trim()]
      }
      p = { question: a.question, key: a.key }
    }
    if (!p) return game
    delete p.last
    if (a.type === 'new' || (a.type === 'start' && a.fresh)) {
      scores.fill(0)
      delete p.adjustment
    }
    round = id
    strikes.fill(0)
    timerEnd = undefined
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
      case 'names': {
        if (!validNames(a.names)) return game
        const updated: [string, string] = [a.names[0].trim(), a.names[1].trim()]
        if (updated.every((name, i) => name === names[i])) return game
        names = updated
        break
      }
      case 'timer':
        if (op.rev !== old?.rev) return game
        if (!Number.isSafeInteger(a.end) || a.end < 0 || (timerEnd ?? 0) === a.end) return game
        timerEnd = a.end || undefined
        break
      case 'strike':
      case 'remove': {
        if (![0, 1].includes(a.team)) return game
        const next = strikes[a.team] + (a.type === 'strike' ? 1 : -1)
        if (next < 0 || next > maxStrikes) return game
        strikes[a.team] = next
        if (a.type === 'strike') effect = 'buzz'
        break
      }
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
      names,
      strikes,
      ...(timerEnd ? { timerEnd } : {}),
      muted,
      volume,
      scores,
      effect,
      ...(Object.keys(rows).length ? { rows } : {}),
    },
  }
}
