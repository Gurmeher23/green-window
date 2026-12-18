<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { loadSlots } from "./smard";
import {
  SLOT_MS,
  balanced,
  cheapest,
  costEur,
  dayKey,
  fmtDay,
  fmtTime,
  greenest,
  windows,
  type Slot,
  type Window,
} from "./windows";

const slots = ref<Slot[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);
const hours = ref(3);
const kw = ref(500);
const day = ref("");

/** Days from today on with a usable price curve (the day-ahead for tomorrow appears around 13:00). */
const days = computed(() => {
  const byDay = new Map<string, Slot[]>();
  for (const s of slots.value) {
    const k = dayKey(s.t);
    const list = byDay.get(k);
    if (list) list.push(s);
    else byDay.set(k, [s]);
  }
  const today = dayKey(Date.now());
  return [...byDay.entries()]
    .filter(([k, v]) => k >= today && v.length >= 90)
    .map(([k, v]) => ({ key: k, label: fmtDay(v[0].t), slots: v }));
});

const daySlots = computed(() => days.value.find((d) => d.key === day.value)?.slots ?? []);
const ws = computed(() => windows(daySlots.value, hours.value * 4));
const cheap = computed(() => cheapest(ws.value));
const green = computed(() => greenest(ws.value));
const both = computed(() => balanced(ws.value));
const dayAvg = computed(() =>
  daySlots.value.length ? daySlots.value.reduce((a, s) => a + s.price, 0) / daySlots.value.length : 0,
);

/** What the load would cost if it simply started now (or, for another day, at the day's average price). */
const baseline = computed(() => {
  const now = Date.now();
  const idx = daySlots.value.findIndex((s) => s.t + SLOT_MS > now);
  const w = idx >= 0 ? ws.value.find((x) => x.startIdx === idx) : undefined;
  return w ? { label: "starting now", price: w.avgPrice } : { label: "the day average", price: dayAvg.value };
});

const saving = (w?: Window) =>
  w ? costEur(baseline.value.price, kw.value, hours.value) - costEur(w.avgPrice, kw.value, hours.value) : 0;
const savingText = (w?: Window) => {
  const s = saving(w);
  return s >= 0 ? `Saves ${eur(s)} EUR vs ${baseline.value.label}` : `Costs ${eur(-s)} EUR more than ${baseline.value.label}`;
};

onMounted(async () => {
  try {
    slots.value = await loadSlots();
    day.value = days.value[0]?.key ?? "";
    if (!day.value) error.value = "SMARD has no price curve for today yet.";
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    loading.value = false;
  }
});

// Chart geometry (SVG user units)
const W = 960;
const H = 260;
const PAD = { l: 48, r: 12, t: 12, b: 28 };
const pMax = computed(() => Math.max(1, ...daySlots.value.map((s) => s.price)));
const pMin = computed(() => Math.min(0, ...daySlots.value.map((s) => s.price)));
const n = computed(() => Math.max(96, daySlots.value.length));
const x = (i: number) => PAD.l + (i / n.value) * (W - PAD.l - PAD.r);
const y = (p: number) => PAD.t + (1 - (p - pMin.value) / (pMax.value - pMin.value || 1)) * (H - PAD.t - PAD.b);
const barW = computed(() => (W - PAD.l - PAD.r) / n.value - 1);
const box = (w?: Window) => (w ? { x: x(w.startIdx), width: x(w.startIdx + w.slots) - x(w.startIdx) } : null);
const cheapBox = computed(() => box(cheap.value));
const greenBox = computed(() => box(green.value));
const hourTicks = [0, 3, 6, 9, 12, 15, 18, 21];

const fill = (g: number | null) =>
  g == null ? "#9aa3ad" : `hsl(${Math.round(95 + 45 * g)} ${Math.round(10 + 80 * g)}% ${Math.round(70 - 30 * g)}%)`;
const eur = (v: number) => v.toLocaleString("en-GB", { maximumFractionDigits: 0 });
const pct = (g: number | null) => (g == null ? "n/a" : `${Math.round(g * 100)} %`);
const range = (w: Window) => `${fmtTime(w.start)} to ${fmtTime(w.end)}`;
</script>

