import {defineStateMachine} from './ts-state-machine.ts'

export function createWorkMachine() {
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
    .build('beginning')
}

export function runWorkMachineExample() {
  const machine = createWorkMachine()

  return [
    machine.state,
    machine.nextState('start'),
    machine.nextState('stuck'),
    machine.nextState('found'),
    machine.nextState('end'),
  ]
}

const duplicateStateExample = defineStateMachine()
  .addState('beginning')
  .addState('working')
// @ts-expect-error A state can only be added once.
duplicateStateExample.addState('working')