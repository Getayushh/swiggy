# Swiggy Piggyback — Frontend

React + Vite frontend for the **Swiggy Piggyback** campus prototype (Student App, Delivery Partner View, and Impact Dashboard).

See the [root README](../../README.md) for architecture, live deployment URLs, walkthrough steps, and environment configuration.

## Local Development

```bash
npm ci
npm run dev      # Proxies /api -> http://127.0.0.1:8000
npm run lint     # Oxlint check
npm run build    # Production build into dist/
```

## Environment Variables

Copy `.env.example` to `.env.local` if pointing at a remote backend:

```env
VITE_API_BASE_URL=https://swiggy-5jbv.onrender.com
```

Leave unset during local development to use the Vite dev proxy.
