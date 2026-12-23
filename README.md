# Card Reward Tracker (PWA)

Local-first progressive web app for tracking credit card category multipliers and quickly finding the best card for a purchase type.

## Features

- **Compare** — 1-tap quick category chips plus an alphabetical category picker and ranked results
- **Rotating categories** — date-aware quarterly schedules (e.g., Discover it & Chase Freedom Flex through Q2 2027), quarter preview dropdown, and per-card activation toggles
- **Wallet** — save cards on-device using `IndexedDB` (no login required), edit custom cards, or clone any catalog card to customize it
- **Catalog** — search and filter curated cards with rotating/spend-cap notes
- **Points valuation** — optional cents-per-point (`¢/pt`) setting on custom cards to compare effective `%` back
- **Undo & Backup** — undo accidental deletes and export/import your wallet as JSON
- **Offline PWA** — installable with SVG + PNG icons, automatic light/dark mode, and non-disruptive service worker update prompts

## Run locally

Because service workers require an `http://` (or `https://`) origin, run a local server:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`. All asset paths are relative (`./`), so the app works at both domain root (`/`) and subpaths.

## Run tests

```bash
node --test tests/*.test.mjs
```

## Data model

- Card name, optional issuer, optional network
- Reward multipliers by category (supports decimals like `1.5`, `2.1`, `3.3`)
- Optional `cpp` (cents per point, default `1`)
- Optional `notes` (rotating quarters, activation requirements, spend caps)
- Origin metadata (`catalog` vs `custom`) so catalog cards stay synced with updates while custom cards remain editable
