(function () {
  'use strict';

  const P = window.TentsLabPuzzle;
  if (!P) {
    throw new Error('TentsLabPuzzle module failed to load.');
  }

  // Standalone direct-tab preview gets the deep midnight ambient backdrop;
  // iframe embeds remain 100% transparent so the surrounding 3D chamber shines through.
  const params = new URLSearchParams(window.location.search);
  const forceEmbed = params.get('embed') === '1';
  let isTopWindow = true;
  try {
    isTopWindow = window.self === window.top;
  } catch {
    isTopWindow = false;
  }
  if (isTopWindow && !forceEmbed) {
    document.documentElement.classList.add('is-standalone');
  }

  const puzzle = P.ILLUSTRATIVE_PUZZLE;
  const size = puzzle.size;
  const treeSet = new Set(puzzle.trees.map((t) => P.keyOf(t.row, t.col)));
  const prefersReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // DOM references
  const consoleShell = document.getElementById('consoleShell');
  const boardShell = document.getElementById('boardShell');
  const boardShimmer = document.getElementById('boardShimmer');
  const boardGrid = document.getElementById('boardGrid');
  const boardOverlay = document.getElementById('boardOverlay');
  const stepCounter = document.getElementById('stepCounter');
  const modeBadge = document.getElementById('modeBadge');
  const narrationCard = document.getElementById('narrationCard');
  const narrationInner = document.getElementById('narrationInner');
  const stepTag = document.getElementById('stepTag');
  const reasonPill = document.getElementById('reasonPill');
  const stepHeading = document.getElementById('stepHeading');
  const stepNarration = document.getElementById('stepNarration');
  const checkPairing = document.getElementById('checkPairing');
  const checkPairingVal = document.getElementById('checkPairingVal');
  const checkSpacing = document.getElementById('checkSpacing');
  const checkSpacingVal = document.getElementById('checkSpacingVal');
  const checkCounts = document.getElementById('checkCounts');
  const checkCountsVal = document.getElementById('checkCountsVal');
  const stepDots = document.getElementById('stepDots');
  const btnPrev = document.getElementById('btnPrev');
  const btnNext = document.getElementById('btnNext');
  const btnUndo = document.getElementById('btnUndo');
  const btnReset = document.getElementById('btnReset');

  // State: stepIndex drives deterministic walkthrough replay.
  // manualHistory holds optional user cell trials layered cleanly on top;
  // Prev, Next, and Reset always clear manualHistory and replay deterministically.
  const state = {
    stepIndex: 0,
    focusedCell: { row: 0, col: 1 },
    manualHistory: [],
  };

  // Previous visual snapshot for diff-based targeted microinteractions
  const prev = {
    initialized: false,
    tentKeys: new Set(),
    rejectedKey: null,
    rowCounts: new Array(size).fill(0),
    colCounts: new Array(size).fill(0),
    rowExact: new Array(size).fill(false),
    colExact: new Array(size).fill(false),
    copySignature: '',
    wasComplete: false,
  };

  const cellButtons = new Map();
  const cellPieceSlots = new Map();
  const cellStateCache = new Map();
  const rowHeaders = [];
  const colHeaders = [];
  const dotButtons = [];
  let svgIdCounter = 0;

  function svgEl(tag, attrs) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  // Original crystalline botanical tree echoing Codex's opalescent forest
  function createTreeIcon() {
    svgIdCounter += 1;
    const gId = `tree-grad-${svgIdCounter}`;
    const svg = svgEl('svg', {
      viewBox: '0 0 48 48',
      class: 'piece-icon tree-icon',
      'aria-hidden': 'true',
      focusable: 'false',
    });

    const defs = svgEl('defs', {});
    const grad = svgEl('linearGradient', { id: gId, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
    grad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': '#9ffaf1' }));
    grad.appendChild(svgEl('stop', { offset: '55%', 'stop-color': '#38b5af' }));
    grad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': '#184e58' }));
    defs.appendChild(grad);
    svg.appendChild(defs);

    svg.appendChild(
      svgEl('ellipse', {
        cx: 24,
        cy: 42,
        rx: 12,
        ry: 2.8,
        fill: 'rgba(118, 235, 223, 0.22)',
      })
    );
    // Translucent crystal stem
    svg.appendChild(
      svgEl('polygon', {
        points: '22.4,32 25.6,32 26.2,42 21.8,42',
        fill: 'rgba(182, 236, 240, 0.55)',
      })
    );
    // Lower prism tier
    svg.appendChild(
      svgEl('polygon', {
        points: '24,18 9,35 39,35',
        fill: `url(#${gId})`,
        opacity: 0.78,
      })
    );
    // Middle prism tier
    svg.appendChild(
      svgEl('polygon', {
        points: '24,11 12.5,27.5 35.5,27.5',
        fill: `url(#${gId})`,
        opacity: 0.88,
      })
    );
    // Crown facet
    svg.appendChild(
      svgEl('polygon', {
        points: '24,3.5 15.5,19.5 32.5,19.5',
        fill: '#9ef9ef',
        opacity: 0.94,
      })
    );
    // Sculpted shadow facet on right half
    svg.appendChild(
      svgEl('polygon', {
        points: '24,3.5 24,35 39,35 32.5,19.5',
        fill: 'rgba(6, 26, 36, 0.28)',
      })
    );
    // Razor-thin luminous ridge along left edge
    svg.appendChild(
      svgEl('path', {
        d: 'M24 3.5 L15.5 19.5 M24 11 L12.5 27.5 M24 18 L9 35',
        stroke: '#e9ffff',
        'stroke-opacity': 0.72,
        'stroke-width': 1,
        'stroke-linecap': 'round',
        fill: 'none',
      })
    );
    return svg;
  }

  // Original holographic opalescent A-frame tent pavilion
  function createTentIcon(variant) {
    svgIdCounter += 1;
    const svg = svgEl('svg', {
      viewBox: '0 0 48 48',
      class: 'piece-icon tent-icon',
      'aria-hidden': 'true',
      focusable: 'false',
    });

    if (variant === 'solid' || variant === 'manual') {
      const leftId = `tent-l-${svgIdCounter}`;
      const rightId = `tent-r-${svgIdCounter}`;
      const doorId = `tent-d-${svgIdCounter}`;
      const defs = svgEl('defs', {});

      const gL = svgEl('linearGradient', { id: leftId, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
      gL.appendChild(svgEl('stop', { offset: '0%', 'stop-color': '#f3fcff' }));
      gL.appendChild(svgEl('stop', { offset: '62%', 'stop-color': '#a4f8ef' }));
      gL.appendChild(svgEl('stop', { offset: '100%', 'stop-color': '#6ad9d2' }));

      const gR = svgEl('linearGradient', { id: rightId, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
      gR.appendChild(svgEl('stop', { offset: '0%', 'stop-color': '#c7b8ff' }));
      gR.appendChild(svgEl('stop', { offset: '55%', 'stop-color': '#8f7cf2' }));
      gR.appendChild(svgEl('stop', { offset: '100%', 'stop-color': '#4d418c' }));

      const gD = svgEl('linearGradient', { id: doorId, x1: '50%', y1: '0%', x2: '50%', y2: '100%' });
      gD.appendChild(svgEl('stop', { offset: '0%', 'stop-color': '#181026' }));
      gD.appendChild(svgEl('stop', { offset: '100%', 'stop-color': '#f0a4cc', 'stop-opacity': '0.52' }));

      defs.append(gL, gR, gD);
      svg.appendChild(defs);

      svg.appendChild(
        svgEl('ellipse', {
          cx: 24,
          cy: 40.5,
          rx: 17,
          ry: 3.4,
          fill: 'rgba(182, 162, 255, 0.3)',
        })
      );
      // Crossed ridge poles
      svg.appendChild(
        svgEl('path', {
          d: 'M20.5 7.5 L27.5 17 M27.5 7.5 L20.5 17',
          stroke: '#d8e8f5',
          'stroke-opacity': 0.78,
          'stroke-width': 1.8,
          'stroke-linecap': 'round',
        })
      );
      // Left opalescent slope
      svg.appendChild(
        svgEl('polygon', {
          points: '24,10.5 6,39 24,39',
          fill: `url(#${leftId})`,
        })
      );
      // Right violet-prism slope
      svg.appendChild(
        svgEl('polygon', {
          points: '24,10.5 24,39 42,39',
          fill: `url(#${rightId})`,
        })
      );
      // Doorway with subtle rose inner lantern glow
      svg.appendChild(
        svgEl('polygon', {
          points: '24,22 17,39 31,39',
          fill: `url(#${doorId})`,
        })
      );
      // Inner soft lantern orb
      svg.appendChild(
        svgEl('circle', {
          cx: 24,
          cy: 34.5,
          r: 3.2,
          fill: '#ffd2ea',
          opacity: 0.78,
        })
      );
      // Base hairline
      svg.appendChild(
        svgEl('line', {
          x1: 5.5,
          y1: 39,
          x2: 42.5,
          y2: 39,
          stroke: '#effaff',
          'stroke-opacity': 0.68,
          'stroke-width': 1.3,
          'stroke-linecap': 'round',
        })
      );
      return svg;
    }

    const isReject = variant === 'reject';
    const strokeColor = isReject ? '#ffc0e1' : '#76ebdf';
    const fillColor = isReject
      ? 'rgba(240, 164, 204, 0.16)'
      : 'rgba(118, 235, 223, 0.12)';

    svg.appendChild(
      svgEl('polygon', {
        points: '24,11 7,38 41,38',
        fill: fillColor,
        stroke: strokeColor,
        'stroke-width': 2.2,
        'stroke-dasharray': isReject ? '4 2.5' : '5 3',
        'stroke-linejoin': 'round',
      })
    );
    svg.appendChild(
      svgEl('polygon', {
        points: '24,24 18,38 30,38',
        fill: 'none',
        stroke: strokeColor,
        'stroke-width': 1.4,
        'stroke-opacity': 0.75,
      })
    );
    if (isReject) {
      svg.appendChild(
        svgEl('path', {
          d: 'M12 14 L36 38 M36 14 L12 38',
          stroke: '#ffc0e1',
          'stroke-width': 2.6,
          'stroke-linecap': 'round',
        })
      );
    }
    return svg;
  }

  function formatStepNumber(n) {
    return String(n).padStart(2, '0');
  }

  function retriggerClass(el, className) {
    if (!el || prefersReduced) return;
    el.classList.remove(className);
    void el.offsetWidth;
    el.classList.add(className);
  }

  function triggerBoardShimmer() {
    retriggerClass(boardShimmer, 'is-sweeping');
  }

  function spawnGhost(btn, variant) {
    if (prefersReduced) return;
    const ghost = document.createElement('span');
    ghost.className = 'undo-ghost';
    ghost.setAttribute('aria-hidden', 'true');
    ghost.appendChild(createTentIcon(variant));
    btn.appendChild(ghost);
    window.setTimeout(() => {
      if (ghost.parentNode) ghost.remove();
    }, 280);
  }

  function buildBoard() {
    boardGrid.innerHTML = '';

    const corner = document.createElement('div');
    corner.className = 'corner-header';
    corner.setAttribute('role', 'presentation');
    corner.textContent = 'R/C';
    boardGrid.appendChild(corner);

    for (let c = 0; c < size; c += 1) {
      const colHead = document.createElement('div');
      colHead.className = 'count-header';
      colHead.setAttribute('role', 'columnheader');
      colHead.dataset.col = String(c);
      colHead.dataset.target = String(puzzle.colTargets[c]);
      colHead.innerHTML =
        `<span class="axis-label">C${c + 1}</span>` +
        `<span class="count-ratio">0/${puzzle.colTargets[c]}</span>` +
        `<span class="count-flag" aria-hidden="true"></span>`;
      colHeaders.push(colHead);
      boardGrid.appendChild(colHead);
    }

    for (let r = 0; r < size; r += 1) {
      const rowHead = document.createElement('div');
      rowHead.className = 'count-header';
      rowHead.setAttribute('role', 'rowheader');
      rowHead.dataset.row = String(r);
      rowHead.dataset.target = String(puzzle.rowTargets[r]);
      rowHead.innerHTML =
        `<span class="axis-label">R${r + 1}</span>` +
        `<span class="count-ratio">0/${puzzle.rowTargets[r]}</span>` +
        `<span class="count-flag" aria-hidden="true"></span>`;
      rowHeaders.push(rowHead);
      boardGrid.appendChild(rowHead);

      for (let c = 0; c < size; c += 1) {
        const key = P.keyOf(r, c);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cell';
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.style.setProperty('--r', String(r));
        btn.style.setProperty('--c', String(c));
        btn.setAttribute('role', 'gridcell');
        btn.setAttribute('tabindex', r === 0 && c === 1 ? '0' : '-1');

        const coordSpan = document.createElement('span');
        coordSpan.className = 'cell-coord';
        coordSpan.setAttribute('aria-hidden', 'true');
        coordSpan.textContent = `${r + 1},${c + 1}`;

        const slot = document.createElement('span');
        slot.className = 'piece-slot';

        const badge = document.createElement('span');
        badge.className = 'cell-badge';
        badge.setAttribute('aria-hidden', 'true');
        badge.hidden = true;

        btn.append(coordSpan, slot, badge);

        // Pre-populate persistent crystalline trees so gentle sway never resets between steps
        if (treeSet.has(key)) {
          const swayDur = (6.6 + ((r * 3 + c) % 4) * 0.45).toFixed(2) + 's';
          const swayDelay = (-1.1 * ((r + c * 2) % 5)).toFixed(2) + 's';
          btn.style.setProperty('--sway-dur', swayDur);
          btn.style.setProperty('--sway-delay', swayDelay);
          slot.appendChild(createTreeIcon());
          cellStateCache.set(key, 'tree');
        } else {
          cellStateCache.set(key, 'empty');
        }

        btn.addEventListener('click', () => onCellActivate(r, c));
        btn.addEventListener('focus', () => {
          state.focusedCell = { row: r, col: c };
          updateRovingTabIndex();
        });
        btn.addEventListener('keydown', (e) => onGridKeyDown(e, r, c));

        cellButtons.set(key, btn);
        cellPieceSlots.set(key, { slot, badge });
        boardGrid.appendChild(btn);
      }
    }

    if (!prefersReduced) {
      boardGrid.classList.add('is-entering');
      window.setTimeout(() => boardGrid.classList.remove('is-entering'), 900);
    }
  }

  function buildStepDots() {
    stepDots.innerHTML = '';
    puzzle.steps.forEach((step, idx) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'step-dot';
      if (step.kind === 'reject') dot.classList.add('is-reject');
      if (step.kind === 'complete') dot.classList.add('is-done');
      dot.setAttribute(
        'aria-label',
        `Step ${idx + 1} of ${puzzle.steps.length}: ${step.label}`
      );
      dot.addEventListener('click', () => goToStep(idx));
      dotButtons.push(dot);
      stepDots.appendChild(dot);
    });
  }

  function updateRovingTabIndex() {
    const focusKey = P.keyOf(state.focusedCell.row, state.focusedCell.col);
    for (const [k, btn] of cellButtons.entries()) {
      btn.setAttribute('tabindex', k === focusKey ? '0' : '-1');
    }
  }

  function focusCell(row, col) {
    const nr = Math.max(0, Math.min(size - 1, row));
    const nc = Math.max(0, Math.min(size - 1, col));
    state.focusedCell = { row: nr, col: nc };
    updateRovingTabIndex();
    const target = cellButtons.get(P.keyOf(nr, nc));
    if (target) target.focus();
  }

  function onGridKeyDown(event, row, col) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    switch (event.key) {
      case 'ArrowUp':
        event.preventDefault();
        focusCell(row - 1, col);
        break;
      case 'ArrowDown':
        event.preventDefault();
        focusCell(row + 1, col);
        break;
      case 'ArrowLeft':
        event.preventDefault();
        focusCell(row, col - 1);
        break;
      case 'ArrowRight':
        event.preventDefault();
        focusCell(row, col + 1);
        break;
      case 'Home':
        event.preventDefault();
        focusCell(row, 0);
        break;
      case 'End':
        event.preventDefault();
        focusCell(row, size - 1);
        break;
      default:
        break;
    }
  }

  function getActiveView() {
    const base = P.getStepState(puzzle, state.stepIndex);
    if (state.manualHistory.length === 0) {
      return {
        isManual: false,
        base,
        tents: base.tents,
        evaluation: base.evaluation,
        kind: base.step.kind,
        tag: `Step ${formatStepNumber(base.index + 1)} · ${base.step.label}`,
        heading: base.step.heading,
        narration: base.step.narration,
        candidate: base.step.candidate || null,
        rejected: base.step.rejected || null,
        rejectedCheck: base.rejectedCheck || null,
        candidateCheck: base.candidateCheck || null,
        undoneCell: base.step.undoneCell || null,
        activeCell: base.step.activeCell || null,
        highlightTree: base.step.highlightTree || null,
        reasonPill: buildWalkthroughPill(base),
        conflictCells: base.rejectedCheck ? base.rejectedCheck.conflicts : [],
        rowConflict: null,
        colConflict: null,
      };
    }

    const latest = state.manualHistory[state.manualHistory.length - 1];
    const evaluation = P.evaluateBoard(puzzle, latest.tents);
    return {
      isManual: true,
      base,
      tents: evaluation.tents,
      evaluation,
      kind: latest.kind,
      tag: latest.tag,
      heading: latest.heading,
      narration: latest.narration,
      candidate: latest.candidate || null,
      rejected: latest.rejected || null,
      rejectedCheck: latest.rejectedCheck || null,
      candidateCheck: null,
      undoneCell: latest.undoneCell || null,
      activeCell: latest.activeCell || null,
      highlightTree: latest.highlightTree || null,
      reasonPill: latest.reasonPill || null,
      conflictCells: latest.conflictCells || [],
      rowConflict:
        typeof latest.rowConflict === 'number' ? latest.rowConflict : null,
      colConflict:
        typeof latest.colConflict === 'number' ? latest.colConflict : null,
    };
  }

  function buildWalkthroughPill(base) {
    if (base.step.kind === 'reject' && base.rejectedCheck) {
      return { text: 'Diagonal touch', tone: 'danger' };
    }
    if (base.step.kind === 'candidate') {
      return { text: 'Checks pass', tone: 'info' };
    }
    if (base.step.kind === 'undo') {
      return { text: 'Reverted', tone: 'info' };
    }
    if (base.step.kind === 'complete') {
      return { text: 'Verified', tone: 'ok' };
    }
    return null;
  }

  function getReasonPillLabel(reasonCode) {
    switch (reasonCode) {
      case 'ADJACENT_DIAGONAL':
        return 'Diagonal touch';
      case 'ADJACENT_ORTHOGONAL':
        return 'Side-by-side';
      case 'ROW_FULL':
        return 'Row full';
      case 'COL_FULL':
        return 'Col full';
      case 'NO_ADJACENT_TREE':
        return 'No tree';
      case 'UNPAIRABLE':
        return 'Pairing clash';
      case 'OCCUPIED_TREE':
        return 'Tree cell';
      default:
        return 'Rule check';
    }
  }

  function onCellActivate(row, col) {
    const view = getActiveView();
    const coord = P.labelOf(row, col);
    const key = P.keyOf(row, col);
    const currentTents = view.tents;
    const isTree = treeSet.has(key);
    const tentIndex = currentTents.findIndex(
      (t) => t.row === row && t.col === col
    );

    if (isTree) {
      const pair = view.evaluation.pairing.pairs.find(
        (p) => p.tree.row === row && p.tree.col === col
      );
      const narration = pair
        ? `Tree ${coord} is paired orthogonally with the tent at ${P.labelOf(pair.tent.row, pair.tent.col)}.`
        : `Tree ${coord} still needs a tent directly above, below, left, or right.`;
      state.manualHistory.push({
        tents: currentTents.map((t) => ({ ...t })),
        kind: 'inspect',
        tag: `Inspect · ${coord}`,
        heading: `Tree at ${coord}`,
        narration,
        highlightTree: { row, col },
        reasonPill: pair
          ? { text: 'Paired', tone: 'ok' }
          : { text: 'Unpaired', tone: 'info' },
      });
      render();
      return;
    }

    if (tentIndex !== -1) {
      const nextTents = currentTents.filter((_, i) => i !== tentIndex);
      state.manualHistory.push({
        tents: nextTents,
        kind: 'undo',
        tag: `Manual · Removed ${coord}`,
        heading: `Removed tent at ${coord}`,
        narration: `Removed tent at ${coord}. Press Undo to restore it, or use Prev, Next, or Reset to replay the walkthrough.`,
        undoneCell: { row, col },
        reasonPill: { text: 'Removed', tone: 'info' },
      });
      render();
      return;
    }

    const check = P.validatePlacement(puzzle, currentTents, row, col);
    if (!check.valid) {
      state.manualHistory.push({
        tents: currentTents.map((t) => ({ ...t })),
        kind: 'manual-reject',
        tag: 'Manual · Rejected',
        heading: `Cannot place at ${coord}`,
        narration: check.reason,
        rejected: { row, col },
        rejectedCheck: check,
        conflictCells: check.conflicts || [],
        rowConflict:
          typeof check.rowConflict === 'number' ? check.rowConflict : null,
        colConflict:
          typeof check.colConflict === 'number' ? check.colConflict : null,
        reasonPill: { text: getReasonPillLabel(check.reasonCode), tone: 'danger' },
      });
      render();
      return;
    }

    const nextTents = [...currentTents.map((t) => ({ ...t })), { row, col }];
    const nextEval = P.evaluateBoard(puzzle, nextTents);
    if (nextEval.isComplete) {
      state.manualHistory.push({
        tents: nextTents,
        kind: 'complete',
        tag: 'Manual · Solved',
        heading: 'Valid completion',
        narration: `Placed ${coord}. All four trees pair orthogonally one-to-one, no tents touch, and every row and column count matches.`,
        activeCell: { row, col },
        highlightTree: check.pairedTree || null,
        reasonPill: { text: 'Verified', tone: 'ok' },
      });
    } else {
      state.manualHistory.push({
        tents: nextTents,
        kind: 'place',
        tag: `Manual · Placed ${coord}`,
        heading: `Placed tent at ${coord}`,
        narration: check.reason,
        activeCell: { row, col },
        highlightTree: check.pairedTree || null,
        reasonPill: { text: 'Valid move', tone: 'ok' },
      });
    }
    render();
  }

  function goToStep(index, options = {}) {
    state.manualHistory = [];
    state.stepIndex = Math.max(0, Math.min(puzzle.steps.length - 1, index));
    const focusTarget = puzzle.steps[state.stepIndex].focusCell;
    if (focusTarget) {
      state.focusedCell = { row: focusTarget.row, col: focusTarget.col };
    }
    if (options.shimmer) {
      triggerBoardShimmer();
    }
    render();
  }

  function handlePrev() {
    goToStep(P.getPreviousStepIndex(puzzle, state.stepIndex));
  }

  function handleNext() {
    goToStep(P.getNextStepIndex(puzzle, state.stepIndex));
  }

  function handleReset() {
    goToStep(P.getResetStepIndex(), { shimmer: true });
  }

  function handleUndo() {
    if (state.manualHistory.length > 0) {
      state.manualHistory.pop();
      render();
      return;
    }
    const current = P.getStepState(puzzle, state.stepIndex);
    if (current.step.kind === 'reject') {
      const undoIdx = puzzle.steps.findIndex((s) => s.kind === 'undo');
      if (undoIdx !== -1) {
        goToStep(undoIdx);
      }
    }
  }

  function cellCenterRelativeToShell(row, col) {
    const btn = cellButtons.get(P.keyOf(row, col));
    if (!btn) return null;
    const shellRect = boardShell.getBoundingClientRect();
    const cellRect = btn.getBoundingClientRect();
    return {
      x: cellRect.left - shellRect.left + cellRect.width / 2,
      y: cellRect.top - shellRect.top + cellRect.height / 2,
    };
  }

  function renderOverlay(view) {
    boardOverlay.innerHTML = '';
    const shellRect = boardShell.getBoundingClientRect();
    if (shellRect.width === 0 || shellRect.height === 0) return;
    boardOverlay.setAttribute(
      'viewBox',
      `0 0 ${shellRect.width} ${shellRect.height}`
    );

    const drawEdgeTether = (a, b, className, showDot) => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const x1 = a.x + dx * 0.34;
      const y1 = a.y + dy * 0.34;
      const x2 = a.x + dx * 0.66;
      const y2 = a.y + dy * 0.66;
      boardOverlay.appendChild(
        svgEl('line', { x1, y1, x2, y2, class: className })
      );
      if (showDot) {
        boardOverlay.appendChild(
          svgEl('circle', {
            cx: (a.x + b.x) / 2,
            cy: (a.y + b.y) / 2,
            r: 2.8,
            class: 'pair-dot',
          })
        );
      }
    };

    const tetherClass = view.evaluation.isComplete
      ? 'pair-line is-complete'
      : 'pair-line';

    for (const pair of view.evaluation.pairing.pairs) {
      const a = cellCenterRelativeToShell(pair.tree.row, pair.tree.col);
      const b = cellCenterRelativeToShell(pair.tent.row, pair.tent.col);
      if (!a || !b) continue;
      drawEdgeTether(a, b, tetherClass, true);
    }

    if (view.candidate && view.candidateCheck && view.candidateCheck.pairedTree) {
      const a = cellCenterRelativeToShell(
        view.candidateCheck.pairedTree.row,
        view.candidateCheck.pairedTree.col
      );
      const b = cellCenterRelativeToShell(view.candidate.row, view.candidate.col);
      if (a && b) {
        drawEdgeTether(a, b, 'pair-line is-preview', true);
      }
    }

    if (view.rejected && view.conflictCells.length > 0) {
      const from = cellCenterRelativeToShell(view.rejected.row, view.rejected.col);
      if (from) {
        for (const target of view.conflictCells) {
          if (target.row === view.rejected.row && target.col === view.rejected.col) {
            continue;
          }
          const to = cellCenterRelativeToShell(target.row, target.col);
          if (!to) continue;
          const dx = to.x - from.x;
          const dy = to.y - from.y;
          const x1 = from.x + dx * 0.29;
          const y1 = from.y + dy * 0.29;
          const x2 = from.x + dx * 0.71;
          const y2 = from.y + dy * 0.71;
          const mx = (from.x + to.x) / 2;
          const my = (from.y + to.y) / 2;
          boardOverlay.appendChild(
            svgEl('line', { x1, y1, x2, y2, class: 'conflict-halo' })
          );
          boardOverlay.appendChild(
            svgEl('line', { x1, y1, x2, y2, pathLength: 1, class: 'conflict-line' })
          );
          boardOverlay.appendChild(
            svgEl('polygon', {
              points: `${mx},${my - 5.5} ${mx + 5.5},${my} ${mx},${my + 5.5} ${mx - 5.5},${my}`,
              class: 'conflict-diamond',
            })
          );
        }
      }
    }
  }

  function renderHeaders(view) {
    view.evaluation.rowStatuses.forEach((status, r) => {
      const el = rowHeaders[r];
      el.dataset.status = status.status;
      el.classList.toggle('is-conflict', view.rowConflict === r);
      el.querySelector('.count-ratio').textContent = `${status.count}/${status.target}`;
      el.querySelector('.count-flag').textContent =
        status.status === 'exact'
          ? '✓'
          : status.status === 'over' || view.rowConflict === r
            ? '!'
            : '';

      if (prev.initialized && prev.rowCounts[r] !== status.count) {
        retriggerClass(el, 'anim-tick');
      }
      if (prev.initialized && !prev.rowExact[r] && status.status === 'exact') {
        retriggerClass(el, 'anim-satisfied');
      }
      prev.rowCounts[r] = status.count;
      prev.rowExact[r] = status.status === 'exact';

      const suffix =
        status.status === 'exact'
          ? 'target met'
          : status.status === 'over'
            ? 'exceeds target'
            : 'remaining';
      el.setAttribute(
        'aria-label',
        `Row ${r + 1}: ${status.count} of ${status.target} tents, ${suffix}`
      );
    });

    view.evaluation.colStatuses.forEach((status, c) => {
      const el = colHeaders[c];
      el.dataset.status = status.status;
      el.classList.toggle('is-conflict', view.colConflict === c);
      el.querySelector('.count-ratio').textContent = `${status.count}/${status.target}`;
      el.querySelector('.count-flag').textContent =
        status.status === 'exact'
          ? '✓'
          : status.status === 'over' || view.colConflict === c
            ? '!'
            : '';

      if (prev.initialized && prev.colCounts[c] !== status.count) {
        retriggerClass(el, 'anim-tick');
      }
      if (prev.initialized && !prev.colExact[c] && status.status === 'exact') {
        retriggerClass(el, 'anim-satisfied');
      }
      prev.colCounts[c] = status.count;
      prev.colExact[c] = status.status === 'exact';

      const suffix =
        status.status === 'exact'
          ? 'target met'
          : status.status === 'over'
            ? 'exceeds target'
            : 'remaining';
      el.setAttribute(
        'aria-label',
        `Column ${c + 1}: ${status.count} of ${status.target} tents, ${suffix}`
      );
    });
  }

  function renderCells(view) {
    const tentSet = new Set(view.tents.map((t) => P.keyOf(t.row, t.col)));
    const pairByTent = new Map();
    const pairByTree = new Map();
    for (const pair of view.evaluation.pairing.pairs) {
      pairByTent.set(P.keyOf(pair.tent.row, pair.tent.col), pair.tree);
      pairByTree.set(P.keyOf(pair.tree.row, pair.tree.col), pair.tent);
    }
    const conflictSet = new Set(
      view.conflictCells.map((c) => P.keyOf(c.row, c.col))
    );
    const nextRejectedKey = view.rejected
      ? P.keyOf(view.rejected.row, view.rejected.col)
      : null;

    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        const key = P.keyOf(r, c);
        const btn = cellButtons.get(key);
        const { slot, badge } = cellPieceSlots.get(key);
        const isTree = treeSet.has(key);
        const isTent = tentSet.has(key);
        const isCandidate =
          view.candidate && view.candidate.row === r && view.candidate.col === c;
        const isRejected =
          view.rejected && view.rejected.row === r && view.rejected.col === c;
        const isUndone =
          view.undoneCell && view.undoneCell.row === r && view.undoneCell.col === c;
        const isActive =
          view.activeCell && view.activeCell.row === r && view.activeCell.col === c;
        const isHighlightTree =
          view.highlightTree &&
          view.highlightTree.row === r &&
          view.highlightTree.col === c;
        const isConflictSource = isTent && conflictSet.has(key);

        const prevVisual = cellStateCache.get(key);
        const nextVisual = isTree
          ? 'tree'
          : isTent
            ? view.isManual
              ? 'tent-manual'
              : 'tent-solid'
            : isRejected
              ? 'reject'
              : isCandidate
                ? 'candidate'
                : 'empty';

        // Trigger smooth non-blocking ghost dissolve when clearing a tent or rejected attempt
        if (prev.initialized && nextVisual === 'empty') {
          if (prevVisual === 'tent-solid' || prevVisual === 'tent-manual') {
            spawnGhost(btn, 'solid');
          } else if (prevVisual === 'reject') {
            spawnGhost(btn, 'reject');
          }
        }

        // Only replace SVG slot content when visual kind changes so tree sway & steady tents never flicker
        if (!isTree && prevVisual !== nextVisual) {
          slot.innerHTML = '';
          if (nextVisual === 'tent-solid' || nextVisual === 'tent-manual') {
            slot.appendChild(createTentIcon(view.isManual ? 'manual' : 'solid'));
          } else if (nextVisual === 'reject') {
            slot.appendChild(createTentIcon('reject'));
          } else if (nextVisual === 'candidate') {
            slot.appendChild(createTentIcon('candidate'));
          }
        }
        cellStateCache.set(key, nextVisual);

        btn.classList.toggle('is-tree', isTree);
        btn.classList.toggle('is-highlight-tree', Boolean(isTree && isHighlightTree));
        btn.classList.toggle('is-tent', isTent);
        btn.classList.toggle('is-active', Boolean(isTent && isActive));
        btn.classList.toggle('is-manual', Boolean(isTent && view.isManual));
        btn.classList.toggle('is-conflict-source', Boolean(isConflictSource));
        btn.classList.toggle('is-complete-pop', Boolean(isTent && view.evaluation.isComplete));
        btn.classList.toggle('is-candidate', Boolean(!isTree && !isTent && isCandidate));
        btn.classList.toggle('is-rejected', Boolean(!isTree && !isTent && isRejected));
        btn.classList.toggle('is-undone', Boolean(!isTree && !isTent && !isRejected && !isCandidate && isUndone));

        // Materialize newly placed tents
        if (prev.initialized && isTent && !prev.tentKeys.has(key)) {
          retriggerClass(btn, 'anim-materialize');
        }
        // Refined rejection shake on newly triggered rejection cell
        if (prev.initialized && isRejected && prev.rejectedKey !== nextRejectedKey) {
          retriggerClass(btn, 'anim-reject');
        }

        // Corner status badge (color + symbol)
        badge.className = 'cell-badge';
        badge.hidden = true;
        badge.textContent = '';

        const labelParts = [`Row ${r + 1}, Column ${c + 1}`];

        if (isTree) {
          const pairedTent = pairByTree.get(key);
          if (pairedTent) {
            labelParts.push(
              `Tree, paired with tent ${P.labelOf(pairedTent.row, pairedTent.col)}`
            );
            badge.classList.add('badge-ok');
            badge.textContent = '✓';
            badge.hidden = false;
          } else {
            labelParts.push('Tree, awaiting an orthogonal tent');
          }
        } else if (isTent) {
          const pairedTree = pairByTent.get(key);
          if (pairedTree) {
            labelParts.push(
              `Tent placed, paired with tree ${P.labelOf(pairedTree.row, pairedTree.col)}`
            );
          } else {
            labelParts.push('Tent placed');
          }
          if (isConflictSource) {
            labelParts.push('conflicts with attempted placement');
          }
          if (view.evaluation.isComplete) {
            badge.classList.add('badge-ok');
            badge.textContent = '✓';
            badge.hidden = false;
          } else if (view.isManual) {
            badge.classList.add('badge-manual');
            badge.textContent = '•';
            badge.hidden = false;
          }
        } else if (isRejected) {
          badge.classList.add('badge-reject');
          badge.textContent = '×';
          badge.hidden = false;
          labelParts.push(
            view.rejectedCheck ? view.rejectedCheck.reason : 'Rejected placement'
          );
        } else if (isCandidate) {
          badge.classList.add('badge-candidate');
          badge.textContent = '?';
          badge.hidden = false;
          labelParts.push('Candidate tent placement, passes all rules');
        } else if (isUndone) {
          badge.classList.add('badge-undo');
          badge.textContent = '↶';
          badge.hidden = false;
          labelParts.push('Empty ground, previous rejected attempt undone');
        } else {
          labelParts.push('Empty ground, activate to try placing a tent');
        }

        btn.setAttribute('aria-label', labelParts.join('. '));
      }
    }

    prev.tentKeys = tentSet;
    prev.rejectedKey = nextRejectedKey;
    updateRovingTabIndex();
  }

  function renderChecks(view) {
    const ev = view.evaluation;
    const pairedTotal = ev.pairing.matchedCount;
    const totalTrees = puzzle.trees.length;
    checkPairingVal.textContent = `${pairedTotal}/${totalTrees}${ev.pairing.isPerfect ? ' ✓' : ''}`;
    checkPairing.dataset.state = ev.pairing.isPerfect
      ? 'ok'
      : ev.pairing.allTentsPaired
        ? 'neutral'
        : 'error';

    const hasRejectConflict =
      (view.kind === 'reject' || view.kind === 'manual-reject') &&
      view.rejectedCheck &&
      (view.rejectedCheck.reasonCode === 'ADJACENT_DIAGONAL' ||
        view.rejectedCheck.reasonCode === 'ADJACENT_ORTHOGONAL');

    if (!ev.noAdjacency || hasRejectConflict) {
      checkSpacingVal.textContent = 'Conflict!';
      checkSpacing.dataset.state = 'error';
    } else if (ev.tents.length >= 2) {
      checkSpacingVal.textContent = 'Clear ✓';
      checkSpacing.dataset.state = 'ok';
    } else {
      checkSpacingVal.textContent = 'Clear';
      checkSpacing.dataset.state = 'neutral';
    }

    const exactLines = ev.exactRows + ev.exactCols;
    const totalLines = puzzle.size * 2;
    checkCountsVal.textContent = `${exactLines}/${totalLines}${ev.allCountsExact ? ' ✓' : ''}`;
    checkCounts.dataset.state = ev.allCountsExact
      ? 'ok'
      : ev.overAny ||
          (view.rejectedCheck &&
            (view.rejectedCheck.reasonCode === 'ROW_FULL' ||
              view.rejectedCheck.reasonCode === 'COL_FULL'))
        ? 'error'
        : 'neutral';
  }

  function render() {
    const view = getActiveView();
    const total = puzzle.steps.length;

    consoleShell.dataset.complete = String(view.evaluation.isComplete);
    if (prev.initialized && !prev.wasComplete && view.evaluation.isComplete) {
      triggerBoardShimmer();
    }
    prev.wasComplete = view.evaluation.isComplete;

    stepCounter.textContent = `${formatStepNumber(state.stepIndex + 1)} / ${formatStepNumber(total)}`;
    modeBadge.hidden = !view.isManual;

    narrationCard.dataset.kind = view.kind;
    stepTag.textContent = view.tag;
    if (view.reasonPill) {
      reasonPill.hidden = false;
      reasonPill.textContent = view.reasonPill.text;
      reasonPill.dataset.tone = view.reasonPill.tone;
    } else {
      reasonPill.hidden = true;
      reasonPill.textContent = '';
    }
    stepHeading.textContent = view.heading;
    stepNarration.textContent = view.narration;

    const copySig = `${view.tag}|${view.heading}|${view.narration}`;
    if (prev.initialized && prev.copySignature !== copySig) {
      retriggerClass(narrationInner, 'anim-copy');
    }
    prev.copySignature = copySig;

    renderHeaders(view);
    renderCells(view);
    renderChecks(view);

    dotButtons.forEach((dot, idx) => {
      if (idx === state.stepIndex && !view.isManual) {
        dot.setAttribute('aria-current', 'step');
      } else {
        dot.removeAttribute('aria-current');
      }
    });

    btnPrev.disabled = state.stepIndex <= 0 && !view.isManual;
    btnNext.disabled = state.stepIndex >= total - 1 && !view.isManual;
    btnUndo.disabled =
      state.manualHistory.length === 0 && view.base.step.kind !== 'reject';
    btnReset.disabled = state.stepIndex === 0 && state.manualHistory.length === 0;

    prev.initialized = true;

    renderOverlay(view);
    window.requestAnimationFrame(() => renderOverlay(view));
  }

  function onGlobalKeyDown(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key.toLowerCase();
    if (key === '[') {
      event.preventDefault();
      handlePrev();
    } else if (key === ']') {
      event.preventDefault();
      handleNext();
    } else if (key === 'u' && !btnUndo.disabled) {
      event.preventDefault();
      handleUndo();
    } else if (key === 'r' && !btnReset.disabled) {
      event.preventDefault();
      handleReset();
    }
  }

  btnPrev.addEventListener('click', handlePrev);
  btnNext.addEventListener('click', handleNext);
  btnUndo.addEventListener('click', handleUndo);
  btnReset.addEventListener('click', handleReset);
  document.addEventListener('keydown', onGlobalKeyDown);

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => renderOverlay(getActiveView()));
    ro.observe(boardShell);
  }
  window.addEventListener('resize', () => renderOverlay(getActiveView()));

  buildBoard();
  buildStepDots();
  render();
})();
