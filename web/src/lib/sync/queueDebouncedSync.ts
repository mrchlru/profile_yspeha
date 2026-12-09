import { screeningClientLog } from "@/lib/logging/screeningClientLog";

type DebouncedSyncSlot = {
  timer: ReturnType<typeof setTimeout> | undefined;
  inFlight: Promise<void> | undefined;
};

const _slots = new Map<string, DebouncedSyncSlot>();

function _getSlot(key: string): DebouncedSyncSlot {
  const existing = _slots.get(key);
  if (existing) {
    return existing;
  }
  const created: DebouncedSyncSlot = { timer: undefined, inFlight: undefined };
  _slots.set(key, created);
  return created;
}

/**
 * Ставит фоновый sync с debounce. Ошибки глотаются (лог), UI не блокируется.
 */
export function queueDebouncedSync(
  key: string,
  run: () => Promise<void>,
  delayMs: number = 700
): void {
  const slot = _getSlot(key);
  if (slot.timer !== undefined) {
    clearTimeout(slot.timer);
  }
  slot.timer = setTimeout(() => {
    slot.timer = undefined;
    const task = run().catch(() => {
      screeningClientLog("background_sync_failed", { key });
    });
    slot.inFlight = task;
    void task.finally(() => {
      if (slot.inFlight === task) {
        slot.inFlight = undefined;
      }
    });
  }, delayMs);
}

/**
 * Сбрасывает таймер debounce и дожидается текущего in-flight sync.
 * Не запускает sync сам — вызывающий код должен вызвать sync*Now после flush.
 */
export async function flushDebouncedSync(key: string): Promise<void> {
  const slot = _slots.get(key);
  if (!slot) {
    return;
  }
  if (slot.timer !== undefined) {
    clearTimeout(slot.timer);
    slot.timer = undefined;
  }
  if (slot.inFlight) {
    await slot.inFlight.catch(() => undefined);
  }
}
