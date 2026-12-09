/**
 * Runtime proof for debounce semantics used by all queue*Sync helpers.
 */
const slots = new Map();

function getSlot(key) {
  let s = slots.get(key);
  if (!s) {
    s = { timer: undefined, inFlight: undefined };
    slots.set(key, s);
  }
  return s;
}

function queueDebouncedSync(key, run, delayMs = 700) {
  const slot = getSlot(key);
  if (slot.timer !== undefined) clearTimeout(slot.timer);
  slot.timer = setTimeout(() => {
    slot.timer = undefined;
    const task = run().catch(() => undefined);
    slot.inFlight = task;
    void task.finally(() => {
      if (slot.inFlight === task) slot.inFlight = undefined;
    });
  }, delayMs);
}

async function flushDebouncedSync(key) {
  const slot = slots.get(key);
  if (!slot) return;
  if (slot.timer !== undefined) {
    clearTimeout(slot.timer);
    slot.timer = undefined;
  }
  if (slot.inFlight) await slot.inFlight.catch(() => undefined);
}

let ran = 0;
queueDebouncedSync(
  "t1",
  async () => {
    ran += 1;
  },
  40
);
queueDebouncedSync(
  "t1",
  async () => {
    ran += 1;
  },
  40
);
await new Promise((r) => setTimeout(r, 80));
await flushDebouncedSync("t1");
if (ran !== 1) {
  console.error("FAIL coalesce", ran);
  process.exit(1);
}

let pendingLost = 0;
queueDebouncedSync(
  "t2",
  async () => {
    pendingLost += 1;
  },
  200
);
await flushDebouncedSync("t2");
if (pendingLost !== 0) {
  console.error("FAIL flush must not auto-run pending timer", pendingLost);
  process.exit(1);
}

console.log("OK debounce coalesce + flush-clears-timer-without-run");
