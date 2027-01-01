# Frontend verification and integration

## What the presentation owns

The persistent WebGL canvas and its timeline own camera movement, lighting, scrolling and rendering. The spine mounts each `createPanel` group once. Each panel faces +Z, measures 3.2 × 1.8 scene units and exposes `update({ time, focus, hover })` and `dispose()`. Time is in seconds. Focus and hover are normalized. Updates must support pausing and reverse time. Keep glass edges translucent, the typography legible, and the HTML card controls and recovery reader usable without pointer input. Separate puzzle state from drawing.

The original rendering pipeline composites the opening and gallery and uses additional render passes during the descent and ending. The cleanup retained that pipeline. The content additions are in expanded notes, with the original card faces and team roster retained.

## Reproduce the checks

These commands assume an ordinary Git clone with both snapshot commits available, dependencies installed and Node.js 24. Run in PowerShell from the frontend root. Export only the game subtree into a fresh temporary directory. The exports remain separate and do not change Git branches.

```powershell
$work = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
$site = Join-Path $work 'site/DAA_CaseStudy'
$solver = Join-Path $work 'optimizer'
New-Item -ItemType Directory -Path $site,$solver | Out-Null
git archive --format=tar --output="$work/game.tar" be1dca6fda2e2e676b7d809dc172b2120f552812 -- beam-duel
git archive --format=tar --output="$work/solver.tar" 15af28074f9d5b24434f57b22c8ce261ffd5bdf7 -- beam-duel
tar -xf "$work/game.tar" -C $site
tar -xf "$work/solver.tar" -C $solver
npm run test:engine -- "$site/beam-duel" "$solver/beam-duel"
Push-Location "$site/beam-duel"
node --test tests/*.test.js
Pop-Location
Push-Location "$solver/beam-duel"
node --test tests/*.test.js
Pop-Location
npm run stage -- "$site"
python -m http.server 8097 --bind 127.0.0.1 --directory "$work/site"
```

With this separate server running, use another terminal to run the navigation test.

```sh
npm run test:routes -- http://127.0.0.1:8097/DAA_CaseStudy/
```

The staging utility accepts an empty directory or a directory containing only an existing game export. It writes the frontend beside the export and leaves the game and Lab files untouched. It refuses to overwrite an existing frontend. To preview just the presentation under a subdirectory, use a fresh empty destination instead. Set `PREVIEW_URL` to that site's root URL when running the visual tests.

## Results and limitations

| Check | Observed result |
| --- | --- |
| Presentation controls | Desktop and mobile smoke, card selection, expansion, keyboard, touch, reduced motion, retry, context loss, wheel and reverse navigation passed |
| Snapshot checks | 74 tests passed in the game and Backtracking export, 43 in the separate optimizer export. The suites share tests |
| Exhaustive comparison | 2,300 boards × 20 entry ports, 46,000 matching outcomes and normalized paths, 2,292 signatures |
| Independent candidate filter | Same 45 boards as Backtracking for T2 → L1 and L3 → B2, all distinguishable |
| Branch and Bound | OPTIMAL with both bounds equal to four additional beams for that clue pair |
| Combined navigation | Presentation ending → match setup → game → Lab → 45 candidates at all four sizes |
| Visual checks | 15 captures per viewport at 1920 × 1080, 1366 × 768, 1280 × 720 and 390 × 844. All 60 pairs matched exactly against checkpoint `c9a82fb` |

The baseline and final checks fixed browser randomness and scrolled to the same timeline positions. The baseline ran against the local source and the final against the staged standalone site under a repository prefix. Chromium used SwiftShader. Physical GPU performance, other browser engines and a live Pages deployment remain unverified. Separate combined-preview captures establish navigation only. They are outside the visual equivalence comparison.

## Beam trace conventions

The original numeric input covers T1–T5. All 11,500 supported shots matched the reference before extending the tracer to accept full port labels. The presentation uses zero-based (x, y) pairs. The engine numbers cells row-major and exposes one-based (row, column). Convert to (column − 1, row − 1). The engine reports HIT, REFLECTION or EXIT plus a port. The card displays Hit, Reflection or the port alone.

For a hit, the engine records the absorbing cell separately. The presentation draws through to that ball's center. For immediate reflection it draws a half-cell segment to the boundary and back. The engine records the outside start and reflection cause. The drawing omits the engine's turn metadata. Its fixed segment pool is sized for the five illustrated traces. The educational tracer assumes valid layouts and is not a game input validator. No outcome discrepancies were observed. During final integration, adapt the engine's detailed trace at this drawing boundary and retain the exhaustive comparison. Never display secret paths during live play.

## Final integration checklist

- Keep the existing game, Algorithm Lab and solver histories separate until integration is approved. Verify both real solver registrations against the final shared contracts. The tested game snapshot enables Backtracking. The optimizer was exercised separately.
- At integration, recheck the two historical reports `currentreport.md` and `daa_evaluation_report.md`. Both were absent from the frontend and shared blob `9e663cb5c83f4845f650042f7da3ce680af3722f` in the inspected upstream tree. If still identical, retain one under `docs/archive/early-game-evaluation.md` with its original authorship, context and a preliminary-research notice. Retire the duplicate then. Those reports cover other specifications and do not supply the results above.
- Verify the staged artifact at the intended host prefix, including the Three.js modules, font licenses and both game entry points. Run the tests on the faculty presentation hardware.

## Development attribution

Earlier project planning assigned work to Codex and Antigravity. Codex assisted with the frontend cleanup, documentation and verification. Some game development commits record Claude co-authorship. The Git history preserves those records. Phase assignments in the README describe responsibilities rather than proof of authorship. Confirm the institution's required disclosure format before submission.