<template>
  <main>
    <header>
      <h1>Green Window</h1>
      <p class="sub">
        When should a flexible load run on the German grid? Day-ahead prices and the wind + solar
        forecast from SMARD, scored per 15 minutes.
      </p>
    </header>

    <section class="controls" v-if="!loading && !error">
      <label>
        Day
        <select v-model="day">
          <option v-for="d in days" :key="d.key" :value="d.key">{{ d.label }}</option>
        </select>
      </label>
      <label>
        Load runs for
        <span class="inline"><input type="range" min="1" max="8" v-model.number="hours" /> <b>{{ hours }} h</b></span>
      </label>
      <label>
        Load size
        <span class="inline"><input type="number" min="1" step="50" v-model.number="kw" /> <b>kW</b></span>
      </label>
    </section>

    <p v-if="loading" class="note">Loading SMARD data...</p>
    <p v-else-if="error" class="note err">Could not load SMARD data: {{ error }}</p>

    <template v-else>
      <section class="cards">
        <article class="card cheap" v-if="cheap">
          <h2>Cheapest</h2>
          <p class="big">{{ range(cheap) }}</p>
          <p>{{ eur(cheap.avgPrice) }} EUR/MWh, {{ pct(cheap.avgGreen) }} renewable</p>
          <p class="save">{{ savingText(cheap) }} ({{ eur(costEur(cheap.avgPrice, kw, hours)) }} EUR for the run)</p>
        </article>
        <article class="card green" v-if="green">
          <h2>Greenest</h2>
          <p class="big">{{ range(green) }}</p>
          <p>{{ pct(green.avgGreen) }} renewable, {{ eur(green.avgPrice) }} EUR/MWh</p>
          <p class="save">{{ savingText(green) }}</p>
        </article>
        <article class="card both" v-if="both">
          <h2>Best of both</h2>
          <p class="big">{{ range(both) }}</p>
          <p>{{ eur(both.avgPrice) }} EUR/MWh, {{ pct(both.avgGreen) }} renewable</p>
          <p class="save">{{ savingText(both) }}</p>
        </article>
      </section>

      <svg class="chart" :viewBox="`0 0 ${W} ${H}`" role="img" aria-label="Day-ahead price per quarter hour, coloured by renewable share">
        <rect v-if="cheapBox" class="win cheap" :x="cheapBox.x" :y="PAD.t" :width="cheapBox.width" :height="H - PAD.t - PAD.b" />
        <rect v-if="greenBox" class="win green" :x="greenBox.x" :y="PAD.t" :width="greenBox.width" :height="H - PAD.t - PAD.b" />
        <rect
          v-for="(s, i) in daySlots"
          :key="s.t"
          :x="x(i)"
          :y="y(Math.max(s.price, 0))"
          :width="barW"
          :height="Math.abs(y(s.price) - y(0))"
          :fill="fill(s.green)"
        >
          <title>{{ fmtTime(s.t) }}: {{ eur(s.price) }} EUR/MWh, {{ pct(s.green) }} renewable</title>
        </rect>
        <g class="axis">
          <line :x1="PAD.l" :x2="W - PAD.r" :y1="y(0)" :y2="y(0)" />
          <text v-for="h in hourTicks" :key="h" :x="x(h * 4)" :y="H - 8">{{ h }}:00</text>
          <text :x="4" :y="y(pMax) + 4">{{ eur(pMax) }}</text>
          <text :x="4" :y="y(0) + 4">0</text>
          <text :x="4" :y="PAD.t + 4" transform="translate(0,-2)"></text>
        </g>
      </svg>
      <p class="legend">
        <span><i :style="{ background: fill(0.1) }"></i>low renewable share</span>
        <span><i :style="{ background: fill(0.9) }"></i>high renewable share</span>
        <span><i style="background: none; border: 2px solid var(--cheap)"></i>cheapest window</span>
        <span><i style="background: none; border: 2px dashed var(--green)"></i>greenest window</span>
      </p>
      <p class="note">
        Day average {{ eur(dayAvg) }} EUR/MWh. Savings compare the window with {{ baseline.label }}
        for a {{ kw }} kW load running {{ hours }} h. Tomorrow appears once the day-ahead auction publishes (around 13:00).
      </p>
    </template>

    <footer>
      Data: <a href="https://www.smard.de" target="_blank" rel="noopener">SMARD.de</a> (Bundesnetzagentur), CC BY 4.0.
      Price is the DE-LU day-ahead price. Renewable share is the wind + photovoltaic generation forecast divided by the load forecast.
      Source on <a href="https://github.com/Gurmeher23/green-window" target="_blank" rel="noopener">GitHub</a>.
    </footer>
  </main>
</template>
