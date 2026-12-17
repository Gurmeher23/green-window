# Green Window

**Live: https://gurmeher23.github.io/green-window/**

Finds the cheapest and the greenest hours to run a flexible load on the German grid, using today's and tomorrow's day-ahead prices plus the wind and solar forecast from SMARD (Bundesnetzagentur). Pick how long the load runs and how big it is, and it shows the best window, the renewable share in it, and what you save compared with simply starting now.

![Green Window screenshot](docs/screenshot.png)

## How it works

- Data comes straight from SMARD's public JSON (open CORS, CC BY 4.0), so the page is static: no backend, no keys.
  - `4169` day-ahead price DE-LU (EUR/MWh)
  - `5097` forecast generation wind + photovoltaics
  - `411` forecast load
- Renewable share per quarter hour = wind + PV forecast / load forecast, clamped to 0..1.
- A window of `hours x 4` quarter-hour slots slides over the selected day. Three picks:
  - **Cheapest**: lowest average price.
  - **Greenest**: highest average renewable share.
  - **Best of both**: lowest (normalised price minus normalised renewable share).
- Savings = cost of the chosen window versus a window starting right now (or the day's average price when looking at tomorrow), for the load size you set.
- Tomorrow appears automatically once the day-ahead auction publishes, around 13:00 CET.

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173/green-window/
npm test         # vitest, pure window logic
npm run build    # type-check + production build to dist/
```

## Stack

Vue 3, TypeScript, Vite, Vitest. The chart is hand-drawn SVG. No UI or charting libraries.

## Notes

- Built in about 30 minutes with Claude Code as a small exercise for an application.
- Prices are wholesale day-ahead prices. Real bills add grid fees, levies and taxes, so the absolute EUR numbers are indicative; the ranking of windows is what matters.
- Not affiliated with SMARD or the Bundesnetzagentur.
