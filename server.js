const http = require("node:http");
const https = require("node:https");
const fs = require("node:fs");
const path = require("node:path");

const root = __dirname;
const port = Number(process.env.PORT) || 3000;
const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};
const cache = new Map();
const chartCacheMaxAge = 24 * 60 * 60 * 1000;
const maxChartCacheEntries = 200;
const stockCatalogMaxAge = 24 * 60 * 60 * 1000;
const stockCatalogCache = { at: 0, data: null, pending: null };
const indexSymbols = new Set(["^NSEI", "^NSEBANK"]);
const stockCatalogUrl = "https://nsearchives.nseindia.com/content/equities/EQUITY_L.csv";

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(data));
}

function requestText(endpoint, headers, maxLength = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const request = https.get(endpoint, {
      headers,
      timeout: 15000
    }, (response) => {
      const chunks = [];
      let length = 0;
      response.setEncoding("utf8");
      response.on("data", (chunk) => {
        length += chunk.length;
        if (length > maxLength) {
          request.destroy(new Error("Market data response was too large"));
          return;
        }
        chunks.push(chunk);
      });
      response.on("end", () => {
        if (response.statusCode !== 200) {
          reject(new Error(`Market data provider returned HTTP ${response.statusCode || "unknown"}`));
          return;
        }
        resolve({
          body: chunks.join(""),
          lastModified: response.headers["last-modified"] || null
        });
      });
    });
    request.on("timeout", () => request.destroy(new Error("Market data request timed out")));
    request.on("error", reject);
  });
}

function parseCsvLine(line) {
  const fields = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < line.length; index++) {
    const character = line[index];
    if (character === '"' && quoted && line[index + 1] === '"') {
      field += '"';
      index++;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      fields.push(field.trim());
      field = "";
    } else {
      field += character;
    }
  }
  fields.push(field.trim());
  return fields;
}

function parseStockCatalog(csv) {
  const lines = csv.split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) throw new Error("NSE returned an empty stock list");
  const headers = parseCsvLine(lines[0]).map((header) => header.toUpperCase());
  const symbolIndex = headers.indexOf("SYMBOL");
  const nameIndex = headers.indexOf("NAME OF COMPANY");
  const seriesIndex = headers.indexOf("SERIES");
  if (symbolIndex < 0 || nameIndex < 0 || seriesIndex < 0) {
    throw new Error("NSE stock list format was not recognized");
  }

  const stocks = [];
  for (const line of lines.slice(1)) {
    const fields = parseCsvLine(line);
    const symbol = fields[symbolIndex]?.toUpperCase();
    const name = fields[nameIndex];
    const series = fields[seriesIndex]?.toUpperCase();
    if (!symbol || !name || !["EQ", "BE", "BZ"].includes(series)) continue;
    if (!/^[A-Z0-9&._-]{1,30}$/.test(symbol)) continue;
    stocks.push({ symbol, name, series });
  }
  if (!stocks.length) throw new Error("NSE returned no listed equity stocks");
  stocks.sort((left, right) => left.symbol.localeCompare(right.symbol));
  return stocks;
}

function fetchStockCatalog() {
  return requestText(new URL(stockCatalogUrl), {
    "User-Agent": "Mozilla/5.0 BullRunner/1.0",
    Accept: "text/csv,*/*"
  }, 2 * 1024 * 1024).then(({ body, lastModified }) => ({
    stocks: parseStockCatalog(body),
    source: "NSE India",
    asOf: lastModified ? new Date(lastModified).toISOString().slice(0, 10) : null
  }));
}

function getStockCatalog() {
  if (stockCatalogCache.data && Date.now() - stockCatalogCache.at < stockCatalogMaxAge) {
    return Promise.resolve(stockCatalogCache.data);
  }
  if (stockCatalogCache.pending) return stockCatalogCache.pending;
  const pending = fetchStockCatalog().then((data) => {
    stockCatalogCache.at = Date.now();
    stockCatalogCache.data = data;
    return data;
  }).finally(() => {
    stockCatalogCache.pending = null;
  });
  stockCatalogCache.pending = pending;
  return pending;
}

function getDataCutoff() {
  const indiaDate = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date()).reduce((date, part) => {
    if (part.type !== "literal") date[part.type] = Number(part.value);
    return date;
  }, {});
  const cutoff = new Date(Date.UTC(indiaDate.year, indiaDate.month - 1, indiaDate.day));
  cutoff.setUTCDate(cutoff.getUTCDate() - 3);
  return cutoff;
}

