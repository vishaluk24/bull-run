# Bull Run

Bull Run is a small, no-signup browser game inspired by hill-climb games. Instead of a hill, the road follows ten years of monthly NSE price history. Pick a market or stock, then drive the ups and downs.

## Run locally

### Requirements

- Node.js 18 or newer
- An internet connection for live Yahoo Finance data and Google Fonts

There are no npm package dependencies to install.

```bash
npm start
```

Open [http://localhost:3000](http://localhost:3000) in your browser. To use a different port:

**PowerShell**

```powershell
$env:PORT=3001
npm start
```

**macOS / Linux**

```bash
PORT=3001 npm start
```

## How to play

- Search by ticker or company name and select an NSE-listed equity; NIFTY 50 and NIFTY BANK are also available.
- Press **Start your engine**, then hold **↑** or **W** to accelerate.
- Use **← / →** or **A / D** to balance the car, and **↓** or **S** to brake.
- On a touchscreen, use the on-screen controls.
- Use the **− / +** controls in the race view to zoom the road, or **Ctrl + mouse wheel** over the canvas. Zoom changes only the view, not driving physics.
- Collect rupee milestones for points, use petrol pickups to keep the engine running, and grab market-surge boosts.
- Brake before red crash zones marked at the stock's biggest monthly falls; peacock-green arrows mark the biggest rises.
- Your score rewards coins, airtime, flips, and a faster finish. Best scores are saved in your browser separately for each ticker.

The car has gravity and two spring-suspended wheels, so it can leave the road at crests. Use left/right to rotate it while airborne; a roof or driver impact ends the ride.
The month and historical price beneath the truck follow its position on the chart.

## Market data

The app loads the NSE equity master CSV and offers its listed EQ, BE, and BZ securities (plus NIFTY 50 and NIFTY BANK) in the searchable ticker field. For a selected symbol, the server requests daily Yahoo Finance history and takes the last available close in each month, covering up to ten years. Requests stop at a three-calendar-day cutoff so the newest price is not today's data; weekends and exchange holidays can make the latest trading date older than that cutoff. Newly listed stocks naturally have less than ten years of history.

Both sources are free and need no API key: the stock list is the public NSE India CSV, and price history uses Yahoo Finance's unofficial chart endpoint. The app caches the NSE list and successful history responses in memory for up to 24 hours. Yahoo may not have history for every NSE symbol, and either source can change or impose limits. If a selected symbol has no usable history, the game displays a clearly marked demo road.

Prices are adjusted historical closes and can differ from other vendors. The market status shows the date of the latest available monthly point. Data is for gameplay context only, is intentionally delayed, and is not investment advice. The game does not submit trades or require an account. Best scores are kept in browser `localStorage`; they are not uploaded.

## Project files

- `server.js` — serves the app and proxies/caches chart requests.
- `index.html` — page structure and stock selector.
- `styles.css` — responsive visual design.
- `game.js` — canvas rendering, game physics, controls, and score saving.
- `package.json` — the `npm start` script.

For a public deployment, use a Node.js host that can run `server.js`. A static-only host will not provide the `/api/chart` route.
