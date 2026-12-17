/**
 * SMARD (Bundesnetzagentur) publishes German market data as static JSON with open CORS,
 * one file per week and filter. Values are MWh per quarter hour; prices are EUR/MWh.
 * Data licence: CC BY 4.0, https://www.smard.de
 */
import type { Slot } from "./windows";

const BASE = "https://www.smard.de/app/chart_data";

export const FILTER = {
  /** Day-ahead wholesale price, DE-LU */
  price: 4169,
  /** Forecast generation, wind + photovoltaics */
  windPv: 5097,
  /** Forecast load (grid consumption) */
  load: 411,
} as const;

type Series = [number, number | null][];

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return (await res.json()) as T;
}

/** Start timestamps of the latest `n` weekly files for a filter. */
export async function latestWeeks(filter: number, n: number): Promise<number[]> {
  const { timestamps } = await getJson<{ timestamps: number[] }>(`${BASE}/${filter}/DE/index_quarterhour.json`);
  return timestamps.slice(-n);
}

/** Quarter-hour series for the latest weeks, keyed by unix ms. Nulls (future) are dropped. */
export async function series(filter: number, weeks = 2): Promise<Map<number, number>> {
  const stamps = await latestWeeks(filter, weeks);
  const files = await Promise.all(
    stamps.map((t) => getJson<{ series: Series }>(`${BASE}/${filter}/DE/${filter}_DE_quarterhour_${t}.json`)),
  );
  const out = new Map<number, number>();
  for (const f of files) for (const [t, v] of f.series) if (v != null) out.set(t, v);
  return out;
}

/** Price slots joined with the renewable-share forecast (wind + PV divided by load, clamped to 0..1). */
export async function loadSlots(): Promise<Slot[]> {
  const [price, windPv, load] = await Promise.all([series(FILTER.price), series(FILTER.windPv), series(FILTER.load)]);
  return [...price.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([t, p]) => {
      const w = windPv.get(t);
      const l = load.get(t);
      const green = w != null && l ? Math.min(1, Math.max(0, w / l)) : null;
      return { t, price: p, green };
    });
}
