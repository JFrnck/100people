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
  for (let i = 0; i < 3; i++) g = act(g, { type: 'strike' })
  assert.equal(act(g, { type: 'strike' }), g)
  assert.deepEqual(act(act(g, { type: 'remove' }), { type: 'strike' }).publico.rows, g.publico.rows)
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
