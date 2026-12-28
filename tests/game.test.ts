import test from 'node:test'
import assert from 'node:assert/strict'
import { reduce, positions, type Action, type Game } from '../src/game.ts'

const question = {
  order: 1,
  title: 'Fiesta',
  answers: positions.map((n) => ({ text: 'Secreto' + n, points: 6 - n })),
}
const first = reduce(null, {
  id: 'start',
  expected: '',
  rev: 0,
  action: { type: 'start', question, key: '1', fresh: false },
})!
let seq = 0
function act(g: Game, action: Action, id = String(++seq)) {
  return reduce(g, { action, id, expected: g.publico.round, rev: g.publico.rev })!
}
function* permutations(list: number[]): Generator<number[]> {
  if (!list.length) yield []
  for (const n of list)
    for (const tail of permutations(list.filter((x) => x !== n))) yield [n, ...tail]
}
test('Un toque asigna solo la última respuesta, incluso con dos mandos', () => {
  const award: Action = { type: 'award', team: 1 }
  assert.equal(act(first, award), first)
  let g = act(first, { type: 'show', row: 5 })
  const rev = g.publico.rev
  g = act(g, { type: 'show', row: 2 })
  assert.equal(reduce(g, { id: 'late', expected: 'start', rev, action: award }), g)
  assert.deepEqual(g.publico.scores, [0, 0])
  const before = g.publico.rev
  g = act(g, award)
  assert.deepEqual(g.publico.scores, [0, 4])
  assert.equal(g.publico.effect, 'silent')
  assert.equal(act(g, award), g)
  assert.equal(
    reduce(g, { id: 'race', expected: 'start', rev: before, action: { type: 'award', team: 0 } }),
    g,
  )
  g = act(g, { type: 'undo', target: g.privado.adjustment!.id })
  g = act(g, { type: 'award', team: 0 })
  assert.deepEqual(g.publico.scores, [4, 0])
  g = act(g, { type: 'show', row: 3 })
  g = act(g, award)
  assert.deepEqual(g.publico.scores, [4, 3])
})
test('Ocultar, mostrar todas o cambiar de ronda descarta los puntos pendientes', () => {
  const shown = act(first, { type: 'show', row: 3 })
  for (const action of [{ type: 'hide', row: 3 }, { type: 'all' }, { type: 'reset' }] as const) {
    const g = act(shown, action)
    assert.equal(act(g, { type: 'award', team: 0 }), g)
  }
})
test('120 órdenes sin filtrar respuestas', () => {
  let count = 0
  for (const order of permutations(positions)) {
    count++
    let g = first
    for (const row of order) {
      g = act(g, { type: 'show', row })
      for (const pos of positions) {
        assert.equal(
          JSON.stringify(g.publico).includes('Secreto' + pos),
          order.indexOf(pos) <= order.indexOf(row),
        )
      }
    }
    assert.deepEqual(Object.keys(act(g, { type: 'hide', row: 2 }).publico.rows!).sort(), [
      'r1',
      'r3',
      'r4',
      'r5',
    ])
  }
  assert.equal(count, 120)
})
test('errores, revisión y límites', () => {
  let g = act(first, { type: 'all' })
  assert.equal(act(g, { type: 'all' }), g)
  for (const team of [0, 1]) {
    for (let i = 0; i < 2; i++) g = act(g, { type: 'strike', team })
    assert.equal(act(g, { type: 'strike', team }), g)
  }
  assert.deepEqual(g.publico.strikes, [2, 2])
  g = act(g, { type: 'remove', team: 0 })
  assert.deepEqual(g.publico.strikes, [1, 2])
  assert.deepEqual(act(g, { type: 'strike', team: 0 }).publico.rows, g.publico.rows)
  assert.equal(reduce(g, { id: 'old', expected: 'start', rev: 1, action: { type: 'reset' } }), g)
})
test('deltas, duplicados y compensación', () => {
  const action: Action = { type: 'score', team: 0, delta: 20 }
  let g = act(first, action, 'a')
  g = act(g, { ...action, delta: 15 }, 'b')
  assert.equal(act(g, action, 'a'), g)
  assert.equal(act(g, { type: 'undo', target: 'a' }), g)
  g = act(g, { type: 'reset' })
  assert.equal(g.publico.scores[0], 35)
  assert.equal(g.publico.round === 'start', false)
  assert.equal(reduce(g, { id: 'late', expected: 'start', rev: 1, action }), g)
  g = act(g, { type: 'undo', target: 'b' })
  assert.equal(g.publico.scores[0], 20)
  g = act(g, { ...action, delta: -45 })
  assert.equal(g.publico.scores[0], -25)
  assert.deepEqual(act(g, { type: 'new' }).publico.scores, [0, 0])
})

test('Nombres, dos errores independientes y reloj se conservan o reinician según la ronda', () => {
  const names: [string, string] = ['Los primos', 'Las tías']
  const named = act(first, { type: 'names', names })
  for (const pair of [
    ['', 'B'],
    ['Lima', ' lima '],
    ['x'.repeat(21), 'B'],
  ] as [string, string][])
    assert.equal(act(named, { type: 'names', names: pair }), named)
  let g = act(named, { type: 'score', team: 1, delta: 20 })
  g = act(g, { type: 'strike', team: 1 })
  assert.deepEqual(g.publico.strikes, [0, 1])
  assert.deepEqual(first.publico.strikes, [0, 0])
  assert.equal(act(g, { type: 'remove', team: 0 }), g)
  assert.equal(act(g, { type: 'strike', team: 2 }), g)
  g = act(g, { type: 'timer', end: 123456 })
  assert.equal(act(g, { type: 'timer', end: 0 }).publico.timerEnd, undefined)
  const changed = act(g, { type: 'show', row: 2 })
  assert.equal(changed.publico.timerEnd, 123456)
  for (const action of [
    { type: 'reset' },
    { type: 'new' },
    { type: 'start', question, key: '2', fresh: false },
  ] as const) {
    const next = act(changed, action).publico
    assert.deepEqual(next.names, names)
    assert.deepEqual(next.strikes, [0, 0])
    assert.deepEqual(next.scores, [0, action.type === 'new' ? 0 : 20])
    assert.equal(next.timerEnd, undefined)
  }
})
