# PURSUE Evidence Review

Educational prototype for reviewing the Presidential Unsealing and Reporting System for UAP Encounters release with official-source-only corpus data and saved AI specialist-agent scores.

## Data Flow

1. `data/raw/war-gov-rendered-rows.json` stores the rendered row capture from `https://www.war.gov/ufo/`.
2. `data/raw/official-source-url-map.json` maps each rendered row to the official `war.gov` asset or DVIDS URL surfaced by the release.
3. `npm run build:corpus` writes `data/pursue-records.json`.
4. `npm run generate:evaluations` writes saved media-agent evaluations and synthesis output under `data/evaluations/`.
5. The React UI imports only the saved corpus, evaluation, and synthesis JSON.

Current corpus: 158 official rendered rows, 158 unique scored records, 28 videos, 14 images, and 116 PDFs.

## Scoring Model

The site uses saved AI-generated evidence-support scores, not calibrated likelihood estimates. Three specialist agents score every assigned record against all three questions:

- Is there conclusive evidence that aliens exist?
- Have aliens made definitive contact with humans?
- Are aliens watching us now?

The synthesis output aggregates those saved scores for the Findings tab. PDFs are limited to pages 1-10.

## Verification

Run the full pre-push check set:

```sh
npm run audit:data
npm run audit:sources
npm run validate:evaluations
npm run smoke:ui
npm run lint
npm run build
```

`npm run audit:sources` skips network HEAD checks by default because `war.gov` returns 403 to some shell clients while browser access works. Set `CHECK_NETWORK=1` to enable best-effort URL checks.

## Development

```sh
npm install
npm run dev
```

Open `http://127.0.0.1:5173/`.
