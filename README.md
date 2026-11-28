# Smell Yeah! ERP

Mini-ERP for **Smell Yeah! Candles**, a fictional men's candle company that pours its own candles in Provo, Utah. BYU supply chain team project.

**Live app:** the published version runs as a Claude artifact (owner: JJ). It uses a shared real-time database, so every logged-in user sees changes instantly. This repo holds the source code.

## Modules

| Module | File | What it does |
|---|---|---|
| Dashboard | `js/v-sell.js` | KPIs, weekly sales, items needing attention, live activity feed |
| Point of Sale | `js/v-sell.js` | Multi-line sales, line + order discounts, 7.45% tax, receipt, scan to add |
| Sales Orders | `js/v-sell.js` | Order Placed → Fulfilled → Closed / Cancelled, stock check, backorders |
| Returns & Exchanges | `js/v-sell.js` | Reason codes (quality failures), restock / studio inspection / scrap, reverses revenue & COGS |
| Inventory | `js/v-stock.js` | On hand by item × 3 locations, transfers, cycle counts with reason codes, backorders + ETA, movement ledger, scan to receive / adjust |
| Items & BOMs | `js/v-stock.js` | Item master (barcode, cost, price, lead time, supplier) and candle recipes |
| Barcodes | `js/v-stock.js` | EAN-13 labels for every item |
| Production | `js/v-stock.js` | Work orders: issue components per BOM, complete good / scrap / rework with reason codes, rolled-up cost, production report (yield, scrap rate, first-pass yield, cycle time, on-time) |
| Purchase Orders | `js/v-buy.js` | Order Sent → Received → Closed, expected date from supplier lead time, receipts, payables |
| Suppliers | `js/v-buy.js` | Scorecards computed from PO history: on-time %, actual vs quoted lead time, fill rate, amounts owed, Keep / Watch / Replace |
| Replenishment | `js/v-buy.js` | Reorder point (lead-time demand + safety stock), EOQ, periodic review, editable cost settings |
| MRP | `js/v-buy.js` | Confirmed sales orders × BOM − on hand − open POs → 4-week planned orders with order-by dates |
| AI Forecast | `js/v-ai.js` | Holt baseline + Claude forecast using seasonality & holidays; can drive reorder points |
| Ask the ERP | `js/v-ai.js` | Chat assistant that answers from live data through tool calls |
| Financials | `js/v-money.js` | P&L, inventory valuation (weighted average cost), inventory turnover |
| Reports | `js/v-money.js` | Sales by day/week, top sellers, low stock, inventory by location, supplier performance, returns |
| Customer portal | `js/v-customer.js` | Customer login, live stock by location, place pickup orders |

## How the code is organized

```
index.html        app shell (loads everything below in order)
dev.html          same app, but with a fake in-memory database for local testing
css/app.css       all styling (brand colors are the variables at the top)
js/core.js        database connection, live state, write helpers, seed loader
js/calc.js        EVERY calculation (ROP, EOQ, MRP, P&L, turnover, scorecards, production metrics)
js/ops.js         business transactions (sale, return, transfer, PO receipt, work order …)
js/ui.js          shared UI pieces: navigation, modals, tables, charts, barcode scanner
js/v-*.js         one file per group of screens (see table above)
js/main.js        startup
data/seed.json    starting data (generated) — 27 items, BOMs, suppliers, customers, 6 months history
vendor/           Chart.js, JsBarcode, ZXing (barcode reading)
dev/mock.js       fake database used only by dev.html
```

Rule of thumb: **numbers live in `calc.js`, actions live in `ops.js`, screens live in `v-*.js`.**

## Run it on your own computer (with sample data)

The real database only exists inside Claude, so locally you use `dev.html`, which swaps in a fake database (resets every page reload).

1. Download the repo (green **Code** button → **Download ZIP**) and unzip it, or open it in a Codespace.
2. In a terminal inside the folder run:
   `python3 -m http.server 8000`
3. Open `http://localhost:8000/dev.html` (in a Codespace, click **Open in Browser** on the port popup, then add `/dev.html`).
4. Click **Load starting data**, then sign in (manager PIN **1111**; customer `tanner.holt@example.com` / **1234**).

AI features show mock answers locally; they only call Claude in the live app.

## Making a change

1. Edit the file on GitHub (pencil icon) or in a Codespace.
2. Test it with `dev.html`.
3. Commit with a short message describing the change.
4. Tell JJ — the live app is republished from this repo by Claude.

## Built with

- **Claude (Anthropic)** — AI coding tool used to design the data model, write the code, generate the starting data, and test calculations
- **Claude Artifacts database** — real-time shared document store (multi-user updates)
- **Chart.js**, **JsBarcode**, **ZXing**
