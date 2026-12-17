/** Pure helpers: slide a window over quarter-hour slots and pick the best one. */

export const SLOT_MS = 15 * 60 * 1000;

export interface Slot {
  /** slot start, unix ms */
  t: number;
  /** day-ahead price in EUR/MWh */
  price: number;
  /** forecast renewable share of load, 0..1; null when the forecast is missing */
  green: number | null;
}

export interface Window {
  start: number;
  /** exclusive end, unix ms */
  end: number;
  startIdx: number;
  slots: number;
  avgPrice: number;
  avgGreen: number | null;
}

/** Every contiguous run of `n` slots. Runs with a gap in the data are skipped. */
export function windows(slots: Slot[], n: number): Window[] {
  const out: Window[] = [];
  if (n < 1 || slots.length < n) return out;
  for (let i = 0; i + n <= slots.length; i++) {
    let contiguous = true;
    for (let j = 1; j < n; j++) {
      if (slots[i + j].t - slots[i + j - 1].t !== SLOT_MS) {
        contiguous = false;
        break;
      }
    }
    if (!contiguous) continue;
    let price = 0;
    let green = 0;
    let greenCount = 0;
    for (let j = 0; j < n; j++) {
      const s = slots[i + j];
      price += s.price;
      if (s.green != null) {
        green += s.green;
        greenCount++;
      }
    }
    out.push({
      start: slots[i].t,
      end: slots[i + n - 1].t + SLOT_MS,
      startIdx: i,
      slots: n,
      avgPrice: price / n,
      avgGreen: greenCount ? green / greenCount : null,
    });
  }
  return out;
}

export function cheapest(ws: Window[]): Window | undefined {
  let best: Window | undefined;
  for (const w of ws) if (!best || w.avgPrice < best.avgPrice) best = w;
  return best;
}

export function greenest(ws: Window[]): Window | undefined {
  let best: Window | undefined;
  for (const w of ws) {
    if (w.avgGreen == null) continue;
    if (!best || w.avgGreen > (best.avgGreen ?? -1)) best = w;
  }
  return best;
}

/** Lowest normalised price minus normalised renewable share: good on both axes. */
export function balanced(ws: Window[]): Window | undefined {
  const scored = ws.filter((w) => w.avgGreen != null);
  if (!scored.length) return cheapest(ws);
  const prices = scored.map((w) => w.avgPrice);
  const greens = scored.map((w) => w.avgGreen as number);
  const pMin = Math.min(...prices);
  const pMax = Math.max(...prices);
  const gMin = Math.min(...greens);
  const gMax = Math.max(...greens);
  let best: Window | undefined;
  let bestScore = Infinity;
  for (const w of scored) {
    const p = (w.avgPrice - pMin) / (pMax - pMin || 1);
    const g = ((w.avgGreen as number) - gMin) / (gMax - gMin || 1);
    const score = p - g;
    if (score < bestScore) {
      bestScore = score;
      best = w;
    }
  }
  return best;
}

/** Energy cost in EUR for running `kw` for `hours` at `priceEurMwh`. */
export function costEur(priceEurMwh: number, kw: number, hours: number): number {
  return (priceEurMwh * kw * hours) / 1000;
}

const TZ = "Europe/Berlin";

/** Calendar day in Berlin as YYYY-MM-DD, so slots group by local day. */
export function dayKey(t: number, timeZone = TZ): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(t));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function fmtTime(t: number, timeZone = TZ): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(t));
}

export function fmtDay(t: number, timeZone = TZ): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", day: "numeric", month: "short" }).format(new Date(t));
}
