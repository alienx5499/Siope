// A replay keeps a real past event's duration and evidence, with its window moved to start now.
import type { ShutdownRecord } from "./tracker";

export const REPLAY_LEAD_SECS = 30;

export function replayWindow(record: ShutdownRecord, now: number): { start: number; end: number } {
  const start = now + REPLAY_LEAD_SECS;
  return { start, end: start + (record.end - record.start) };
}
