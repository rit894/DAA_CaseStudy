# Beam Duel | Group 10

**Every Beam Leaves a Clue.** A Design and Analysis of Algorithms case study about finding three hidden balls from the paths of beams. Two human players share a device and the same public observations. Each tries to be the first to identify a layout consistent with the hidden board's full behavior.

This branch contains the cinematic presentation and its tests. The playable game and Algorithm Lab are separate components. The presentation can be run on its own. Its ending says **Game coming soon** unless a combined site has been staged.

## Run the presentation

Use Node.js 24, npm and Python 3.11 or compatible versions. Install the pinned packages from the repository root in a fresh checkout.

```sh
npm ci
npm start
```

Open [the local presentation](http://127.0.0.1:8094/). Scroll forward or backward, drag to rotate, or select **View cards** to go straight to the spine. Use the left and right arrow keys on the cards, Enter to expand a card, and Escape to return. **Pause motion** and the system reduced-motion preference support stepwise navigation. Open a card for its full explanation.

| Route relative to the site root | Destination |
| --- | --- |
| `./` or `experience/` | Reflective BD opening |
| `experience/#spine`, `#team` | First glass card and group roster |
| `experience/#board`, `#rules` | 3D board and five beam examples |
| `experience/#reviews` | Search algorithms and future reviews |
| `experience/#descent`, `#ending` | Water, pendant and ending |
| `beam-duel/`, `beam-duel/lab/` | Game and Algorithm Lab in the combined site |

## Rules and mathematical model

A shot starts at one of twenty ports on a 5 × 5 grid. T and B count columns from the left. L and R count rows from the top. Each side is numbered 1–5.

1. Check directly ahead first. A ball there absorbs the beam even if a diagonal is occupied.
2. At entry, a ball beside the entrance reflects the beam immediately.
3. Inside the board, one forward diagonal turns the beam 90° away. Two reverse it. Recheck from the same cell after turning.
4. Otherwise advance. Returning through the entry port means reflection. Any other exit identifies that port.

Clues are public. Guesses are private. A wrong guess costs the player their next turn. The game accepts a layout with the same full signature as the secret, even if the positions differ.

There are **C(25, 3) = 2,300** unordered placements. A signature is the ordered list of outcomes from all 20 ports. Exhaustive enumeration gives **2,292 distinct signatures**. Consequently, even all available observations cannot always recover the unique physical layout.

## Algorithm reviews

| Review | Question and method | Status |
| --- | --- | --- |
| 1 | Backtracking enumerates consistent layouts. It prunes impossible ball counts, insufficient space and definite contradictions. Unknown cells defer a decision. | Solver verified against a separate game snapshot |
| 1 | Branch and Bound chooses a port to minimize worst-case additional beams. Group layouts by signature, split by outcome and bound the cost of the remaining decision tree. | Separate solver snapshot tested. Shared Lab wiring remains an integration check |
| 2 | Dynamic Programming would reuse repeated search states keyed by remaining signatures and available ports. The memory requirement grows with the number of stored states. | Planned |
| 3 | Greedy would choose a quick local split. Divide and Conquer would generate compatible regional placements, then check clues on the whole board. | Planned |

For k signatures and a maximum of M possible outcomes on any available shot, a lower bound is ⌈log_M k⌉ when M > 1. A feasible strategy gives an upper bound. The tested solver uses a greedy rollout to obtain it. The standalone Greedy comparison remains planned. Backtracking answers which boards remain possible. Branch and Bound answers which shot to take next.

### Separate validation scenarios

- **Beam physics** uses (row, column) positions (1,5), (3,3), (5,1). T3 hits, T2 exits at L2 and T4 reflects.
- **Algorithm evaluation** uses T2 → L1 and L3 → B2 on a different board. The filter leaves 45 arrangements in 45 signature classes. The reduction is 100 × (1 − 45/2,300) ≈ 98.04%. For this state, the tested lower and upper bounds agree at four additional beams in the worst case. This number counts shots.

## Team responsibilities

| Member | Assigned phases |
| --- | --- |
| Rithwik VN | 0–2 |
| Yashika N (Yash) | 3–5 |
| Manasa M (MNSS) | 6–7 |
| Rithanya (Rithu) | 8–9 |

These are assignments. Consult commit authors, co-author trailers and PR reviews for recorded contributions. [Project notes](docs/verification.md) describe technical decisions, assistance and verification limits.

## Repository layout and tools

- `index.html` forwards query strings and fragments to the experience.
- `experience/` contains the ES modules, Three.js rendering, GLSL shaders, card text, navigation, beam traces and HTML controls.
- `scripts/` contains the Python preview server, local file launcher and static-site staging utility.
- `tests/presentation/` contains Playwright checks and a deterministic screenshot comparison.
- `tests/integration/` compares external engine snapshots and checks combined navigation.
- `docs/` records the validation method and integration requirements.

## Testing

Install Chromium for the local Playwright Core version with `npx playwright-core install chromium`. Leave `npm start` running and use another terminal from the project root.

```sh
npm test
npm run test:presentation
npm run test:visual -- .verification/before
npm run test:visual -- .verification/after .verification/before
```

Use a fresh baseline before changing the presentation. Compare on the same machine and browser. Screenshots are local artifacts. The full presentation suite includes recovery tests that intentionally interrupt a module request or WebGL context. See [verification and integration](docs/verification.md) for separate engine and combined-route tests.

## Static hosting, game and Lab

Run `npm run stage` to prepare a fresh `dist/` containing the presentation, its required Three.js files, font and licenses. Publish only the staged contents as a Pages artifact if deployment is separately approved. Relative URLs work under a repository prefix. Direct hosting of a raw checkout lacks the ignored npm dependencies.

For a combined preview, follow the isolated export instructions in [project notes](docs/verification.md). Select **Enter Beam Duel** at the ending, start a match and choose **Open Algorithm Lab**. In the Lab, choose the main demonstration and run Backtracking. The frontend branch contains neither the game source nor the shared Lab. Browser checks use software WebGL and do not establish physical-device performance.
