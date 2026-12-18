# BizPilot — Enterprise Intelligence

Local-first React app for Excel/CSV analytics, grocery POS simulation, chat Q&A (English / Roman Urdu), and strategic insights. **No API keys or paid services required.**

## Stack

- React + Vite + TypeScript
- Tailwind CSS v4
- Lucide React
- Recharts
- SheetJS (`xlsx`)

## Run locally

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`).

## Sign in / demo store credentials

The app opens on a **Sign in** gate. Use a demo account or **Sign up store** to create a local Starter workspace.

| Store | Email | Password |
|-------|-------|----------|
| Al-Madina Cash & Carry | `demo@almadina.pk` | `BizPilot2026!` |
| City Mart Grocery | `owner@citymart.pk` | `DemoStore123` |
| BizPilot Buyer Sandbox | `buyer@bizpilot.app` | `TryBizPilot1` |

Credentials are also listed on the sign-in page (Copy / Use).

## What you get on startup

Seed datasets matching the baseline demo:

| Metric | Value |
|--------|-------|
| Total Revenue | 63,000 |
| Payments Received | 32,000 |
| Outstanding Balance | 31,000 |
| Total Customers | 5 |

Products: Widget A 35,000 · Widget C 16,500 · Widget B 11,500  
Cities: Lahore 29,500 · Karachi 27,500 · Islamabad 6,000

## Features

1. **Chat Assistant** — local keyword/analytics engine with markdown tables + inline charts  
2. **Insights Dashboard** — KPIs, bar/donut charts, strategic insight cards  
3. **Upload Excel** — multi-file `.xlsx` / `.xls` / `.csv` via SheetJS  
4. **Connect Grocery POS** — configure shop, field mapping, start/pause live ticket feed, or load a built-in grocery sample
