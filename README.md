# PolyForge 3D

Ray's state-of-the-art CAD workbench — his real camless SBC 350 engine, true to his
photo and his verified specifications, growing into a studio that can also design
space parts. One app, our own code. No purchases, no subscriptions, no copied
branding.

- **Live app (AI Studio, raysironworks1):** https://aistudio.google.com/u/4/apps/2db628d0-cbe6-4f47-b346-cbbf29fa93ff
- **Live site (GitHub Pages):** https://phoenixlightcomeshome.github.io/polyforge-3d/

## What it is

14 sections: 3D Bench, Calibrate, Sketch & Build, Parts Matrix, Drawing Sheet,
Drawings, MFG Matrix, Tune, Engine Config, Modify, Drivetrain, Aero Matrix,
PolyForge Studio (Modeler, Draft, Workspace, Render, Video, Hardware
Capabilities), and Aerospace Studio.

The engine is Ray's verified SBC 350: bore 4.000 in, stroke 3.480 in, rods
5.700 in, deck 9.025 in, 64cc chambers, 349.85 CID, 385 HP / 414 TQ carb,
firing order 1-8-4-3-6-5-7-2, cam = crank x 0.5, Weiand #7136 6-71 blower,
derived deck apex 12.763277 in. The 3D Bench shows live coolant, airflow,
fuel, and bearing-heat flows. Every number carries a provenance label:
SOURCED / DERIVED / CONCEPT / NEEDING RAY'S MEASUREMENT.

The benchmark is to **surpass KeyShot**: match its rendering quality, then
beat it on integration — modeler, draft, render, and video in one app,
updating live, with a path straight to the shop floor.

## State — Dec 4, 2026

Aerospace Studio and the real-specs flows are live in the preview. Waiting on
the AI Studio daily-limit reset (~midnight Dec 4→5): engine sound, dyno pull,
what-if failure simulation, step-by-step assembly, and the crew additions
(provenance layer, parts-and-relationships view, tolerance stack-up, CAD
export + build packet, FEA-lite heatmap, branch & compare, measured-vs-
provisional tagging, shop exports, interference checks, assumptions panel).

One open flag, for Ray's measurement: derived deck apex 12.763277 in vs
sourced 12.7125 in (deck 9.025 + Weiand #7136 intake height 3.6875) —
0.0508 in apart, flagged NEEDING RAY'S MEASUREMENT in the app.

## Run locally

```sh
bun install
bun run dev
```

Set `GEMINI_API_KEY` in `.env.local` for the Gemini-powered features.

## Build for GitHub Pages

```sh
bun x vite build --base /polyforge-3d/ --outDir docs
```

Pages serves `main` / `docs`.

## Deployment notes

- One-line fix vs the AI Studio export: the photo reference in
  `src/components/tabs/BenchTab.tsx` uses `import.meta.env.BASE_URL` so
  Ray's engine photo resolves under `/polyforge-3d/` (it was a hardcoded
  root-relative `/assets/...` path, which breaks on a Pages subpath).
- `.aistudio/` (AI Studio's internal artifact store — screenshots and temp
  media) is excluded from this repo. The exact export zip is saved home at
  `polyforge-3d/ai-studio-app-export-20261204.zip`.

Original AI Studio app: https://ai.studio/apps/2db628d0-cbe6-4f47-b346-cbbf29fa93ff
