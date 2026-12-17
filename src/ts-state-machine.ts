// Transitions are stored as tuples so the builder can derive event and destination types.
type TransitionDefinition = readonly [from: string, event: string, to: string]

// The events accepted from one state and the destinations reachable through an event.
type EventsFrom<Transitions extends readonly TransitionDefinition[], From extends string> =
  Extract<Transitions[number], readonly [From, string, string]> extends infer Transition
    ? Transition extends readonly [string, infer Event, string] ? Event : never
    : never

type DestinationFor<
  Transitions extends readonly TransitionDefinition[],
  From extends string,
  Event extends string,
> = Extract<Transitions[number], readonly [From, Event, string]> extends readonly [string, string, infer To]
  ? To
  : never

type DestinationForEvent<Transitions extends readonly TransitionDefinition[], Event extends string> =
  Extract<Transitions[number], readonly [string, Event, string]> extends readonly [string, string, infer To]
    ? To
    : never

type TransitionSource<Transitions extends readonly TransitionDefinition[]> =
  Transitions[number] extends readonly [infer From extends string, string, string] ? From : never

/** Read-only details passed to a transition's guard and action. */
export interface TransitionContext<From extends string, Event extends string, To extends string> {
  readonly from: From
  readonly event: Event
  readonly to: To
}

/** Optional synchronous checks and side effects for a transition. */
export interface TransitionOptions<From extends string, Event extends string, To extends string> {
  /** Runs when a transition is attempted or checked for availability; false blocks the transition. */
  guard?: (context: TransitionContext<From, Event, To>) => boolean
  /** Runs after an allowed guard and before the machine commits its destination state; return values are ignored. */
  action?: (context: TransitionContext<From, Event, To>) => void
}

/** A synchronous guard applied to every transition before its transition-specific guard. */
export type GlobalGuard = (context: TransitionContext<string, string, string>) => boolean

interface RuntimeTransition {
  to: string
  guard?: (context: TransitionContext<string, string, string>) => boolean
  action?: (context: TransitionContext<string, string, string>) => void
}

/** Starts a fluent, type-aware finite-state-machine definition. */
export function defineStateMachine() {
  return new FiniteStateMachineBuilder()
}

class FiniteStateMachineBuilder<
  States extends string = never,
  Transitions extends readonly TransitionDefinition[] = [],
  FinalStates extends string = never,
> {
  private states = new Set<string>()
  private transitions = new Map<string, Map<string, RuntimeTransition>>()
  private finalStates = new Set<string>()
  private globalGuards: GlobalGuard[] = []

  /** Adds a unique state to this builder. */
  addState<const S extends string>(state: S extends States ? never : S): FiniteStateMachineBuilder<States | S, Transitions, FinalStates> {
    if (typeof state !== 'string') throw new TypeError('State must be a string')
    if (this.states.has(state)) throw new Error(`State ${state} already defined`)

    this.states.add(state)
    this.transitions.set(state, new Map())
    return this as unknown as FiniteStateMachineBuilder<States | S, Transitions, FinalStates>
  }

  /** Adds a guard that must allow every transition; multiple global guards are checked in order. */
  addGlobalGuard(guard: GlobalGuard): FiniteStateMachineBuilder<States, Transitions, FinalStates> {
    if (typeof guard !== 'function') throw new TypeError('Global guard must be a function')

    this.globalGuards.push(guard)
    return this
  }

  /**
   * Declares an event edge between existing states. Each event may occur once per source state;
   * transitions from terminal states are not allowed. The object keeps the edge and its optional
   * guard/action together, while the builder records literal types for compile-time checking.
   */
  addTransition<const E extends string, const From extends States, const To extends States>(
    transition: TransitionContext<From extends FinalStates ? never : From, E extends EventsFrom<Transitions, From> ? never : E, To>
      & TransitionOptions<From, E, To>,
  ): FiniteStateMachineBuilder<States, [...Transitions, readonly [From, E, To]], FinalStates> {
    if (transition === null || typeof transition !== 'object') throw new TypeError('Transition must be an object')
    const {event, from, to, guard, action} = transition
    if (typeof event !== 'string') throw new TypeError('Event must be a string')
    if (typeof from !== 'string' || !this.states.has(from)) throw new Error(`State ${String(from)} not defined`)
    if (typeof to !== 'string' || !this.states.has(to)) throw new Error(`State ${String(to)} not defined`)
    if (this.finalStates.has(from)) throw new Error(`Terminal state ${from} cannot have outgoing transitions`)

    const events = this.transitions.get(from)!
    if (events.has(event)) throw new Error(`Transition ${event} already defined from state ${from}`)
    if (guard !== undefined && typeof guard !== 'function') throw new TypeError('Transition guard must be a function')
    if (action !== undefined && typeof action !== 'function') throw new TypeError('Transition action must be a function')

    events.set(event, {
      to,
      guard: guard as RuntimeTransition['guard'],
      action: action as RuntimeTransition['action'],
    })
    return this as unknown as FiniteStateMachineBuilder<States, [...Transitions, readonly [From, E, To]], FinalStates>
  }

  /** Marks a state with no outgoing transitions as terminal. */
  addFinalState<const S extends States>(
    state: S extends FinalStates | TransitionSource<Transitions> ? never : S,
  ): FiniteStateMachineBuilder<States, Transitions, FinalStates | S> {
    if (typeof state !== 'string' || !this.states.has(state)) throw new Error(`State ${String(state)} not defined`)
    if (this.finalStates.has(state)) throw new Error(`Terminal state ${state} already defined`)
    if (this.transitions.get(state)!.size > 0) throw new Error(`State ${state} has outgoing transitions and cannot be terminal`)

    this.finalStates.add(state)
    return this as unknown as FiniteStateMachineBuilder<States, Transitions, FinalStates | S>
  }

  /**
   * Creates a machine starting at an existing state. The definition is copied, so later changes
   * to this builder do not alter machines that have already been built.
   */
  build<const InitialState extends States>(initialState: InitialState): FiniteStateMachine<States, Transitions, FinalStates, InitialState> {
    if (typeof initialState !== 'string' || !this.states.has(initialState))
      throw new Error(`Initial state ${String(initialState)} not defined`)

    const transitions = new Map<string, Map<string, RuntimeTransition>>()
    for (const [state, events] of this.transitions)
      transitions.set(state, new Map(events))

    return new FiniteStateMachine(
      transitions,
      new Set(this.states),
      new Set(this.finalStates),
      [...this.globalGuards],
      initialState,
    )
  }
}

