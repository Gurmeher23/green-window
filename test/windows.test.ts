import { describe, expect, it } from "vitest";
import { SLOT_MS, balanced, cheapest, costEur, dayKey, greenest, windows, type Slot } from "../src/windows";

const T0 = Date.UTC(2026, 11, 18, 0, 0);
const mk = (prices: number[], greens?: (number | null)[]): Slot[] =>
  prices.map((p, i) => ({ t: T0 + i * SLOT_MS, price: p, green: greens ? greens[i] : null }));

describe("windows", () => {
  it("produces every contiguous run and averages it", () => {
    const ws = windows(mk([10, 20, 30, 40]), 2);
    expect(ws.map((w) => w.avgPrice)).toEqual([15, 25, 35]);
    expect(ws[0].start).toBe(T0);
    expect(ws[0].end).toBe(T0 + 2 * SLOT_MS);
  });

  it("skips runs with a gap in the data", () => {
    const s = mk([10, 20, 30, 40]);
    s[2].t += SLOT_MS; // hole between index 1 and 2
    s[3].t += SLOT_MS;
    const ws = windows(s, 2);
    expect(ws.map((w) => w.startIdx)).toEqual([0, 2]);
  });

  it("returns nothing when the window is longer than the data", () => {
    expect(windows(mk([1, 2]), 3)).toEqual([]);
  });

  it("averages green only over known values", () => {
    const [w] = windows(mk([1, 1], [0.5, null]), 2);
    expect(w.avgGreen).toBe(0.5);
  });
});

describe("picking", () => {
  const ws = windows(mk([50, 10, 10, 90, 90, 40], [0.2, 0.3, 0.3, 0.9, 0.9, 0.5]), 2);

  it("cheapest takes the lowest average price", () => {
    expect(cheapest(ws)?.startIdx).toBe(1);
  });

  it("greenest takes the highest average share", () => {
    expect(greenest(ws)?.startIdx).toBe(3);
  });

  it("balanced prefers a window that is good on both axes", () => {
    const mixed = windows(mk([10, 10, 60, 60, 30, 30], [0.1, 0.1, 0.9, 0.9, 0.8, 0.8]), 2);
    expect(balanced(mixed)?.startIdx).toBe(4);
  });

  it("balanced falls back to cheapest without any green data", () => {
    const noGreen = windows(mk([5, 9, 1, 7]), 1);
    expect(balanced(noGreen)?.startIdx).toBe(2);
  });
});

describe("costEur", () => {
  it("converts EUR/MWh and kW hours to EUR", () => {
    expect(costEur(100, 500, 3)).toBe(150);
  });
});

describe("dayKey", () => {
  it("groups by the Berlin calendar day", () => {
    expect(dayKey(Date.UTC(2026, 11, 17, 23, 30))).toBe("2026-12-18");
    expect(dayKey(Date.UTC(2026, 11, 18, 22, 59))).toBe("2026-12-18");
    expect(dayKey(Date.UTC(2026, 11, 18, 23, 0))).toBe("2026-12-19");
  });
});
