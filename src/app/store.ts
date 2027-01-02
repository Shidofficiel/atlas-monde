export type Store<State> = {
  get: () => State;
  /** Fusionne le patch ; les abonnés ne sont prévenus que si une valeur change. */
  set: (patch: Partial<State>) => void;
  /** Renvoie la fonction de désabonnement. */
  subscribe: (listener: (state: State) => void) => () => void;
};

export function createStore<State extends object>(
  initial: State,
): Store<State> {
  let state = initial;
  const listeners = new Set<(state: State) => void>();

  const changes = (patch: Partial<State>): boolean =>
    (Object.keys(patch) as (keyof State)[]).some(
      (key) => !Object.is(state[key], patch[key]),
    );

  return {
    get: () => state,
    set(patch) {
      if (!changes(patch)) return;
      state = { ...state, ...patch };
      for (const listener of listeners) listener(state);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