class FiniteStateMachine<
  States extends string,
  Transitions extends readonly TransitionDefinition[],
  FinalStates extends string,
  InitialState extends States,
> {
  private currentState: States
  private transitions: Map<string, Map<string, RuntimeTransition>>
  private states: Set<string>
  private finalStates: Set<string>
  private globalGuards: GlobalGuard[]
  private initialState: InitialState

  constructor(
    transitions: Map<string, Map<string, RuntimeTransition>>,
    states: Set<string>,
    finalStates: Set<string>,
    globalGuards: GlobalGuard[],
    initialState: InitialState,
  ) {
    this.transitions = transitions
    this.states = states
    this.finalStates = finalStates
    this.globalGuards = globalGuards
    this.initialState = initialState
    this.currentState = initialState
  }

  /** The machine's current state. */
  get state(): States {
    return this.currentState
  }

  /** Whether the current state was declared terminal. */
  get isTerminal(): boolean {
    return this.finalStates.has(this.currentState)
  }

  /**
   * Attempts the event from the current state. An event declared only on another state, a blocked
   * guard, or a terminal current state returns null without changing state. The return type is the
   * union of destinations declared for this event across the machine, plus null.
   */
  onEvent<const Event extends EventsFrom<Transitions, States>>(
    event: Event,
  ): DestinationForEvent<Transitions, Event> | null {
    return this.transition(event) as DestinationForEvent<Transitions, Event> | null
  }

  /**
   * Checks whether an event has a transition from the current state and all guards allow it.
   * Guards are evaluated, but actions are not run and the machine state is not changed.
   */
  eventAvailable<const Event extends EventsFrom<Transitions, States>>(event: Event): boolean {
    if (typeof event !== 'string') throw new TypeError('Event must be a string')
    if (this.finalStates.has(this.currentState)) return false

    const transition = this.transitions.get(this.currentState)?.get(event)
    if (!transition) return false

    const context: TransitionContext<string, string, string> = {
      from: this.currentState,
      event,
      to: transition.to,
    }
    return this.guardsAllow(context, transition)
  }

  /**
   * Attempts an event while asserting its expected source state. Unlike onEvent, this method infers
   * the destination from that exact source/event edge instead of the event's destinations across
   * all states. TypeScript cannot track the machine's mutable current state, so the source assertion
   * is checked at runtime and throws if the machine is elsewhere or the edge is invalid.
   */
  nextStateFrom<const From extends States, const Event extends EventsFrom<Transitions, From>>(
    from: From,
    event: Event,
  ): DestinationFor<Transitions, From, Event> | null {
    if (typeof from !== 'string' || !this.states.has(from)) throw new Error(`State ${String(from)} not defined`)
    if (this.currentState !== from) throw new Error(`Current state ${this.currentState} does not match ${from}`)
    if (!this.transitions.get(from)?.has(event)) throw new Error(`Event ${String(event)} has no transition from state ${from}`)
    return this.transition(event) as DestinationFor<Transitions, From, Event> | null
  }

  /** Returns the machine to its original state without running transition callbacks. */
  reset(): InitialState {
    this.currentState = this.initialState
    return this.initialState
  }

  private guardsAllow(context: TransitionContext<string, string, string>, transition: RuntimeTransition): boolean {
    return this.globalGuards.every(guard => guard(context)) && (!transition.guard || transition.guard(context))
  }

  private transition(event: string): States | null {
    if (typeof event !== 'string') throw new TypeError('Event must be a string')
    if (this.finalStates.has(this.currentState)) return null

    const transition = this.transitions.get(this.currentState)?.get(event)
    if (!transition) return null

    const context: TransitionContext<string, string, string> = {
      from: this.currentState,
      event,
      to: transition.to,
    }
    if (!this.guardsAllow(context, transition)) return null
    // Actions run before the state update; if an action throws, the transition is not committed.
    transition.action?.(context)

    this.currentState = transition.to as States
    return this.currentState
  }
}