function fetchChart(symbol, cutoff) {
  const start = new Date(cutoff);
  start.setUTCFullYear(start.getUTCFullYear() - 10);
  const end = new Date(cutoff.getTime() + 24 * 60 * 60 * 1000);
  const endpoint = new URL(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}`
  );
  endpoint.searchParams.set("period1", String(Math.floor(start.getTime() / 1000)));
  endpoint.searchParams.set("period2", String(Math.floor(end.getTime() / 1000)));
  endpoint.searchParams.set("interval", "1d");
  endpoint.searchParams.set("events", "history");

  return requestText(endpoint, {
    "User-Agent": "Mozilla/5.0 BullRunner/1.0",
    Accept: "application/json"
  }).then(({ body }) => {
    let payload;
    try {
      payload = JSON.parse(body);
    } catch (error) {
      throw new Error(`Could not read market data: ${error.message}`);
    }
    const result = payload.chart && payload.chart.result && payload.chart.result[0];
    if (!result || !Array.isArray(result.timestamp)) {
      throw new Error(`No daily price history was returned for ${symbol}`);
    }
    const adjusted = result.indicators.adjclose?.[0]?.adjclose;
    const closes = result.indicators.quote?.[0]?.close;
    if (!Array.isArray(closes)) throw new Error("The provider returned no closing prices");

    const cutoffDate = cutoff.toISOString().slice(0, 10);
    const startDate = start.toISOString().slice(0, 10);
    const monthly = new Map();
    result.timestamp.forEach((timestamp, index) => {
      const date = new Date(timestamp * 1000).toISOString().slice(0, 10);
      const close = Number.isFinite(adjusted?.[index]) ? adjusted[index] : closes[index];
      if (date < startDate || date > cutoffDate || !Number.isFinite(close)) return;
      monthly.set(date.slice(0, 7), { date, close: Number(close.toFixed(2)) });
    });
    const points = Array.from(monthly.values());
    if (points.length < 2) {
      throw new Error(`Not enough monthly price history was returned for ${symbol}`);
    }
    return {
      symbol: result.meta.symbol,
      currency: result.meta.currency || "INR",
      source: "Yahoo Finance",
      cutoff: cutoffDate,
      asOf: points[points.length - 1].date,
      points
    };
  });
}

const server = http.createServer(async (req, res) => {
  const requestUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  if (requestUrl.pathname === "/api/stocks") {
    try {
      sendJson(res, 200, await getStockCatalog());
    } catch (error) {
      sendJson(res, 502, { error: `NSE stock list unavailable: ${error.message}` });
    }
    return;
  }

  if (requestUrl.pathname === "/api/chart") {
    const symbol = (requestUrl.searchParams.get("symbol") || "^NSEI").toUpperCase();
    const isNseEquityTicker = /^[A-Z0-9&._-]{1,30}\.NS$/.test(symbol);
    if (!indexSymbols.has(symbol) && !isNseEquityTicker) {
      sendJson(res, 400, { error: "Enter a valid NSE ticker (for example, RELIANCE.NS)." });
      return;
    }

    const cutoff = getDataCutoff();
    const cacheKey = `${symbol}:${cutoff.toISOString().slice(0, 10)}`;
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.at < chartCacheMaxAge) {
      sendJson(res, 200, cached.data);
      return;
    }
    try {
      const data = await fetchChart(symbol, cutoff);
      cache.delete(cacheKey);
      cache.set(cacheKey, { at: Date.now(), data });
      while (cache.size > maxChartCacheEntries) {
        cache.delete(cache.keys().next().value);
      }
      sendJson(res, 200, data);
    } catch (error) {
      sendJson(res, 502, { error: error.message });
    }
    return;
  }

  const pathname = requestUrl.pathname === "/" ? "/index.html" : requestUrl.pathname;
  const filePath = path.resolve(root, `.${decodeURIComponent(pathname)}`);
  if (!filePath.startsWith(root + path.sep)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  fs.readFile(filePath, (error, contents) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }
    res.writeHead(200, {
      "Content-Type": mimeTypes[path.extname(filePath)] || "application/octet-stream"
    });
    res.end(contents);
  });
});

server.listen(port, () => {
  console.log(`Bull Runner is ready at http://localhost:${port}`);
});
