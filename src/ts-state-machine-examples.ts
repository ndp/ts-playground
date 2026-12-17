import {defineStateMachine} from './ts-state-machine.ts'

export function createWorkMachine() {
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
    .addFinalState('ending')
    .build('beginning')
}

export function runWorkMachineExample() {
  const machine = createWorkMachine()

  return [
    machine.state,
    machine.onEvent('start'),
    machine.onEvent('stuck'),
    machine.onEvent('found'),
    machine.onEvent('end'),
  ]
}

const duplicateStateExample = defineStateMachine()
  .addState('beginning')
  .addState('working')

if (false) {
  // @ts-expect-error A state can only be added once.
  duplicateStateExample.addState('working')
}