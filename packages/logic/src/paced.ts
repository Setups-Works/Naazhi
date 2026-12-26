/**
 * Shows a stream at a pace people (and React) can follow: `show` runs at most once per `ms`, always with the newest value. A fast model
 * sends hundreds of pieces a second, and drawing each one stalls the page. `end` drops what is still waiting: the caller has moved on.
 */
export function paced<T>(show: (value: T) => void, ms = 50): { push: (value: T) => void; end: () => void } {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let waiting: { value: T } | null = null;
  const tick = () => {
    timer = null;
    if (!waiting) return;
    const { value } = waiting;
    waiting = null;
    show(value);
    timer = setTimeout(tick, ms);
  };
  return {
    push: (value) => {
      waiting = { value };
      if (!timer) tick();
    },
    end: () => {
      if (timer) clearTimeout(timer);
      timer = null;
      waiting = null;
    },
  };
}
