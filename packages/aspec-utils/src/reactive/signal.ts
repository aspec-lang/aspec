type Subscriber = () => void;

let currentSubscriber: Subscriber | null = null;
let batchDepth = 0;
const pendingEffects = new Set<Subscriber>();

function scheduleEffect(sub: Subscriber): void {
  if (batchDepth > 0) {
    pendingEffects.add(sub);
  } else {
    sub();
  }
}

export interface ReadonlySignal<T> {
  get(): T;
}

export interface WritableSignal<T> extends ReadonlySignal<T> {
  set(value: T): void;
  update(fn: (prev: T) => T): void;
}

export function signal<T>(initialValue: T): WritableSignal<T> {
  let value = initialValue;
  const subscribers = new Set<Subscriber>();

  return {
    get(): T {
      if (currentSubscriber) {
        subscribers.add(currentSubscriber);
      }
      return value;
    },
    set(nextValue: T): void {
      if (Object.is(value, nextValue)) {
        return;
      }
      value = nextValue;
      // Copie pour éviter les mutations pendant l'itération
      for (const sub of [...subscribers]) {
        scheduleEffect(sub);
      }
    },
    update(fn: (prev: T) => T): void {
      this.set(fn(value));
    },
  };
}

export function computed<T>(compute: () => T): ReadonlySignal<T> {
  let cachedValue: T;
  let dirty = true;
  const subscribers = new Set<Subscriber>();

  const invalidate = () => {
    if (!dirty) {
      dirty = true;
      for (const sub of [...subscribers]) {
        scheduleEffect(sub);
      }
    }
  };

  return {
    get(): T {
      if (currentSubscriber) {
        subscribers.add(currentSubscriber);
      }
      if (dirty) {
        const prevSubscriber = currentSubscriber;
        currentSubscriber = invalidate;
        try {
          cachedValue = compute();
          dirty = false;
        } finally {
          currentSubscriber = prevSubscriber;
        }
      }
      return cachedValue;
    },
  };
}

export function effect(fn: () => void): () => void {
  let active = true;

  const run = () => {
    if (!active) return;
    const prevSubscriber = currentSubscriber;
    currentSubscriber = run;
    try {
      fn();
    } finally {
      currentSubscriber = prevSubscriber;
    }
  };

  run();

  return () => {
    active = false;
  };
}

export function batch(fn: () => void): void {
  batchDepth++;
  try {
    fn();
  } finally {
    batchDepth--;
    if (batchDepth === 0) {
      const effectsToRun = [...pendingEffects];
      pendingEffects.clear();
      for (const eff of effectsToRun) {
        eff();
      }
    }
  }
}
