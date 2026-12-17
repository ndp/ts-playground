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
    .addTransition({event: 'start', from: 'beginning', to: 'working'})
    .addTransition({event: 'found', from: 'working', to: 'working'})
    .addTransition({event: 'stuck', from: 'working', to: 'stuck'})
    .addTransition({event: 'end', from: 'working', to: 'ending'})
    .addTransition({event: 'found', from: 'stuck', to: 'working'})
    .addTransition({event: 'end', from: 'stuck', to: 'ending'})
}

describe('FiniteStateMachine', () => {
  test('advances through transitions from the current state', () => {
    const machine = createWorkMachine().build('beginning')

    assert.equal(machine.state, 'beginning')
    assert.equal(machine.onEvent('start'), 'working')
    assert.equal(machine.state, 'working')
    assert.equal(machine.onEvent('found'), 'working')
    assert.equal(machine.onEvent('stuck'), 'stuck')
    assert.equal(machine.state, 'stuck')
    assert.equal(machine.onEvent('found'), 'working')
    assert.equal(machine.onEvent('end'), 'ending')
    assert.equal(machine.state, 'ending')
  })

  test('does not change state when an event has no transition', () => {
    const machine = createWorkMachine().build('beginning')

    assert.equal(machine.eventAvailable('found'), false)
    assert.equal(machine.eventAvailable('start'), true)
    assert.equal(machine.state, 'beginning')
    assert.equal(machine.onEvent('found'), null)
    assert.equal(machine.onEvent('start'), 'working')
  })

  test('rejects an initial state that is not defined', () => {
    assert.throws(() => createWorkMachine().build('missing' as never), /Initial state missing not defined/)
  })

  test('keeps built machines independent of later builder changes', () => {
    const builder = defineStateMachine()
      .addState('ready')
      .addState('done')
      .addTransition({event: 'finish', from: 'ready', to: 'done'})
    const machine = builder.build('ready')

    builder.addGlobalGuard(() => false)
    builder.addTransition({event: 'reopen', from: 'ready', to: 'ready'})

    assert.equal(machine.onEvent('finish'), 'done')
  })

  test('runs the documented work-machine example', () => {
    assert.deepEqual(runWorkMachineExample(), ['beginning', 'working', 'stuck', 'working', 'ending'])
  })

  test('provides transition-specific event and destination types', () => {
    const machine = defineStateMachine()
      .addState('idle')
      .addState('running')
      .addState('done')
      .addTransition({event: 'start', from: 'idle', to: 'running'})
      .addTransition({
        event: 'finish',
        from: 'running',
        to: 'done',
        guard: ({from, event, to}) => {
          const source: 'running' = from
          const transitionEvent: 'finish' = event
          const destination: 'done' = to
          return source === 'running' && transitionEvent === 'finish' && destination === 'done'
        },
      })
      .addFinalState('done')
      .build('idle')

    if (false) {
      const destination: 'running' | null = machine.onEvent('start')
      // @ts-expect-error The destination of start is always running when it succeeds.
      const wrongDestination: 'done' | null = machine.onEvent('start')
      // @ts-expect-error finish is not a transition from idle.
      machine.nextStateFrom('idle', 'finish')
      // @ts-expect-error Events must be declared on the machine.
      machine.onEvent('unknown')
      // @ts-expect-error Events must be declared on the machine.
      machine.eventAvailable('unknown')
      // @ts-expect-error Global guards must be functions.
      defineStateMachine().addGlobalGuard('not a guard')
      // @ts-expect-error Transition sources must be declared states.
      defineStateMachine().addState('idle').addTransition({event: 'start', from: 'missing', to: 'idle'})
      // @ts-expect-error Transition destinations must be declared states.
      defineStateMachine().addState('idle').addTransition({event: 'start', from: 'idle', to: 'missing'})
      // @ts-expect-error A terminal state cannot have outgoing transitions.
      defineStateMachine().addState('done').addState('idle').addFinalState('done').addTransition({event: 'restart', from: 'done', to: 'idle'})
      // @ts-expect-error An event may only be declared once per source state.
      defineStateMachine().addState('idle').addState('running').addTransition({event: 'start', from: 'idle', to: 'running'}).addTransition({event: 'start', from: 'idle', to: 'idle'})

      assert.equal(destination, wrongDestination)
    }

    assert.equal(machine.onEvent('start'), 'running')
  })

  test('validates definitions and source-state assertions at runtime', () => {
    const builder = defineStateMachine()
      .addState('ready')
      .addState('done')
      .addTransition({event: 'finish', from: 'ready', to: 'done'})
      .addFinalState('done')
    const untypedBuilder = builder as unknown as {
      addState(state: string): unknown
      addTransition(transition: unknown): unknown
      addGlobalGuard(guard: unknown): unknown
    }

    assert.throws(() => untypedBuilder.addState('ready'), /State ready already defined/)
    assert.throws(() => untypedBuilder.addTransition(null), /Transition must be an object/)
    assert.throws(() => untypedBuilder.addGlobalGuard(true), /Global guard must be a function/)
    assert.throws(() => untypedBuilder.addTransition({event: 'invalid', from: 'missing', to: 'done'}), /State missing not defined/)
    assert.throws(() => untypedBuilder.addTransition({event: 'invalid', from: 'ready', to: 'missing'}), /State missing not defined/)
    assert.throws(() => untypedBuilder.addTransition({event: 'finish', from: 'ready', to: 'ready'}), /Transition finish already defined from state ready/)
    assert.throws(() => untypedBuilder.addTransition({event: 'restart', from: 'done', to: 'ready'}), /Terminal state done cannot have outgoing transitions/)
    assert.throws(() => untypedBuilder.addTransition({event: 'bad-guard', from: 'ready', to: 'done', guard: true}), /Transition guard must be a function/)
    assert.throws(() => untypedBuilder.addTransition({event: 'bad-action', from: 'ready', to: 'done', action: true}), /Transition action must be a function/)

    const machine = builder.build('ready')
    assert.throws(() => machine.nextStateFrom('ready', 'invalid' as never), /Event invalid has no transition from state ready/)
    assert.throws(() => machine.nextStateFrom('done' as never, 'finish' as never), /Current state ready does not match done/)
    assert.equal((machine as unknown as {eventAvailable(event: unknown): boolean}).eventAvailable('finish'), true)
    assert.throws(() => (machine as unknown as {onEvent(event: unknown): unknown}).onEvent(1), /Event must be a string/)
    assert.throws(() => (machine as unknown as {eventAvailable(event: unknown): boolean}).eventAvailable(1), /Event must be a string/)
    assert.throws(() => builder.build('missing' as never), /Initial state missing not defined/)
  })

  test('guards transitions, runs actions only when allowed, and resets to the initial state', () => {
    let canFinish = false
    let actionContext: readonly [string, string, string] | undefined
    const machine = defineStateMachine()
      .addState('idle')
      .addState('done')
      .addTransition({
        event: 'finish',
        from: 'idle',
        to: 'done',
        guard: () => canFinish,
        action: ({from, event, to}) => { actionContext = [from, event, to] },
      })
      .addFinalState('done')
      .build('idle')

    assert.equal(machine.eventAvailable('finish'), false)
    assert.equal(machine.nextStateFrom('idle', 'finish'), null)
    assert.equal(machine.state, 'idle')
    assert.equal(actionContext, undefined)

    canFinish = true
    assert.equal(machine.eventAvailable('finish'), true)
    assert.equal(machine.state, 'idle')
    assert.equal(actionContext, undefined)
    assert.equal(machine.nextStateFrom('idle', 'finish'), 'done')
    assert.deepEqual(actionContext, ['idle', 'finish', 'done'])
    assert.equal(machine.isTerminal, true)
    assert.equal(machine.eventAvailable('finish'), false)
    assert.equal(machine.onEvent('finish'), null)
    assert.equal(machine.reset(), 'idle')
    assert.equal(machine.state, 'idle')
    assert.equal(machine.isTerminal, false)
  })

  test('applies global guards before transition-specific guards', () => {
    let globallyAllowed = false
    let transitionGuardCalls = 0
    let actionCalls = 0
    const globalGuardContexts: Array<readonly [string, string, string]> = []
    const machine = defineStateMachine()
      .addState('idle')
      .addState('done')
      .addGlobalGuard(({from, event, to}) => {
        globalGuardContexts.push([from, event, to])
        return globallyAllowed
      })
      .addTransition({
        event: 'finish',
        from: 'idle',
        to: 'done',
        guard: () => {
          transitionGuardCalls++
          return true
        },
        action: () => { actionCalls++ },
      })
      .build('idle')

    assert.equal(machine.eventAvailable('finish'), false)
    assert.equal(machine.nextStateFrom('idle', 'finish'), null)
    assert.equal(machine.state, 'idle')
    assert.equal(transitionGuardCalls, 0)
    assert.equal(actionCalls, 0)

    globallyAllowed = true
    assert.equal(machine.eventAvailable('finish'), true)
    assert.equal(machine.state, 'idle')
    assert.equal(machine.onEvent('finish'), 'done')
    assert.equal(transitionGuardCalls, 2)
    assert.equal(actionCalls, 1)
    assert.deepEqual(globalGuardContexts, [
      ['idle', 'finish', 'done'],
      ['idle', 'finish', 'done'],
      ['idle', 'finish', 'done'],
      ['idle', 'finish', 'done'],
    ])
  })
})