export function defineStateMachine() {
  return new FiniteStateMachineBuilder()
}



class FiniteStateMachineBuilder<Event =  never, State = never, Transitions = Map<State, Event>> {
  private states: Set<State> = new Set();
  private transitions: Map<State, Map<Event, State>> = new Map();

  addState<S extends string>(state: S extends State ? never : S): FiniteStateMachineBuilder<Event, State | S> {
    this.states.add(state as any);
    this.transitions.set(state as any, new Map());
    return this as FiniteStateMachineBuilder<Event, State | S>;
  }

  addTransition<
    E extends string,
    FromState extends State
  >(event: E, from: FromState, to: State): FiniteStateMachineBuilder<Event | E, State> {
    if (!this.states.has(from)) throw new Error(`State ${from} not defined`);
    if (!this.states.has(to)) throw new Error(`State ${to} not defined`);

    let events = this.transitions.get(from)!;
    events.set(event as any, to);
    return this as FiniteStateMachineBuilder<Event | E, State, Transitions & Map<FromState, Event>>;
  }

  build(initialState: State): FiniteStateMachine<Event, State> {
    if (!this.states.has(initialState)) throw new Error(`Initial state ${initialState} not defined`)

    const transitions = new Map<State, Map<Event, State>>()
    for (const [state, events] of this.transitions)
      transitions.set(state, new Map(events))

    return new FiniteStateMachine(transitions, initialState)
  }
}

class FiniteStateMachine<Event, State> {
  private transitions: Map<State, Map<Event, State>>
  private currentState: State

  constructor(
    transitions: Map<State, Map<Event, State>>,
    initialState: State,
  ) {
    this.transitions = transitions
    this.currentState = initialState
  }

  get state(): State {
    return this.currentState
  }

  nextState(event: Event): State | null {
    const events = this.transitions.get(this.currentState);
    if (!events) return null;

    const nextState = events.get(event)
    if (nextState === undefined) return null

    this.currentState = nextState
    return nextState
  }
}