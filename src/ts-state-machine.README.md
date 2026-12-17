# TypeScript state machine

This module provides a small, synchronous finite-state machine with a fluent builder and
transition-aware TypeScript types. It is an experimental utility in this playground, not a
published package or a stability promise.

## Goals

- Make states and transitions explicit and easy to read.
- Catch invalid state names, duplicate edges, and invalid events with TypeScript where possible.
- Keep runtime checks for definitions and assertions that types cannot guarantee.
- Support global and transition-specific synchronous guards, actions, terminal states, and resetting to the initial state.
- Keep the runtime API small: states and events are string literals, and transitions are event-driven.

## Usage

Import `defineStateMachine` and declare states before transitions. `addTransition` takes one object
so that the event, source, destination, and optional behavior are named at the call site:

```ts
import {defineStateMachine} from './ts-state-machine.ts'

let mayFinish = false
let machinePaused = false

const machine = defineStateMachine()
  .addState('idle')
  .addState('running')
  .addState('done')
  .addGlobalGuard(() => !machinePaused)
  .addTransition({event: 'start', from: 'idle', to: 'running'})
  .addTransition({
    event: 'finish',
    from: 'running',
    to: 'done',
    guard: () => mayFinish,
    action: ({from, event, to}) => console.log(`${from} --${event}--> ${to}`),
  })
  .addFinalState('done')
  .build('idle')

machinePaused = true
const paused = machine.eventAvailable('start') // false; the global guard blocks every transition
machinePaused = false

const started: 'running' | null = machine.onEvent('start')
const available = machine.eventAvailable('finish') // false while mayFinish is false

mayFinish = true
const finishAvailable = machine.eventAvailable('finish') // true; does not run the action
const finished: 'done' | null = machine.nextStateFrom('running', 'finish')
console.log(machine.state, machine.isTerminal) // 'done', true

machine.reset() // returns to 'idle'; transition callbacks are not run
```

The snippet assumes TypeScript with support for `.ts` import extensions, as used in this repository.

## API and behavior

- `defineStateMachine()` starts a definition.
- `addState(state)` adds a unique string state. Declare every state before using it as a transition
  source or destination.
- `addGlobalGuard(guard)` adds a synchronous guard that must allow every transition. If multiple are
  registered, all must return `true`.
- `addTransition({event, from, to, guard?, action?})` declares an edge. An event may be reused on
  different source states, but may only be declared once for any one source.
- `addFinalState(state)` marks a state terminal. It must not have outgoing transitions.
- `build(initialState)` checks the initial state and creates a machine from the current definition.
  Later changes to the builder do not change an already-built machine.
- `state` reads the current state; `isTerminal` reports whether that state is terminal.
- `onEvent(event)` attempts an event from the current state; `eventAvailable(event)` checks whether
  its transition and all guards currently allow it without running the action.
- `reset()` returns the machine to its original state and does not invoke transition callbacks.

### Attempting transitions

`onEvent(event)` attempts the event from the current state. Its event parameter and return type are
derived from the declared transitions. If the event has no edge from the current state, the current
state is terminal, or a global or transition-specific guard returns `false`, it returns `null` and
leaves the state unchanged. Its destination type is the union of destinations declared for that event
across all source states.

`eventAvailable(event)` returns `true` only when the current state has a matching transition and all
global and transition-specific guards allow it. It returns `false` when there is no transition or any
guard blocks it. It evaluates the guards but does not run the action or change state; calling
`onEvent` later evaluates the guards again, so guards should generally be side-effect-free.

Use `nextStateFrom(from, event)` when the call site wants to name the expected source and obtain the
most precise destination type for that exact edge. Unlike `onEvent`, which reports the destination
union for an event across all source states, this method lets TypeScript infer the destination from
the specified source/event pair and rejects event/source combinations that were never declared.
TypeScript cannot prove that a machine's mutable current state matches the source argument, so the
method checks that assertion at runtime and throws if it does not; it also throws if the edge is
invalid at runtime. A blocked guard still returns `null` without changing state.

### Guards and actions

Both callbacks receive a read-only context containing `from`, `event`, and `to`. Guards are
synchronous; returning `false` prevents the action and state change. Global guards run first in
registration order, followed by the transition-specific guard if the global guards all pass. Guards
are evaluated both by `eventAvailable` and when attempting a transition, so they should generally be
side-effect-free. The action runs only after all guards allow the transition and before the
destination is committed. If an action throws, the machine remains in its source state, but any
external side effects already performed by the action are not rolled back. Callback exceptions are
not caught by the machine. Action return values are ignored and are not awaited, so an asynchronous
action does not delay the state change and a rejected promise is not handled by the machine.

## Type safety and runtime validation

The builder tracks literal state names and transition definitions. This lets TypeScript reject
unknown transition endpoints, duplicate states or edges, outgoing transitions from terminal states,
and events that are not declared on the machine. It also infers destination types from edges and
requires global guards to be functions. Types are not a replacement for validation: the
implementation checks definitions and state assertions at runtime as well, including values supplied
through untyped JavaScript or type assertions.

## Scope and future direction

The current scope is a lightweight, synchronous finite-state machine. It does not provide async
guards/actions, state payloads, transition history, persistence, visualization, or a general-purpose
workflow engine. Possible future work includes evaluating whether those features are useful and
adding focused tests before expanding the API. They are not currently implemented or promised.

## Related files and checks

- `ts-state-machine.ts` — implementation and API documentation.
- `ts-state-machine-examples.ts` — example machine and usage.
- `ts-state-machine.test.ts` — runtime behavior and compile-time type checks.

Run the focused runtime tests with:

```sh
node --test src/ts-state-machine.test.ts
```