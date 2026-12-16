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
| `ANTHROPIC_EFFORT` | `medium` (default), `low` or `high`. Lower is faster; higher reasons more carefully. |
| `MOCK_VERDICT` | `true` returns canned verdicts with no API call, for animation work. |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Shared store for the 10-cases-per-hour IP rate limit. Live verdicts in production require a URL and token: if either is missing, the API refuses with a 503 and logs which one. Development and `MOCK_VERDICT=true` fall back to a per-instance memory limit. |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | The same, under the names Vercel's Upstash integration sets. Used only as a complete pair, and only when the `UPSTASH_REDIS_REST_*` pair is not complete. A URL from one pair is never combined with a token from the other. `KV_REST_API_READ_ONLY_TOKEN` is not used. |
| `TINYCOURT_ALLOW_MEMORY_RATE_LIMIT` | `true` allows the memory limit for live verdicts in a production build on your own machine (see below). Ignored on Vercel. |
| `TINYCOURT_DAILY_CAP` | The most live cases the whole site may hear per UTC day, as a whole number from 1 to 100000. There is no default: the owner chooses it. Required for live verdicts on Vercel, and in any production build unless the memory opt-in is accepted; without it, or with an invalid value, the API refuses with a 503 and logs why. Every attempt that passes the per-IP limit counts, including ones that fail. With Upstash the count is shared and resets at 00:00 UTC; with the memory limit it is per instance. |

Configuration is checked before the rate limit, so a missing key or limiter never uses up a visitor's 10 cases.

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
app/api/verdict/route.ts      -> lib/verdictHandler (validate, check config, rate limit, call judge)
lib/serverConfig.ts           -> which config live verdicts need; fail closed in production
components/                   Scene, Character, JuryBox, SpeechBubble, CaseForm,
                              VerdictDocument, VerdictLayer, SceneControls, layout
animations/                   register (plugins, once), idle, trial, deliberation,
                              verdict, useCourtDirector (phase -> timeline)
sprites/                      pixel matrices as data; moving parts are separate
lib/                          caseMachine (useReducer), schema (zod, shared),
                              judges, prompt, verdictService, sampleCases, themes,
                              sound (Web Audio synth), exportPng, rateLimit
lib/judgeAgents/              one file per judge agent + the shared charter
```

- **State machine:** `FILING -> IN_SESSION -> DELIBERATING -> VERDICT`, with `ERROR` reachable from the trial and from deliberation. The request starts when the trial starts, so the cutscene hides the latency. Deliberation lasts at least 1.5 seconds and always finishes its current loop.
- **Judges are agents:** each judge in `lib/judgeAgents/` has its own role, personality, voice, deliberation style, house rules and biases. `charter.ts` holds the rules every judge shares (steelman both sides, specifics over vibes, the plaintiff carries the burden, the verdict must follow from the considerations, disclose your biases) plus safety and length rules. `buildAgentSystemPrompt` stacks the two. To add a judge, add a file and register it in `index.ts`.
- **Reasoning:** the judge returns 2 to 4 considerations (each weighing for one side or neither), a bias disclosure, and a 2 to 3 line monologue, before the written opinion. The verdict plays as: hush, the judge explains from the bench (never naming the winner), gavel, "X: GUILTY", reactions, then the document with a "Reasoning of the Court" section.
- **Themes:** `lib/themes.ts` defines winter, spring, summer, autumn and disco. The default follows the season of the visitor's date; the choice is kept in localStorage. Themes recolor the room, add decorations and accessories (`components/ThemeDecor.tsx`, `sprites/seasonal.ts`), weather, confetti colors and jingle instrumentation.
- **Stage:** a 320x180 logical scene (180x320 on portrait screens), scaled to fill the window (whole numbers when that costs almost nothing). Sprites are SVG with `crispEdges`. Characters are drawn at 2 logical pixels per sprite pixel.
- **Animation:** every phase runs inside `useGSAP` plus `gsap.matchMedia()`. A phase change reverts the context, which resets sprites and removes particles. Reduced motion swaps the cutscene for fades with no shake, flash or confetti. Particles are capped at 80.
- **Verdict:** `client.messages.parse()` with `zodOutputFormat()` in `output_config.format`, one 50-second attempt (the full opinion takes time to write; set `ANTHROPIC_EFFORT=low` for faster rulings). Lengths and counts are stated in the prompt and enforced in `finalizeVerdict`. Refusals, truncation and unparseable output all lead to `ERROR`.
- **PNG:** rendered from an off-screen static copy at 1080x1350 after `document.fonts.ready`. Text shrinks to fit when needed.

## Deploy (Vercel)

Set the environment variables above in the project settings, including Upstash, before any public launch. Also set a monthly spend limit in the Claude Console. Set `TINYCOURT_DAILY_CAP` too: the spend limit is the only hard ceiling, and the daily cap spreads that budget across the month so one busy day cannot use it all.

How each kind of run treats the rate limit:

| Run | Live verdicts need | Without Upstash |
|---|---|---|
| `npm run dev` | the key | per-instance memory limit |
| `npm run build && npm start` on your machine | the key, plus Upstash or `TINYCOURT_ALLOW_MEMORY_RATE_LIMIT=true` | 503, unless the opt-in is set |
| Vercel production **and preview** | the key and Upstash | 503, and the opt-in is ignored |
| Anywhere with `MOCK_VERDICT=true` | nothing | per-instance memory limit |

- **Local production build.** To try `npm start` with live verdicts and no Upstash, put `TINYCOURT_ALLOW_MEMORY_RATE_LIMIT=true` in `.env.local`. The limit then lives in that one process and resets on restart.
- **The opt-in is ignored on Vercel.** Vercel sets `VERCEL` on every deployment, and the app refuses the memory limit there even if the opt-in is set, so a copied `.env` cannot turn off the shared limit. The log says so.
- **Preview deployments are production builds** (`NODE_ENV=production`), so they follow the same rule. The recommended setup is to connect the Upstash store to **Production only** and set `MOCK_VERDICT=true` for Preview: previews then serve practice verdicts under a per-instance memory limit, spend nothing, and any live request there fails closed. Avoid scoping the store to Preview as well: previews run code from any branch with a token that can write the production store, share its counters (key prefix `tinycourt`) and its free-tier command quota, and if that quota runs out production fails closed too.
- **Daily cap.** The cap is a fixed window, so up to twice the cap can run across the UTC midnight boundary. A case refused by the cap gets a 503 with code `daily_cap` and `Retry-After` set to the time left until the counter resets (00:00 UTC with Upstash); the page tells the visitor when to file again. If the Claude API reports a spend limit or usage cap, that instance stops sending cases for 15 minutes (code `unavailable`). The page names no reopening time for that, because the app cannot know when the budget allows more, and it offers only "Edit the case" for limits, closures and configuration faults, where an immediate retry cannot succeed.
- **Upstash outages fail closed.** If Upstash errors or does not answer within 5 seconds, the case is refused with a 503 and the log names only the error type. Live traffic never falls back to the memory limit. (The Upstash client on its own lets requests through on a timeout; `lib/rateLimit.ts` turns that into a refusal.)
- **Practice site.** A deployment with `MOCK_VERDICT=true` needs neither the key nor Upstash. One that serves live verdicts without Upstash returns 503 for every case.

Not a real court. Extremely binding anyway.
