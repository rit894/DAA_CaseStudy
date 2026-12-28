# Tents & Trees | Nine-phase plan

Use the 46-second recording for pacing and depth. Make original artwork. Keep the current site and lab available during prototyping. Work locally without publishing. This plan supersedes the earlier Phase 2B assignment.

| Phase | Owner | Deliverable and review test |
|---|---|---|
| 1 | Codex | Build /experience/ with a persistent canvas, reversible scroll, reduced motion and a reflective T&T ring. The crossed strands should separate in profile. |
| 2 | Antigravity | Build three glass gallery panels. Test legibility against moving geometry. Follow the brief below. |
| 3 | Codex | Recreate the sense of scale at 13–18 seconds. Turn the ring edge-on, pull back through particles and sweep past the lens. Scrub both ways without a jump. |
| 4 | Codex | Model a short crystalline spine with articulated vertebrae and layered flowers. Mount the panels along a spiral. The sculpture must read with the panels and particles hidden. |
| 5 | Antigravity | Add hover, keyboard focus, selection and accessible HTML controls to the gallery. Closing a panel restores focus. |
| 6 | Antigravity | Adapt the existing lab to the chamber. Preserve manual play, rejection reasons, undo, reset and the verified example. Test touch and keyboard at 320×400 and 640×480. |
| 7 | Codex | Extend the gallery into the suspended chamber, mount the lab iframe and return through particles to the ring. Preserve position on exit. |
| 8 | Antigravity | Build the explanation and trace view from confirmed coursework. Link each placement and rejection to its rule. Label illustrative data and omit unsupported results. |
| 9 | Codex | Integrate and test offline, desktop, portrait, keyboard, fallback and reduced motion. Measure load and frame times and prepare the reviewed entry page. |

## Parallel schedule

Start 1 and 2 together. Codex can build 3 and the sculpture in 4 independently. Integrate 2 into 4, then stop for the user's visual review of the ring, transition, sculpture and three panels. Keep the main page unchanged.

After approval, start 5 and 7 together. Use the existing lab until 6 lands. Antigravity proceeds from 5 to 6 to 8. Confirm the actual problem and algorithm before 8. Run 9 after 7 and 8.

## Antigravity assignment for Phase 2 only

Work in D:\DAA_CaseStudy. Inspect the repo first. Create only gallery/ files. Preserve lab/ and leave experience/, root files and dependencies to Codex. No installs, CDN, push or publishing.

Build a standalone /gallery/index.html preview and gallery/panel.js. Import three via an import map mapping three to /node_modules/three/build/three.module.js. Export createPanel({ title, subtitle }) as an ES module returning { group, update, dispose }. group is a THREE.Group centered at the origin facing +Z, 3.2 × 1.8 units. Codex controls its outer transforms, camera, lighting and scroll. update({ time, focus, hover }) takes seconds and two normalized values from 0 to 1. Support reverse and paused time. dispose() frees owned resources. Keep the renderer, camera, listeners and animation loop in the standalone demo, outside panel.js.

Use three sample titles The puzzle, Placement rules and Walkthrough. Make a fine luminous bevel, tinted translucent surface, subtle depth and a different original graphic on each. Use charcoal, cyan, violet and restrained rose. Keep the center readable and edges translucent. Show one front panel and two oblique neighbors over moving test geometry. Include HTML equivalents and reduced motion.

Test desktop and portrait. Report preview URL, files, screenshots if possible, console errors and limitations. Stop after Phase 2 for integrated review.
