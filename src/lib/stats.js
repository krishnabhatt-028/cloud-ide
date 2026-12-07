import { get, set } from 'idb-keyval';

const KEY = 'stats';
const monthKey = () => new Date().toISOString().slice(0, 7); // e.g. 2026-12

export async function getStats() {
  const s = (await get(KEY)) ?? {};
  // new month = counters start again from zero
  return s.month === monthKey() ? s : { month: monthKey(), executions: 0, codingMs: 0 };
}

async function update(fn) {
  await set(KEY, fn(await getStats()));
}

export const bumpExecutions = () => update((s) => ({ ...s, executions: s.executions + 1 }));
export const addCodingTime = (ms) => update((s) => ({ ...s, codingMs: s.codingMs + ms }));