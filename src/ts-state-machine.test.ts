import assert from 'node:assert/strict'
import {describe, test} from 'node:test'

import {runWorkMachineExample} from './ts-state-machine-examples.ts'
import {defineStateMachine} from './ts-state-machine.ts'

function createWorkMachine() {
  return defineStateMachine()
    .addState('beginning')
    .addState('working')
    .addState('stuck')
    .addState('ending')
    .addTransition('start', 'beginning', 'working')
    .addTransition('found', 'working', 'working')
    .addTransition('stuck', 'working', 'stuck')
    .addTransition('end', 'working', 'ending')
    .addTransition('found', 'stuck', 'working')
    .addTransition('end', 'stuck', 'ending')
}

describe('FiniteStateMachine', () => {
  test('advances through transitions from the current state', () => {
    const machine = createWorkMachine().build('beginning')

    assert.equal(machine.state, 'beginning')
    assert.equal(machine.nextState('start'), 'working')
    assert.equal(machine.state, 'working')
    assert.equal(machine.nextState('found'), 'working')
    assert.equal(machine.nextState('stuck'), 'stuck')
    assert.equal(machine.state, 'stuck')
    assert.equal(machine.nextState('found'), 'working')
    assert.equal(machine.nextState('end'), 'ending')
    assert.equal(machine.state, 'ending')
  })

  test('does not change state when an event has no transition', () => {
    const machine = createWorkMachine().build('beginning')

    assert.equal(machine.nextState('found'), null)
    assert.equal(machine.nextState('start'), 'working')
  })

  test('rejects an initial state that is not defined', () => {
    assert.throws(() => createWorkMachine().build('missing' as never), /Initial state missing not defined/)
  })

  test('keeps built machines independent of later builder changes', () => {
    const builder = defineStateMachine()
      .addState('ready')
      .addState('done')
      .addTransition('finish', 'ready', 'done')
    const machine = builder.build('ready')

    builder.addTransition('finish', 'ready', 'ready')

    assert.equal(machine.nextState('finish'), 'done')
  })

  test('runs the documented work-machine example', () => {
    assert.deepEqual(runWorkMachineExample(), ['beginning', 'working', 'stuck', 'working', 'ending'])
  })
})