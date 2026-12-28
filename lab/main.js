(function () {
  'use strict';

  const P = window.TentsLabPuzzle;
  if (!P) {
    throw new Error('TentsLabPuzzle module failed to load.');
  }

  const puzzle = P.ILLUSTRATIVE_PUZZLE;
  const size = puzzle.size;
  const treeSet = new Set(puzzle.trees.map((t) => P.keyOf(t.row, t.col)));

  // DOM references
  const boardShell = document.getElementById('boardShell');
  const boardGrid = document.getElementById('boardGrid');
  const boardOverlay = document.getElementById('boardOverlay');
  const stepCounter = document.getElementById('stepCounter');
  const modeBadge = document.getElementById('modeBadge');
  const narrationCard = document.getElementById('narrationCard');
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

  // Application state:
  // stepIndex drives deterministic walkthrough replay.
  // manualHistory holds optional user cell trials layered cleanly on top;
  // Prev, Next, and Reset always clear manualHistory and replay deterministically.
  const state = {
    stepIndex: 0,
    focusedCell: { row: 0, col: 1 },
    manualHistory: [],
  };

  // Cached DOM nodes for cells & headers
  const cellButtons = new Map();
  const rowHeaders = [];
  const colHeaders = [];
  const dotButtons = [];

  function svgEl(tag, attrs) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  function createTreeIcon() {
    const svg = svgEl('svg', {
      viewBox: '0 0 48 48',
      class: 'piece-icon',
      'aria-hidden': 'true',
      focusable: 'false',
    });
    svg.appendChild(
      svgEl('ellipse', {
        cx: 24,
        cy: 42,
        rx: 13,
        ry: 3.2,
        fill: 'rgba(2, 12, 14, 0.5)',
      })
    );
    svg.appendChild(
      svgEl('rect', {
        x: 21,
        y: 33,
        width: 6,
        height: 9,
        rx: 1.5,
        fill: '#6c4932',
      })
    );
    svg.appendChild(
      svgEl('polygon', {
        points: '24,18 9,36 39,36',
        fill: '#134941',
      })
    );
    svg.appendChild(
      svgEl('polygon', {
        points: '24,11 12,28 36,28',
        fill: '#1c6053',
      })
    );
    svg.appendChild(
      svgEl('polygon', {
        points: '24,4 15,20 33,20',
        fill: '#2b7d6b',
      })
    );
    // Subtle sunlit ridge on left slope matching the forest lighting
    svg.appendChild(
      svgEl('polygon', {
        points: '24,4 15,20 24,20',
        fill: 'rgba(176, 232, 214, 0.16)',
      })
    );
    return svg;
  }

  function createTentIcon(variant) {
    const svg = svgEl('svg', {
      viewBox: '0 0 48 48',
      class: 'piece-icon',
      'aria-hidden': 'true',
      focusable: 'false',
    });

    if (variant === 'solid' || variant === 'manual') {
      svg.appendChild(
        svgEl('ellipse', {
          cx: 24,
          cy: 40,
          rx: 17,
          ry: 3.5,
          fill: 'rgba(255, 148, 52, 0.25)',
        })
      );
      // Crossed ridge poles
      svg.appendChild(
        svgEl('path', {
          d: 'M21 8 L27 17 M27 8 L21 17',
          stroke: '#7c4c2e',
          'stroke-width': 2.2,
          'stroke-linecap': 'round',
        })
      );
      // Left lit panel
      svg.appendChild(
        svgEl('polygon', {
          points: '24,11 6,39 24,39',
          fill: '#ffd085',
        })
      );
      // Right warm amber panel
      svg.appendChild(
        svgEl('polygon', {
          points: '24,11 24,39 42,39',
          fill: '#ff9d3b',
        })
      );
      // Glowing tent doorway
      svg.appendChild(
        svgEl('polygon', {
          points: '24,22 17,39 31,39',
          fill: '#472112',
        })
      );
      // Warm rim on doorway
      svg.appendChild(
        svgEl('polygon', {
          points: '24,22 24,39 31,39',
          fill: 'rgba(255, 152, 54, 0.28)',
        })
      );
      // Bottom base line for crisp silhouette
      svg.appendChild(
        svgEl('line', {
          x1: 5,
          y1: 39,
          x2: 43,
          y2: 39,
          stroke: '#fff4da',
          'stroke-opacity': 0.55,
          'stroke-width': 1.5,
          'stroke-linecap': 'round',
        })
      );
      return svg;
    }

    const isReject = variant === 'reject';
    const strokeColor = isReject ? '#ff7769' : '#ffae56';
    const fillColor = isReject
      ? 'rgba(255, 119, 105, 0.16)'
      : 'rgba(255, 174, 86, 0.14)';

    svg.appendChild(
      svgEl('polygon', {
        points: '24,11 7,38 41,38',
        fill: fillColor,
        stroke: strokeColor,
        'stroke-width': 2.6,
        'stroke-dasharray': isReject ? '4 2.5' : '5 3',
        'stroke-linejoin': 'round',
      })
    );
    svg.appendChild(
      svgEl('polygon', {
        points: '24,24 18,38 30,38',
        fill: 'none',
        stroke: strokeColor,
        'stroke-width': 1.8,
        'stroke-opacity': 0.8,
      })
    );
    if (isReject) {
      svg.appendChild(
        svgEl('path', {
          d: 'M12 14 L36 38 M36 14 L12 38',
          stroke: '#ff7769',
          'stroke-width': 3,
          'stroke-linecap': 'round',
        })
      );
    }
    return svg;
  }

  function formatStepNumber(n) {
    return String(n).padStart(2, '0');
  }

  function buildBoard() {
    boardGrid.innerHTML = '';

    // Top-left corner spacer
    const corner = document.createElement('div');
    corner.className = 'corner-header';
    corner.setAttribute('role', 'presentation');
    corner.textContent = 'R/C';
    boardGrid.appendChild(corner);

    // Column headers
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

    // Rows + cells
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
        btn.setAttribute('role', 'gridcell');
        btn.setAttribute('tabindex', r === 0 && c === 1 ? '0' : '-1');

        btn.addEventListener('click', () => onCellActivate(r, c));
        btn.addEventListener('focus', () => {
          state.focusedCell = { row: r, col: c };
          updateRovingTabIndex();
        });
        btn.addEventListener('keydown', (e) => onGridKeyDown(e, r, c));

        cellButtons.set(key, btn);
        boardGrid.appendChild(btn);
      }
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

    // Clicking an existing tent removes it in manual mode so learners can experiment & undo.
    if (tentIndex !== -1) {
      const nextTents = currentTents.filter((_, i) => i !== tentIndex);
      state.manualHistory.push({
        tents: nextTents,
        kind: 'undo',
        tag: `Manual · Removed ${coord}`,
        heading: `Removed tent at ${coord}`,
        narration: `Removed tent at ${coord}. Press Undo to bring it back, or use Next, Previous, or Reset to replay the walkthrough.`,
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
        tag: `Manual · Rejected`,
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
        tag: `Manual · Solved`,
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

  function goToStep(index) {
    state.manualHistory = [];
    state.stepIndex = Math.max(0, Math.min(puzzle.steps.length - 1, index));
    const focusTarget = puzzle.steps[state.stepIndex].focusCell;
    if (focusTarget) {
      state.focusedCell = { row: focusTarget.row, col: focusTarget.col };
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
    goToStep(P.getResetStepIndex());
  }

  function handleUndo() {
    if (state.manualHistory.length > 0) {
      state.manualHistory.pop();
      render();
      return;
    }
    // In walkthrough mode, Undo from the rejected step advances deterministically to the Undo step.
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

    // Draw orthogonal tree-tent pairing tethers across the shared cell edge
    function drawEdgeTether(a, b, className, showDot) {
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
    }

    for (const pair of view.evaluation.pairing.pairs) {
      const a = cellCenterRelativeToShell(pair.tree.row, pair.tree.col);
      const b = cellCenterRelativeToShell(pair.tent.row, pair.tent.col);
      if (!a || !b) continue;
      drawEdgeTether(a, b, 'pair-line', true);
    }

    // Draw preview tether on candidate step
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

    // Draw conflict connector across the shared touching corner/edge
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
          const x1 = from.x + dx * 0.24;
          const y1 = from.y + dy * 0.24;
          const x2 = from.x + dx * 0.76;
          const y2 = from.y + dy * 0.76;
          const mx = (from.x + to.x) / 2;
          const my = (from.y + to.y) / 2;
          boardOverlay.appendChild(
            svgEl('line', {
              x1,
              y1,
              x2,
              y2,
              class: 'conflict-halo',
            })
          );
          boardOverlay.appendChild(
            svgEl('line', {
              x1,
              y1,
              x2,
              y2,
              class: 'conflict-line',
            })
          );
          boardOverlay.appendChild(
            svgEl('polygon', {
              points: `${mx},${my - 6} ${mx + 6},${my} ${mx},${my + 6} ${mx - 6},${my}`,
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
        status.status === 'exact' ? '✓' : status.status === 'over' || view.rowConflict === r ? '!' : '';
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
        status.status === 'exact' ? '✓' : status.status === 'over' || view.colConflict === c ? '!' : '';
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

    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        const key = P.keyOf(r, c);
        const btn = cellButtons.get(key);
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

        btn.className = 'cell';
        btn.innerHTML = '';

        const coordSpan = document.createElement('span');
        coordSpan.className = 'cell-coord';
        coordSpan.setAttribute('aria-hidden', 'true');
        coordSpan.textContent = `${r + 1},${c + 1}`;
        btn.appendChild(coordSpan);

        const labelParts = [`Row ${r + 1}, Column ${c + 1}`];

        if (isTree) {
          btn.classList.add('is-tree');
          if (isHighlightTree) btn.classList.add('is-highlight-tree');
          btn.appendChild(createTreeIcon());
          const pairedTent = pairByTree.get(key);
          if (pairedTent) {
            labelParts.push(
              `Tree, paired with tent ${P.labelOf(pairedTent.row, pairedTent.col)}`
            );
            const badge = document.createElement('span');
            badge.className = 'cell-badge badge-ok';
            badge.setAttribute('aria-hidden', 'true');
            badge.textContent = '✓';
            btn.appendChild(badge);
          } else {
            labelParts.push('Tree, awaiting an orthogonal tent');
          }
        } else if (isTent) {
          btn.classList.add('is-tent');
          if (isActive) btn.classList.add('is-active');
          if (isConflictSource) btn.classList.add('is-conflict-source');
          if (view.isManual) btn.classList.add('is-manual');
          if (view.evaluation.isComplete) btn.classList.add('is-complete-pop');
          btn.appendChild(createTentIcon(view.isManual ? 'manual' : 'solid'));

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
            const badge = document.createElement('span');
            badge.className = 'cell-badge badge-ok';
            badge.setAttribute('aria-hidden', 'true');
            badge.textContent = '✓';
            btn.appendChild(badge);
          } else if (view.isManual) {
            const badge = document.createElement('span');
            badge.className = 'cell-badge badge-manual';
            badge.setAttribute('aria-hidden', 'true');
            badge.textContent = '•';
            btn.appendChild(badge);
          }
        } else if (isRejected) {
          btn.classList.add('is-rejected');
          btn.appendChild(createTentIcon('reject'));
          const badge = document.createElement('span');
          badge.className = 'cell-badge badge-reject';
          badge.setAttribute('aria-hidden', 'true');
          badge.textContent = '×';
          btn.appendChild(badge);
          labelParts.push(
            view.rejectedCheck
              ? view.rejectedCheck.reason
              : 'Rejected placement'
          );
        } else if (isCandidate) {
          btn.classList.add('is-candidate');
          btn.appendChild(createTentIcon('candidate'));
          const badge = document.createElement('span');
          badge.className = 'cell-badge badge-candidate';
          badge.setAttribute('aria-hidden', 'true');
          badge.textContent = '?';
          btn.appendChild(badge);
          labelParts.push('Candidate tent placement, passes all rules');
        } else if (isUndone) {
          btn.classList.add('is-undone');
          const badge = document.createElement('span');
          badge.className = 'cell-badge badge-undo';
          badge.setAttribute('aria-hidden', 'true');
          badge.textContent = '↶';
          btn.appendChild(badge);
          labelParts.push('Empty ground, previous rejected attempt undone');
        } else {
          labelParts.push('Empty ground, activate to try placing a tent');
        }

        btn.setAttribute('aria-label', labelParts.join('. '));
      }
    }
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

    // Schedule overlay geometry after layout settles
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
