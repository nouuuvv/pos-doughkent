export interface IdleTimerController {
  start: () => void;
  activity: () => void;
  setPaused: (paused: boolean) => void;
  stop: () => void;
}

/** Pure idle-lock timer controller (framework-free for easy node:test fake-timer testing). */
export function createIdleTimer(options: {
  timeoutMs: number;
  onTimeout: () => void;
  setTimeoutFn?: typeof setTimeout;
  clearTimeoutFn?: typeof clearTimeout;
}): IdleTimerController {
  const schedule = options.setTimeoutFn ?? setTimeout;
  const cancel = options.clearTimeoutFn ?? clearTimeout;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let paused = false;
  let stopped = false;

  const clear = () => {
    if (timer !== null) {
      cancel(timer);
      timer = null;
    }
  };

  const arm = () => {
    clear();
    if (stopped || paused || options.timeoutMs <= 0) return;
    timer = schedule(() => {
      timer = null;
      if (!stopped && !paused) options.onTimeout();
    }, options.timeoutMs);
  };

  return {
    start() {
      stopped = false;
      arm();
    },
    activity() {
      if (!stopped && !paused) arm();
    },
    setPaused(nextPaused: boolean) {
      paused = nextPaused;
      if (paused) clear();
      else arm();
    },
    stop() {
      stopped = true;
      clear();
    },
  };
}
