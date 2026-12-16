# Tiny Courtroom

A one-page, cutesy 8-bit courtroom. Two people plead their sides of a petty argument. A tiny animal judge deliberates, slams a gavel, and issues an absurdly official ruling.

The courtroom is adorable chaos; the verdict is deadly serious.

## Run it

```bash
npm install
cp .env.example .env.local   # then edit
npm run dev
```

Open http://localhost:3000.

| Variable | Purpose |
|---|---|
| `ANTHROPIC_API_KEY` | Server-side only. Needed for the live judge. |
| `ANTHROPIC_MODEL` | Defaults to `claude-sonnet-5-5`. Try `claude-haiku-5-5` if speed or cost matter more than comedy. |
| `ANTHROPIC_EFFORT` | `low` (default), `medium` or `high`. Lower is faster. |
| `MOCK_VERDICT` | `true` returns canned verdicts with no API call, for animation work. |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Shared store for the 10-cases-per-hour IP rate limit. Without them the limit is per-instance memory only. |

### Mock mode test hooks

With `MOCK_VERDICT=true`, put these in the dispute text:

- `[fail]`: the API fails, so you can see the sleeping judge and the retry path
- `[ooj]`: an out-of-jurisdiction note instead of a ruling
- `[long]`: every field at maximum length, to check the document and PNG layout

## Scripts

```bash
npm test            # vitest: state machine, schema, API error paths, bundle safety
npm run typecheck
npm run build
```

## How it fits together

```
app/page.tsx                  -> <Courtroom/> (client)
app/api/verdict/route.ts      -> lib/verdictHandler (rate limit, validate, call judge)
components/                   Scene, Character, JuryBox, SpeechBubble, CaseForm,
                              VerdictDocument, VerdictLayer, SceneControls, layout
animations/                   register (plugins, once), idle, trial, deliberation,
                              verdict, useCourtDirector (phase -> timeline)
sprites/                      pixel matrices as data; moving parts are separate
lib/                          caseMachine (useReducer), schema (zod, shared),
                              judges, prompt, verdictService, sampleCases,
                              sound (Web Audio synth), exportPng, rateLimit
```

- **State machine:** `FILING -> IN_SESSION -> DELIBERATING -> VERDICT`, with `ERROR` reachable from the trial and from deliberation. The request starts when the trial starts, so the cutscene hides the latency. Deliberation lasts at least 1.5 seconds and always finishes its current loop.
- **Stage:** a 320x180 logical scene (180x320 on portrait screens), scaled by a whole number where possible. Sprites are SVG with `crispEdges`. Characters are drawn at 2 logical pixels per sprite pixel.
- **Animation:** every phase runs inside `useGSAP` plus `gsap.matchMedia()`. A phase change reverts the context, which resets sprites and removes particles. Reduced motion swaps the cutscene for fades with no shake, flash or confetti. Particles are capped at 80.
- **Verdict:** `client.messages.parse()` with `zodOutputFormat()` in `output_config.format`, a 20-second timeout and one SDK retry. Lengths and counts are stated in the prompt and enforced in `finalizeVerdict`. Refusals, truncation and unparseable output all lead to `ERROR`.
- **PNG:** rendered from an off-screen static copy at 1080x1350 after `document.fonts.ready`. Text shrinks to fit when needed.

## Deploy (Vercel)

Set the environment variables above in the project settings, including Upstash, before any public launch. Also set a monthly spend limit in the Claude Console.

Not a real court. Extremely binding anyway.
