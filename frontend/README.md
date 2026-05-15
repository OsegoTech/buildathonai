# Frontend — Food Tour Agent

Next.js 16 (App Router) + Tailwind v4 + TypeScript. Dark-mode 3-panel UI: input · map · events+chat.

## Run

```bash
cp .env.local.example .env.local  # fill in NEXT_PUBLIC_MAPS_API_KEY (see docs/SETUP.md §2.3)
npm install
npm run dev
```

Open http://localhost:3000.

## Phase status

- ✓ Phase 5: 3-panel layout, dark theme, placeholders.
- ☐ Phase 6: input form + photo upload + preset buttons.
- ☐ Phase 7: Google Maps embed with numbered markers and polyline.
- ☐ Phase 8: animated walking marker along polyline.
- ☐ Phase 9: SSE wiring to `/api/tour`.
- ☐ Phase 10: polish, skeletons, error toasts.
