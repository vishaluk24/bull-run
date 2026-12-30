(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const ticker = document.getElementById("ticker");
  const tickerOptions = document.getElementById("ticker-options");
  const marketStatusText = document.getElementById("market-status-text");
  const companyNameLabel = document.getElementById("company-name");
  const loading = document.getElementById("loading");
  const message = document.getElementById("game-message");
  const startButton = document.getElementById("start-button");
  const priceLabel = document.getElementById("current-price");
  const changeLabel = document.getElementById("price-change");
  const distanceLabel = document.getElementById("distance");
  const coinsLabel = document.getElementById("coins");
  const scoreLabel = document.getElementById("score");
  const bestLabel = document.getElementById("best-score");
  const fuelLevel = document.getElementById("fuel-level");
  const fuelFill = document.getElementById("fuel-fill");
  const timelineFill = document.getElementById("timeline-fill");
  const timelineMarker = document.getElementById("timeline-marker");
  const journeyProgress = document.getElementById("journey-progress");
  const journeyTitle = document.getElementById("journey-title");
  const chartRange = document.getElementById("chart-range");
  const toast = document.getElementById("toast");
  const zoomOutButton = document.getElementById("zoom-out");
  const zoomInButton = document.getElementById("zoom-in");
  const zoomResetButton = document.getElementById("zoom-reset");
  const keys = new Set();
  const touchControls = new Set();
  let chartRequestId = 0;
  const vehicleNames = new Map([
    ["^NSEI", "NIFTY 50"],
    ["^NSEBANK", "NIFTY BANK"],
    ["RELIANCE.NS", "Reliance Industries Limited"],
    ["TCS.NS", "Tata Consultancy Services Limited"],
    ["INFY.NS", "Infosys Limited"],
    ["HDFCBANK.NS", "HDFC Bank Limited"],
    ["ICICIBANK.NS", "ICICI Bank Limited"]
  ]);
  const CONFIG = Object.freeze({
    FIXED_STEP: 1 / 120,
    MAX_FRAME_DELTA: 0.1,
    GRAVITY: 1250,
    ENGINE_ACCELERATION: 780,
    BRAKE_ACCELERATION: 1250,
    HILL_ACCELERATION_LIMIT: 520,
    MAX_SPEED: 320,
    ROLLING_RESISTANCE: 0.72,
    AIR_RESISTANCE: 0.22,
    TERRAIN_POINT_SPACING: 86,
    SLOPE_SAMPLE_DISTANCE: 5,
    GROUND_HEIGHT_FRACTION: 0.69,
    TERRAIN_HEIGHT_FRACTION: 0.39,
    TERRAIN_BASE_HEIGHT: 32,
    TERRAIN_WAVE_PRIMARY_FREQUENCY: 2.3,
    TERRAIN_WAVE_PRIMARY_AMPLITUDE: 0.035,
    TERRAIN_WAVE_SECONDARY_FREQUENCY: 0.79,
    TERRAIN_WAVE_SECONDARY_AMPLITUDE: 0.026,
    WHEELBASE: 36,
    WHEEL_RADIUS: 10,
    WHEEL_ANCHOR_Y: 7,
    SUSPENSION_REST_LENGTH: 8,
    SUSPENSION_STIFFNESS: 1500,
    SUSPENSION_DAMPING: 82,
    MAX_SUSPENSION_COMPRESSION: 14,
    MAX_SUSPENSION_FORCE: 2600,
    BODY_INERTIA: 5000,
    AIR_ROTATION_ACCELERATION: 7.5,
    ANGULAR_DAMPING: 2.8,
    CAMERA_FRACTION: 0.32,
    DISTANCE_SCALE: 34,
    MAX_FUEL: 100,
    FUEL_DRAIN_PER_SECOND: 3,
    FUEL_PICKUP_AMOUNT: 34,
    FUEL_PICKUP_INTERVAL_MONTHS: 12,
    FUEL_PICKUP_RADIUS: 25,
    COIN_PICKUP_RADIUS: 27,
    CRASH_ZONE_COUNT: 3,
    CRASH_ZONE_HALF_WIDTH: 38,
    CRASH_ZONE_WARNING_DISTANCE: 360,
    CRASH_ZONE_SAFE_SPEED: 205,
    BOOST_COUNT: 3,
    BOOST_PICKUP_RADIUS: 30,
    BOOST_DURATION: 2.5,
    BOOST_SPEED_BONUS: 100,
    BOOST_ENGINE_MULTIPLIER: 1.6,
    COIN_SCORE: 100,
    AIRTIME_SCORE_PER_SECOND: 80,
    FLIP_SCORE: 350,
    FINISH_SCORE_BONUS: 1600,
    FINISH_SCORE_TIME_PENALTY: 20,
    MIN_ZOOM: 0.6,
    MAX_ZOOM: 1.6,
    ZOOM_STEP: 0.1,
    CRASH_POINTS: [[-60, -23], [28, -35], [40, -30]]
  });
  const ART = Object.freeze({
    PAPER: "#efe2c4",
    PAPER_LIGHT: "#f7edda",
    INK: "#1b211c",
    MARIGOLD: "#df8d1d",
    RED: "#b6382d",
    PEACOCK: "#17685c",
    PEACOCK_LIGHT: "#7f9d83",
    FIELD: "#b9ad79",
    LEAF: "#5a7a48",
    SKIN: "#d68d56"
  });
  const game = {
    points: [], pointLabels: [], currency: "INR", heights: [], coins: [],
    fuelPickups: [], crashZones: [], boosts: [], x: 0, y: 0, velocityX: 0,
    velocityY: 0, angle: 0, angularVelocity: 0, airborne: false,
    accumulator: 0, coinCount: 0, score: 0, bestScore: 0, fuel: CONFIG.MAX_FUEL,
    airtime: 0, flips: 0, airRotation: 0, countedAirTurns: 0,
    elapsed: 0, boostTimer: 0, finished: false, distance: 0, running: false,
    symbol: "^NSEI", lastWarningZone: -1,
    crashed: false, lastFrame: 0, cameraX: 0, width: 0, height: 0,
    scale: 1, zoom: 1, groundY: 0, toastTimer: 0, lastCoin: -1
  };

  function showToast(text) {
    toast.textContent = text;
    toast.classList.add("visible");
    clearTimeout(game.toastTimer);
    game.toastTimer = setTimeout(() => toast.classList.remove("visible"), 1900);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const oldRoadY = game.points.length ? terrainY(game.x) : null;
    const heightAboveRoad = oldRoadY === null ? 0 : game.y - oldRoadY;
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    game.width = rect.width;
    game.height = rect.height;
    game.scale = rect.width / 900;
    game.groundY = rect.height * CONFIG.GROUND_HEIGHT_FRACTION;
    if (game.points.length) resizeHistory(game.points);
    if (oldRoadY !== null) game.y = terrainY(game.x) + heightAboveRoad;
    game.cameraX = game.x - game.width * CONFIG.CAMERA_FRACTION;
    if (!game.running) draw();
  }

  function worldToScreenX(worldX) {
    return worldX - game.cameraX;
  }

  function visibleWorldBounds(width, padding = 0) {
    const anchorX = width * CONFIG.CAMERA_FRACTION;
    const inverseZoom = 1 / game.zoom;
    return {
      left: game.cameraX + anchorX * (1 - inverseZoom) - padding * inverseZoom,
      right: game.cameraX + anchorX + (width - anchorX) * inverseZoom + padding * inverseZoom
    };
  }

  function setZoom(value) {
    game.zoom = Math.max(
      CONFIG.MIN_ZOOM,
      Math.min(CONFIG.MAX_ZOOM, Math.round(value * 100) / 100)
    );
    const isDefault = game.zoom === 1;
    const zoomPercent = Math.round(game.zoom * 100);
    zoomResetButton.textContent = `${zoomPercent}%`;
    zoomResetButton.setAttribute("aria-label", `Reset zoom; current zoom ${zoomPercent} percent`);
    zoomResetButton.disabled = isDefault;
    zoomOutButton.disabled = game.zoom === CONFIG.MIN_ZOOM;
    zoomInButton.disabled = game.zoom === CONFIG.MAX_ZOOM;
    draw();
  }

  function terrainY(worldX) {
    const heights = game.heights;
    if (!heights.length) return game.groundY;
    const index = Math.max(
      0,
      Math.min(heights.length - 1, worldX / CONFIG.TERRAIN_POINT_SPACING)
    );
    const left = Math.floor(index);
    const right = Math.min(left + 1, heights.length - 1);
    const fraction = index - left;
    return game.groundY - (heights[left] + (heights[right] - heights[left]) * fraction);
  }

  function slopeAt(worldX) {
    return terrainY(worldX + CONFIG.SLOPE_SAMPLE_DISTANCE)
      - terrainY(worldX - CONFIG.SLOPE_SAMPLE_DISTANCE);
  }

  function resetVehicle() {
    game.x = 0;
    game.velocityX = 0;
    game.velocityY = 0;
    game.angularVelocity = 0;
    game.angle = Math.atan(slopeAt(game.x) / (2 * CONFIG.SLOPE_SAMPLE_DISTANCE));
    const roadMidpoint = (terrainY(-CONFIG.WHEELBASE) + terrainY(CONFIG.WHEELBASE)) / 2;
    game.y = roadMidpoint - CONFIG.WHEEL_RADIUS
      - (CONFIG.WHEEL_ANCHOR_Y + CONFIG.SUSPENSION_REST_LENGTH) * Math.cos(game.angle);
    game.airborne = false;
    game.accumulator = 0;
    game.cameraX = game.x - game.width * CONFIG.CAMERA_FRACTION;
  }

  function wheelStates() {
    const sine = Math.sin(game.angle);
    const cosine = Math.cos(game.angle);
    return [-1, 1].map((side) => {
      const localX = side * CONFIG.WHEELBASE;
      const anchorX = game.x + cosine * localX - sine * CONFIG.WHEEL_ANCHOR_Y;
      const anchorY = game.y + sine * localX + cosine * CONFIG.WHEEL_ANCHOR_Y;
      const freeY = anchorY + CONFIG.SUSPENSION_REST_LENGTH;
      const groundY = terrainY(anchorX) - CONFIG.WHEEL_RADIUS;
      return {
        side,
        x: anchorX,
        y: Math.min(freeY, groundY),
        compression: Math.min(
          CONFIG.MAX_SUSPENSION_COMPRESSION,
          Math.max(0, freeY - groundY)
        )
      };
    });
  }

  function bodyPoint(localX, localY) {
    const sine = Math.sin(game.angle);
    const cosine = Math.cos(game.angle);
    return {
      x: game.x + cosine * localX - sine * localY,
      y: game.y + sine * localX + cosine * localY
    };
  }

  function roofHitsRoad() {
    return CONFIG.CRASH_POINTS.some(([localX, localY]) => {
      const point = bodyPoint(localX, localY);
      return point.y >= terrainY(point.x);
    });
  }

  function resizeHistory(points) {
    const values = points.map((point) => point.close);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const spread = max - min || 1;
    const usable = game.height * CONFIG.TERRAIN_HEIGHT_FRACTION;
    game.heights = values.map((value, index) => {
      const trend = (value - min) / spread;
      const wave = Math.sin(index * CONFIG.TERRAIN_WAVE_PRIMARY_FREQUENCY)
        * CONFIG.TERRAIN_WAVE_PRIMARY_AMPLITUDE
        + Math.cos(index * CONFIG.TERRAIN_WAVE_SECONDARY_FREQUENCY)
        * CONFIG.TERRAIN_WAVE_SECONDARY_AMPLITUDE;
      return CONFIG.TERRAIN_BASE_HEIGHT + Math.max(0, Math.min(1, trend + wave)) * usable;
    });
  }

  function createCoins(points) {
    game.coins = Array.from({ length: Math.max(1, Math.floor(points.length / 5)) }, (_, index) => {
      const x = (index + 1) * (
        points.length * CONFIG.TERRAIN_POINT_SPACING / (Math.floor(points.length / 5) + 1)
      );
      return { x, collected: false };
    });
  }

  function createMarketEvents(points) {
    const changes = points.slice(1).map((point, index) => ({
      index: index + 1,
      change: (point.close - points[index].close) / points[index].close
    }));
    game.crashZones = changes
      .filter((entry) => entry.change < 0 && entry.index > 2 && entry.index < points.length - 2)
      .sort((a, b) => a.change - b.change)
      .slice(0, CONFIG.CRASH_ZONE_COUNT)
      .map((entry) => ({
        x: entry.index * CONFIG.TERRAIN_POINT_SPACING,
        change: entry.change
      }))
      .sort((a, b) => a.x - b.x);
    game.boosts = changes
      .filter((entry) => entry.change > 0 && entry.index > 2 && entry.index < points.length - 2)
      .sort((a, b) => b.change - a.change)
      .slice(0, CONFIG.BOOST_COUNT)
      .map((entry) => ({
        x: entry.index * CONFIG.TERRAIN_POINT_SPACING,
        change: entry.change,
        collected: false
      }));

    const pickupCount = Math.max(
      4,
      Math.floor((points.length - 1) / CONFIG.FUEL_PICKUP_INTERVAL_MONTHS)
    );
    const routeLength = (points.length - 1) * CONFIG.TERRAIN_POINT_SPACING;
    game.fuelPickups = Array.from({ length: pickupCount }, (_, index) => ({
      x: (index + 1) * routeLength / (pickupCount + 1),
      collected: false
    }));
  }

  function resetRun() {
    resetVehicle();
    game.coinCount = 0;
    game.score = 0;
    game.fuel = CONFIG.MAX_FUEL;
    game.airtime = 0;
    game.flips = 0;
    game.airRotation = 0;
    game.countedAirTurns = 0;
    game.elapsed = 0;
    game.boostTimer = 0;
    game.finished = false;
    game.lastWarningZone = -1;
    game.distance = 0;
    game.crashed = false;
    game.coins.forEach((coin) => { coin.collected = false; });
    game.fuelPickups.forEach((pickup) => { pickup.collected = false; });
    game.boosts.forEach((boost) => { boost.collected = false; });
    distanceLabel.innerHTML = '0<span> km</span>';
    coinsLabel.innerHTML = '0<span> ✦</span>';
    scoreLabel.innerHTML = '0<span> pts</span>';
    timelineFill.style.width = "0%";
    timelineMarker.style.left = "0%";
    journeyProgress.textContent = "0% COMPLETE";
    updateFuelMeter();
  }

  function updateFuelMeter() {
    const percent = Math.max(0, Math.min(100, game.fuel / CONFIG.MAX_FUEL * 100));
    fuelLevel.textContent = `${Math.ceil(percent)}%`;
    fuelFill.style.width = `${percent}%`;
    fuelFill.classList.toggle("low", percent <= 25);
  }

  function updateScore() {
    const timeBonus = game.finished
      ? Math.max(0, CONFIG.FINISH_SCORE_BONUS - game.elapsed * CONFIG.FINISH_SCORE_TIME_PENALTY)
      : 0;
    game.score = game.coinCount * CONFIG.COIN_SCORE
      + Math.floor(game.airtime * CONFIG.AIRTIME_SCORE_PER_SECOND)
      + game.flips * CONFIG.FLIP_SCORE
      + Math.floor(timeBonus);
    scoreLabel.innerHTML = `${game.score.toLocaleString("en-IN")}<span> pts</span>`;
  }

  function formatDuration(seconds) {
    const wholeSeconds = Math.floor(seconds);
    return `${Math.floor(wholeSeconds / 60)}m ${String(wholeSeconds % 60).padStart(2, "0")}s`;
  }

  function formatPrice(value, currency) {
    try {
      return new Intl.NumberFormat("en-IN", {
        style: "currency", currency, maximumFractionDigits: 2
      }).format(value);
    } catch {
      return `${currency} ${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
    }
  }

  function setHistory(data, fallback) {
    game.points = data.points;
    game.currency = data.currency || "INR";
    game.pointLabels = data.points.map((point) => new Date(`${point.date}T00:00:00Z`)
      .toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" })
      .toUpperCase());
    resizeHistory(data.points);
    createCoins(data.points);
    createMarketEvents(data.points);
    const first = data.points[0];
    const last = data.points[data.points.length - 1];
    const change = ((last.close - first.close) / first.close) * 100;
    const symbol = ticker.value;
    game.symbol = symbol;
    const name = vehicleNames.get(symbol) || symbol.toUpperCase();
    companyNameLabel.textContent = name;
    const exchangeLabel = document.createElement("span");
    exchangeLabel.className = "exchange";
    exchangeLabel.textContent = "· NSE";
    companyNameLabel.append(" ", exchangeLabel);
    priceLabel.textContent = formatPrice(last.close, data.currency || "INR");
    const historyMonths = Math.max(1, Math.round(
      (Date.parse(last.date) - Date.parse(first.date)) / (365.25 * 24 * 60 * 60 * 1000) * 12
    ));
    const historyDuration = historyMonths >= 12
      ? `${(historyMonths / 12).toFixed(1)} YEARS`
      : `${historyMonths} MONTHS`;
    const journeyDuration = historyMonths >= 12
      ? `${(historyMonths / 12).toFixed(1)}-YEAR`
      : `${historyMonths}-MONTH`;
    journeyTitle.textContent = `YOUR ${journeyDuration} RIDE`;
    changeLabel.textContent = `${change >= 0 ? "+" : ""}${change.toFixed(1)}% IN ${historyDuration}${fallback ? " · DEMO" : ""}`;
    changeLabel.classList.toggle("negative", change < 0);
    marketStatusText.textContent = fallback
      ? "DEMO DATA · NOT LIVE"
      : `MONTHLY · ${data.asOf || last.date} · 3-DAY LAG`;
    document.getElementById("start-date").textContent = first.date.slice(0, 4);
    document.getElementById("end-date").textContent = last.date.slice(0, 4);
    chartRange.textContent = `${first.date.slice(0, 4)} — ${last.date.slice(0, 4)}`;
    resetRun();
    game.lastCoin = -1;
    game.running = false;
    game.bestScore = Number(localStorage.getItem(`bullrun-best-score:${symbol}`)) || 0;
    bestLabel.innerHTML = `${game.bestScore.toLocaleString("en-IN")}<span> pts</span>`;
    message.style.display = "flex";
    message.querySelector(".message-kicker").textContent = fallback ? "DEMO MODE · SAMPLE ROAD" : "YOUR MARKET RIDE AWAITS";
    message.querySelector("strong").textContent = fallback ? "Take the demo ride" : "Ready to roll?";
    message.querySelector(".message-hint").textContent = "Hold ↑ or W to accelerate";
    startButton.innerHTML = 'START YOUR ENGINE <span>→</span>';
    loading.style.display = "none";
    draw();
  }

  function demoHistory() {
    const points = [];
    let value = 100;
    for (let month = 0; month <= 120; month++) {
      value *= 1 + .012 + Math.sin(month * .31) * .047 + Math.cos(month * .13) * .025;
      if (month === 35 || month === 85) value *= .8;
      const date = new Date();
      date.setMonth(date.getMonth() - (120 - month));
      points.push({ date: date.toISOString().slice(0, 10), close: value });
    }
    return { symbol: ticker.value, currency: "INR", points };
  }

  async function loadStockCatalog() {
    const response = await fetch("/api/stocks");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "NSE stock list could not be loaded.");
    const options = new Map(
      Array.from(tickerOptions.options, (option) => [option.value, option])
    );
    for (const stock of data.stocks) {
      const symbol = `${stock.symbol}.NS`;
      vehicleNames.set(symbol, stock.name);
      const label = `${stock.name} (${stock.symbol} · ${stock.series})`;
      const option = options.get(symbol) || document.createElement("option");
      option.value = symbol;
      option.label = label;
      if (!options.has(symbol)) tickerOptions.append(option);
    }
  }

  async function loadChart() {
    let symbol = ticker.value.trim().toUpperCase();
    if (!symbol.startsWith("^") && !symbol.endsWith(".NS")) symbol += ".NS";
    if (!vehicleNames.has(symbol)) {
      ticker.value = game.symbol;
      showToast("Choose an NSE ticker from the search suggestions.");
      return;
    }
    ticker.value = symbol;
    const requestId = ++chartRequestId;
    if (game.running) saveBestScore(game.symbol);
    game.running = false;
    loading.style.display = "flex";
    message.style.display = "none";
    priceLabel.textContent = "—";
    changeLabel.textContent = "LOADING HISTORY…";
    marketStatusText.textContent = "FETCHING · 3-DAY LAG";
    try {
      const response = await fetch(`/api/chart?symbol=${encodeURIComponent(symbol)}`);
      const data = await response.json();
      if (requestId !== chartRequestId) return;
      if (!response.ok) throw new Error(data.error || "Market history could not be loaded.");
      setHistory(data, false);
    } catch (error) {
      if (requestId !== chartRequestId) return;
      setHistory(demoHistory(), true);
      showToast(`Live data unavailable — playing demo. ${error.message}`);
    }
  }

  function drawBackground() {
    const { width, height } = game;
    ctx.fillStyle = ART.PAPER;
    ctx.fillRect(0, 0, width, height);

    ctx.beginPath();
    for (let y = 12; y < height * .53; y += 24) {
      for (let x = (Math.floor(y / 24) % 2) * 17; x < width; x += 34) {
        ctx.rect(x, y, 1, 1);
      }
    }
    ctx.fillStyle = "rgba(27, 33, 28, .12)";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, height * .61);
    for (let x = -80; x < width + 150; x += 150) {
      ctx.lineTo(x + 76, height * (.43 + (Math.floor(x / 150) % 2) * .035));
      ctx.lineTo(x + 150, height * .61);
    }
    ctx.lineTo(width, height * .67);
    ctx.lineTo(0, height * .67);
    ctx.closePath();
    ctx.fillStyle = ART.PEACOCK_LIGHT;
    ctx.fill();
    ctx.strokeStyle = ART.INK;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, height * .68);
    for (let x = -40; x < width + 120; x += 120) {
      ctx.lineTo(x + 60, height * (.54 + (Math.floor(x / 120) % 2) * .035));
      ctx.lineTo(x + 120, height * .68);
    }
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fillStyle = ART.LEAF;
    ctx.fill();
    ctx.strokeStyle = ART.INK;
    ctx.lineWidth = 3;
    ctx.stroke();

    const sunX = width * .79;
    const sunY = height * .19;
    ctx.strokeStyle = ART.RED;
    ctx.lineWidth = 4;
    for (let ray = 0; ray < 12; ray++) {
      const angle = ray * Math.PI / 6;
      ctx.beginPath();
      ctx.moveTo(sunX + Math.cos(angle) * 39, sunY + Math.sin(angle) * 39);
      ctx.lineTo(sunX + Math.cos(angle) * 51, sunY + Math.sin(angle) * 51);
      ctx.stroke();
    }
    ctx.fillStyle = ART.MARIGOLD;
    ctx.strokeStyle = ART.INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 31, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = ART.RED;
    ctx.fillRect(0, 0, width, 8);
    for (let x = 4; x < width; x += 24) {
      ctx.fillStyle = ART.MARIGOLD;
      ctx.fillRect(x, 0, 12, 8);
      ctx.fillStyle = ART.PEACOCK;
      ctx.fillRect(x + 12, 0, 8, 8);
    }
  }

  function drawYearSigns(width) {
    const bounds = visibleWorldBounds(width, 45);
    let previousYear = "";
    for (let index = 0; index < game.points.length; index++) {
      const year = game.points[index].date.slice(0, 4);
      if (year === previousYear) continue;
      previousYear = year;

      const worldX = index * CONFIG.TERRAIN_POINT_SPACING;
      if (worldX < bounds.left || worldX > bounds.right) continue;
      const screenX = worldToScreenX(worldX);
      const roadY = terrainY(worldX);
      const signY = roadY - 79;

      ctx.strokeStyle = ART.INK;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(screenX, signY + 28);
      ctx.lineTo(screenX, roadY - 2);
      ctx.stroke();
      ctx.fillStyle = ART.RED;
      ctx.fillRect(screenX - 3, roadY - 4, 6, 4);

      ctx.fillStyle = ART.MARIGOLD;
      ctx.strokeStyle = ART.INK;
      ctx.lineWidth = 3;
      ctx.fillRect(screenX - 31, signY, 62, 31);
      ctx.strokeRect(screenX - 31, signY, 62, 31);
      ctx.fillStyle = ART.PAPER_LIGHT;
      ctx.fillRect(screenX - 26, signY + 5, 52, 21);
      ctx.fillStyle = ART.INK;
      ctx.font = '14px "Special Elite", "Courier New", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(year, screenX, signY + 16);
    }
  }

  function drawMarketMarkers(width) {
    const bounds = visibleWorldBounds(width, 60);
    for (const zone of game.crashZones) {
      if (zone.x < bounds.left || zone.x > bounds.right) continue;
      const screenX = worldToScreenX(zone.x);
      ctx.beginPath();
      ctx.moveTo(screenX - CONFIG.CRASH_ZONE_HALF_WIDTH, terrainY(zone.x - CONFIG.CRASH_ZONE_HALF_WIDTH));
      ctx.lineTo(screenX + CONFIG.CRASH_ZONE_HALF_WIDTH, terrainY(zone.x + CONFIG.CRASH_ZONE_HALF_WIDTH));
      ctx.strokeStyle = ART.RED;
      ctx.lineWidth = 12;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(screenX - 18, terrainY(zone.x - 18) + 4);
      ctx.lineTo(screenX - 7, terrainY(zone.x - 7) - 6);
      ctx.moveTo(screenX + 3, terrainY(zone.x + 3) + 4);
      ctx.lineTo(screenX + 14, terrainY(zone.x + 14) - 6);
      ctx.strokeStyle = ART.PAPER_LIGHT;
      ctx.lineWidth = 4;
      ctx.stroke();

      const signY = terrainY(zone.x) - 68;
      ctx.fillStyle = ART.RED;
      ctx.strokeStyle = ART.INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(screenX, signY);
      ctx.lineTo(screenX + 22, signY + 36);
      ctx.lineTo(screenX - 22, signY + 36);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ART.PAPER_LIGHT;
      ctx.font = 'bold 19px "Special Elite", "Courier New", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("!", screenX, signY + 24);
    }

    for (const boost of game.boosts) {
      if (boost.collected || boost.x < bounds.left || boost.x > bounds.right) continue;
      const screenX = worldToScreenX(boost.x);
      const signY = terrainY(boost.x) - 67;
      ctx.fillStyle = ART.PEACOCK;
      ctx.strokeStyle = ART.INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(screenX - 20, signY + 30);
      ctx.lineTo(screenX - 20, signY + 11);
      ctx.lineTo(screenX - 8, signY + 11);
      ctx.lineTo(screenX, signY);
      ctx.lineTo(screenX + 8, signY + 11);
      ctx.lineTo(screenX + 20, signY + 11);
      ctx.lineTo(screenX + 20, signY + 30);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ART.MARIGOLD;
      ctx.beginPath();
      ctx.moveTo(screenX, signY + 7);
      ctx.lineTo(screenX + 8, signY + 18);
      ctx.lineTo(screenX + 3, signY + 18);
      ctx.lineTo(screenX + 3, signY + 26);
      ctx.lineTo(screenX - 3, signY + 26);
      ctx.lineTo(screenX - 3, signY + 18);
      ctx.lineTo(screenX - 8, signY + 18);
      ctx.closePath();
      ctx.fill();
    }

    for (const pickup of game.fuelPickups) {
      if (pickup.collected || pickup.x < bounds.left || pickup.x > bounds.right) continue;
      const screenX = worldToScreenX(pickup.x);
      const canY = terrainY(pickup.x) - 39;
      ctx.fillStyle = ART.MARIGOLD;
      ctx.strokeStyle = ART.INK;
      ctx.lineWidth = 2;
      ctx.fillRect(screenX - 11, canY - 12, 22, 24);
      ctx.strokeRect(screenX - 11, canY - 12, 22, 24);
      ctx.fillRect(screenX + 1, canY - 17, 7, 6);
      ctx.strokeRect(screenX + 1, canY - 17, 7, 6);
      ctx.fillStyle = ART.INK;
      ctx.font = '14px "Special Elite", "Courier New", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("F", screenX - 1, canY + 1);
    }
  }

  function drawTerrain() {
    const width = game.width;
    const bounds = visibleWorldBounds(width, 180);
    const first = Math.floor(bounds.left / CONFIG.TERRAIN_POINT_SPACING);
    const last = Math.min(
      game.heights.length - 1,
      Math.ceil(bounds.right / CONFIG.TERRAIN_POINT_SPACING)
    );
    if (last < 0) return;
    const points = [];
    for (let index = first; index <= last; index++) {
      const worldX = index * CONFIG.TERRAIN_POINT_SPACING;
      points.push({ x: worldToScreenX(worldX), y: terrainY(worldX) });
    }
    if (!points.length) return;

    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    points.forEach((point) => ctx.lineTo(point.x, point.y));
    ctx.lineTo(points[points.length - 1].x, game.height);
    ctx.lineTo(points[0].x, game.height);
    ctx.closePath();
    ctx.fillStyle = ART.PEACOCK;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    points.forEach((point) => ctx.lineTo(point.x, point.y));
    ctx.strokeStyle = ART.INK;
    ctx.lineWidth = 8;
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.strokeStyle = ART.MARIGOLD;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.save();
    ctx.globalAlpha = .55;
    ctx.fillStyle = ART.PAPER_LIGHT;
    for (let x = points[0].x; x < points[points.length - 1].x; x += 44) {
      const y = terrainY(x + game.cameraX);
      ctx.beginPath();
      ctx.moveTo(x, y + 30);
      ctx.lineTo(x + 6, y + 36);
      ctx.lineTo(x, y + 42);
      ctx.lineTo(x - 6, y + 36);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    drawYearSigns(width);
    drawMarketMarkers(width);

    const visibleBounds = visibleWorldBounds(width, 25);
    for (const coin of game.coins) {
      if (coin.collected || coin.x < visibleBounds.left || coin.x > visibleBounds.right) continue;
      const x = worldToScreenX(coin.x);
      const y = terrainY(coin.x) - 39;
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = ART.MARIGOLD;
      ctx.strokeStyle = ART.INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ART.INK;
      ctx.font = '14px "Special Elite", "Courier New", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("₹", 0, 1);
      ctx.restore();
    }
  }

  function drawCar() {
    const x = worldToScreenX(game.x);
    const y = game.y;
    const scale = Math.max(.9, Math.min(1.05, game.width / 900));
    for (const wheel of wheelStates()) {
      ctx.save();
      ctx.translate(worldToScreenX(wheel.x), wheel.y);
      ctx.scale(scale, scale);
      ctx.rotate(game.x / CONFIG.WHEEL_RADIUS);
      ctx.fillStyle = ART.INK;
      ctx.strokeStyle = ART.MARIGOLD;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, CONFIG.WHEEL_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ART.RED;
      ctx.beginPath();
      ctx.arc(0, 0, CONFIG.WHEEL_RADIUS * .57, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ART.PAPER_LIGHT;
      ctx.lineWidth = 2;
      for (let spoke = 0; spoke < 6; spoke++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -CONFIG.WHEEL_RADIUS * .48);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(game.angle);
    ctx.scale(scale, scale);

    ctx.fillStyle = "rgba(27, 33, 28, .22)";
    ctx.beginPath();
    ctx.ellipse(0, 24, 80, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = ART.RED;
    ctx.beginPath();
    ctx.moveTo(-78, -25);
    ctx.lineTo(15, -25);
    ctx.lineTo(17, 13);
    ctx.lineTo(-77, 13);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ART.INK;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = ART.MARIGOLD;
    ctx.fillRect(-73, -21, 83, 29);
    ctx.strokeStyle = ART.INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(-73, -21, 83, 29);
    ctx.fillStyle = ART.PEACOCK;
    ctx.fillRect(-70, -18, 77, 4);
    ctx.fillStyle = ART.RED;
    ctx.fillRect(-70, 4, 77, 4);

    ctx.fillStyle = ART.PAPER_LIGHT;
    ctx.fillRect(-66, -13, 68, 23);
    ctx.strokeStyle = ART.INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(-66, -13, 68, 23);
    ctx.fillStyle = ART.INK;
    ctx.font = '14px "Special Elite", "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("HORN OK", -32, -6);
    ctx.fillText("PLEASE", -32, 5);

    ctx.fillStyle = ART.PEACOCK;
    ctx.beginPath();
    ctx.moveTo(11, -23);
    ctx.lineTo(27, -38);
    ctx.lineTo(50, -38);
    ctx.lineTo(64, -15);
    ctx.lineTo(67, 13);
    ctx.lineTo(11, 13);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ART.INK;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = ART.PAPER_LIGHT;
    ctx.beginPath();
    ctx.moveTo(30, -33);
    ctx.lineTo(47, -33);
    ctx.lineTo(58, -16);
    ctx.lineTo(30, -16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ART.INK;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = ART.MARIGOLD;
    ctx.fillRect(15, -13, 34, 24);
    ctx.strokeStyle = ART.INK;
    ctx.strokeRect(15, -13, 34, 24);
    ctx.fillStyle = ART.SKIN;
    ctx.beginPath();
    ctx.arc(40, -24, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ART.INK;
    ctx.stroke();
    ctx.fillStyle = ART.RED;
    ctx.fillRect(36, -32, 11, 3);

    ctx.fillStyle = ART.PAPER_LIGHT;
    ctx.fillRect(60, -5, 6, 7);
    ctx.fillStyle = ART.INK;
    ctx.fillRect(-78, 13, 146, 5);

    ctx.fillStyle = ART.RED;
    ctx.beginPath();
    ctx.arc(-56, -4, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ART.PEACOCK;
    for (let petal = 0; petal < 4; petal++) {
      const angle = petal * Math.PI / 2;
      ctx.beginPath();
      ctx.arc(-56 + Math.cos(angle) * 8, -4 + Math.sin(angle) * 8, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = ART.MARIGOLD;
    ctx.beginPath();
    ctx.arc(-56, -4, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawRideReadout(x);
  }

  function drawRideReadout(truckScreenX) {
    if (!game.points.length) return;
    const pointIndex = Math.max(
      0,
      Math.min(game.points.length - 1, Math.round(game.x / CONFIG.TERRAIN_POINT_SPACING))
    );
    const point = game.points[pointIndex];
    const label = `${game.pointLabels[pointIndex]}  ·  ${formatPrice(point.close, game.currency)}`;
    ctx.font = '14px "Special Elite", "Courier New", monospace';
    const boxHeight = 28;
    const boxWidth = Math.min(game.width - 12, ctx.measureText(label).width + 20);
    const left = Math.max(
      6,
      Math.min(game.width - boxWidth - 6, truckScreenX - boxWidth / 2)
    );
    const top = Math.min(
      game.height - boxHeight - 8,
      Math.max(game.y + 53, terrainY(game.x) + 32)
    );
    ctx.fillStyle = ART.PAPER_LIGHT;
    ctx.strokeStyle = ART.INK;
    ctx.lineWidth = 2;
    ctx.fillRect(left, top, boxWidth, boxHeight);
    ctx.strokeRect(left, top, boxWidth, boxHeight);
    ctx.fillStyle = ART.INK;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, left + boxWidth / 2, top + boxHeight / 2);
  }

  function draw() {
    if (!game.width || !game.height) return;
    drawBackground();
    const anchorX = game.width * CONFIG.CAMERA_FRACTION;
    ctx.save();
    ctx.translate(anchorX, game.y);
    ctx.scale(game.zoom, game.zoom);
    ctx.translate(-anchorX, -game.y);
    drawTerrain();
    drawCar();
    ctx.restore();
  }

  function update(dt) {
    const wantsAcceleration = keys.has("ArrowUp") || keys.has("w") || touchControls.has("accelerate");
    const braking = keys.has("ArrowDown") || keys.has("s") || touchControls.has("brake");
    const tiltLeft = keys.has("ArrowLeft") || keys.has("a") || touchControls.has("left");
    const tiltRight = keys.has("ArrowRight") || keys.has("d") || touchControls.has("right");
    const accelerating = wantsAcceleration && game.fuel > 0;
    game.elapsed += dt;
    game.boostTimer = Math.max(0, game.boostTimer - dt);
    if (accelerating) {
      game.fuel = Math.max(0, game.fuel - CONFIG.FUEL_DRAIN_PER_SECOND * dt);
    }
    const approachingZone = game.crashZones.find((zone) =>
      zone.x + CONFIG.CRASH_ZONE_HALF_WIDTH >= game.x
    );
    if (approachingZone
      && approachingZone.x - game.x < CONFIG.CRASH_ZONE_WARNING_DISTANCE
      && game.lastWarningZone !== approachingZone.x) {
      game.lastWarningZone = approachingZone.x;
      showToast("CRASH ZONE AHEAD — EASE OFF");
    }

    const slopeAngle = Math.atan(slopeAt(game.x) / (2 * CONFIG.SLOPE_SAMPLE_DISTANCE));
    const hillAcceleration = Math.max(
      -CONFIG.HILL_ACCELERATION_LIMIT,
      Math.min(CONFIG.HILL_ACCELERATION_LIMIT, CONFIG.GRAVITY * Math.sin(slopeAngle))
    );
    const wheels = wheelStates();
    const wasAirborne = game.airborne;
    game.airborne = !wheels.some((wheel) => wheel.compression > 0);
    if (game.airborne && !wasAirborne) {
      game.airRotation = 0;
      game.countedAirTurns = 0;
    } else if (!game.airborne) {
      game.airRotation = 0;
      game.countedAirTurns = 0;
    }
    if (game.airborne) game.airtime += dt;

    let verticalAcceleration = CONFIG.GRAVITY;
    let angularAcceleration = game.airborne
      ? ((tiltRight ? 1 : 0) - (tiltLeft ? 1 : 0)) * CONFIG.AIR_ROTATION_ACCELERATION
      : 0;

    for (const wheel of wheels) {
      if (!wheel.compression) continue;
      const anchorVelocityY = game.velocityY + game.angularVelocity * wheel.side * CONFIG.WHEELBASE;
      const springForce = Math.max(
        -CONFIG.MAX_SUSPENSION_FORCE,
        Math.min(
          CONFIG.MAX_SUSPENSION_FORCE,
          -wheel.compression * CONFIG.SUSPENSION_STIFFNESS
            - anchorVelocityY * CONFIG.SUSPENSION_DAMPING
        )
      );
      verticalAcceleration += springForce;
      angularAcceleration += wheel.side * CONFIG.WHEELBASE * springForce / CONFIG.BODY_INERTIA;
    }

    const resistance = game.airborne ? CONFIG.AIR_RESISTANCE : CONFIG.ROLLING_RESISTANCE;
    const engineMultiplier = game.boostTimer > 0 ? CONFIG.BOOST_ENGINE_MULTIPLIER : 1;
    const horizontalAcceleration = (accelerating ? CONFIG.ENGINE_ACCELERATION * engineMultiplier : 0)
      - (braking ? CONFIG.BRAKE_ACCELERATION : 0)
      + hillAcceleration - game.velocityX * resistance;
    const speedLimit = CONFIG.MAX_SPEED
      + (game.boostTimer > 0 ? CONFIG.BOOST_SPEED_BONUS : 0);
    game.velocityX = Math.max(
      0,
      Math.min(speedLimit, game.velocityX + horizontalAcceleration * dt)
    );
    game.velocityY += verticalAcceleration * dt;
    game.angularVelocity = (game.angularVelocity + angularAcceleration * dt)
      * Math.exp(-CONFIG.ANGULAR_DAMPING * dt);
    game.x += game.velocityX * dt;
    game.y += game.velocityY * dt;
    const previousAngle = game.angle;
    game.angle += game.angularVelocity * dt;
    if (game.airborne) {
      game.airRotation += game.angle - previousAngle;
      const completedTurns = Math.floor(Math.abs(game.airRotation) / (Math.PI * 2));
      if (completedTurns > game.countedAirTurns) {
        game.flips += completedTurns - game.countedAirTurns;
        game.countedAirTurns = completedTurns;
      }
    }

    const worldLength = (game.points.length - 1) * CONFIG.TERRAIN_POINT_SPACING;
    if (game.x >= worldLength) {
      game.x = worldLength;
    }
    game.cameraX = game.x - game.width * CONFIG.CAMERA_FRACTION;
    game.distance = Math.floor(game.x / CONFIG.DISTANCE_SCALE);
    distanceLabel.innerHTML = `${game.distance}<span> km</span>`;
    const progress = worldLength ? Math.min(100, Math.floor(game.x / worldLength * 100)) : 0;
    timelineFill.style.width = `${progress}%`;
    timelineMarker.style.left = `${progress}%`;
    journeyProgress.textContent = `${progress}% COMPLETE`;

    for (let index = 0; index < game.coins.length; index++) {
      const coin = game.coins[index];
      if (!coin.collected && Math.abs(coin.x - game.x) < CONFIG.COIN_PICKUP_RADIUS) {
        coin.collected = true;
        game.coinCount++;
        game.lastCoin = index;
        coinsLabel.innerHTML = `${game.coinCount}<span> ✦</span>`;
        showToast("+1 MARKET MILESTONE");
      }
    }

    for (const pickup of game.fuelPickups) {
      if (pickup.collected || Math.abs(pickup.x - game.x) >= CONFIG.FUEL_PICKUP_RADIUS) continue;
      pickup.collected = true;
      game.fuel = Math.min(CONFIG.MAX_FUEL, game.fuel + CONFIG.FUEL_PICKUP_AMOUNT);
      showToast(`PETROL TOP-UP +${CONFIG.FUEL_PICKUP_AMOUNT}`);
    }

    for (const boost of game.boosts) {
      if (boost.collected || Math.abs(boost.x - game.x) >= CONFIG.BOOST_PICKUP_RADIUS) continue;
      boost.collected = true;
      game.boostTimer = CONFIG.BOOST_DURATION;
      game.velocityX = Math.min(
        CONFIG.MAX_SPEED + CONFIG.BOOST_SPEED_BONUS,
        game.velocityX + CONFIG.BOOST_SPEED_BONUS
      );
      showToast("MARKET SURGE! SPEED BOOST");
    }

    game.airborne = !wheelStates().some((wheel) => wheel.compression > 0);
    updateScore();
    updateFuelMeter();

    if (roofHitsRoad()) {
      crash();
      return;
    }
    const crashZone = game.crashZones.find((zone) =>
      Math.abs(game.x - zone.x) <= CONFIG.CRASH_ZONE_HALF_WIDTH
    );
    if (crashZone && !game.airborne && game.velocityX > CONFIG.CRASH_ZONE_SAFE_SPEED) {
      showToast("MARKET CRASH ZONE — SLOW DOWN");
      crash();
      return;
    }
    if (game.x >= worldLength) finishRide();
  }

  function saveBestScore(symbol = game.symbol) {
    const key = `bullrun-best-score:${symbol}`;
    const best = Math.max(game.score, Number(localStorage.getItem(key)) || 0);
    localStorage.setItem(key, String(best));
    game.bestScore = best;
    bestLabel.innerHTML = `${best.toLocaleString("en-IN")}<span> pts</span>`;
  }

  function crash() {
    game.running = false;
    game.crashed = true;
    updateScore();
    saveBestScore();
    message.style.display = "flex";
    message.querySelector(".message-kicker").textContent = "MARKET CORRECTION!";
    message.querySelector("strong").textContent = "That got bumpy.";
    message.querySelector(".message-hint").textContent =
      `${game.score.toLocaleString("en-IN")} pts · ${game.coinCount} coins · ${game.flips} flips · ${game.airtime.toFixed(1)}s airborne`;
    startButton.innerHTML = 'TAKE ANOTHER RIDE <span>→</span>';
  }

  function finishRide() {
    game.running = false;
    game.finished = true;
    updateScore();
    saveBestScore();
    message.style.display = "flex";
    message.querySelector(".message-kicker").textContent = "TEN YEARS. YOU MADE IT.";
    message.querySelector("strong").textContent = "What a ride!";
    message.querySelector(".message-hint").textContent =
      `${game.score.toLocaleString("en-IN")} pts · ${game.coinCount} coins · ${game.flips} flips · ${formatDuration(game.elapsed)}`;
    startButton.innerHTML = 'RIDE IT AGAIN <span>→</span>';
  }

  function startGame() {
    if (game.crashed || game.finished || game.x >= (game.points.length - 1) * CONFIG.TERRAIN_POINT_SPACING) resetRun();
    startButton.innerHTML = 'START YOUR ENGINE <span>→</span>';
    game.running = true;
    message.style.display = "none";
    game.accumulator = 0;
    game.lastFrame = performance.now();
  }

  function frame(now) {
    if (game.running) {
      const elapsed = Math.min((now - game.lastFrame) / 1000, CONFIG.MAX_FRAME_DELTA);
      game.lastFrame = now;
      game.accumulator += elapsed;
      while (game.accumulator >= CONFIG.FIXED_STEP && game.running) {
        update(CONFIG.FIXED_STEP);
        game.accumulator -= CONFIG.FIXED_STEP;
      }
    }
    draw();
    requestAnimationFrame(frame);
  }

  zoomOutButton.addEventListener("click", () => setZoom(game.zoom - CONFIG.ZOOM_STEP));
  zoomInButton.addEventListener("click", () => setZoom(game.zoom + CONFIG.ZOOM_STEP));
  zoomResetButton.addEventListener("click", () => setZoom(1));
  canvas.addEventListener("wheel", (event) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    setZoom(game.zoom + (event.deltaY < 0 ? CONFIG.ZOOM_STEP : -CONFIG.ZOOM_STEP));
  }, { passive: false });

  window.addEventListener("keydown", (event) => {
    if (event.target instanceof Element && event.target.closest("input, button, select, textarea")) return;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(event.key)) event.preventDefault();
    if (event.key === " " && !game.running) startGame();
    keys.add(event.key.length === 1 ? event.key.toLowerCase() : event.key);
  });
  window.addEventListener("keyup", (event) => keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key));
  window.addEventListener("blur", () => { keys.clear(); touchControls.clear(); });
  window.addEventListener("resize", resize);
  ticker.addEventListener("change", loadChart);
  startButton.addEventListener("click", startGame);
  document.querySelectorAll(".mobile-controls button").forEach((button) => {
    const control = button.dataset.control;
    const release = (event) => {
      event.preventDefault();
      touchControls.delete(control);
    };
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      touchControls.add(control);
      if (!game.running) startGame();
    });
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("pointerleave", release);
  });

  resize();
  setZoom(game.zoom);
  loadChart();
  loadStockCatalog().catch((error) => {
    showToast(`NSE stock list unavailable. ${error.message}`);
  });
  requestAnimationFrame(frame);
})();
