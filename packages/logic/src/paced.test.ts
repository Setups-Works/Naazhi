import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { paced } from "./paced";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("shows the first piece at once, then only the newest one per beat", () => {
  const seen: number[] = [];
  const p = paced<number>((n) => seen.push(n), 50);
  for (let i = 1; i <= 100; i++) p.push(i);
  expect(seen).toEqual([1]);
  vi.advanceTimersByTime(50);
  expect(seen).toEqual([1, 100]);
  vi.advanceTimersByTime(500);
  p.push(101);
  expect(seen).toEqual([1, 100, 101]);
});

it("shows nothing after the end", () => {
  const seen: number[] = [];
  const p = paced<number>((n) => seen.push(n), 50);
  p.push(1);
  p.push(2);
  p.end();
  vi.advanceTimersByTime(500);
  expect(seen).toEqual([1]);
});
