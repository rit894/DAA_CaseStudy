export const chapters=[
 ['BEAM DUEL','Every Beam Leaves a Clue.'],
 ['Group 10',[
   'Rithwik VN  CB.SC.U4CSE25361',
   'YASHIKA N   CB.SC.U4CSE25365',
   'MANASA M    CB.SC.U4CSE25336',
   'RITHANYA    CB.SC.U4CSE25345'
 ].join('\n')],
 ['The board','Two players. One device. Three hidden balls on a 5×5 board.'],
 ['Beam rules','Fire a beam. Read the clue.'],
 ['Review 1','Backtracking finds possible boards. Branch and Bound chooses a beam.'],
 ['Review 2','Planned · Dynamic Programming reuses repeated states.'],
 ['Review 3','Planned · Greedy and Divide and Conquer']
]

export const notes=[
 'Group 10 · Assigned responsibilities\nRithwik — Phases 0–2\nYash — Phases 3–5\nMNSS — Phases 6–7\nRithu — Phases 8–9\n\nThese are phase assignments. The Git history records individual contributions.',
 'BEAM DUEL',
 'Where are the three hidden balls? Choose three of 25 squares. Order does not matter, so there are 25 × 24 × 23 / 6 = 2,300 layouts.\n\nFire from one of 20 ports. T1–T5 run along the top, R1–R5 down the right, B1–B5 along the bottom and L1–L5 down the left.\n\nBoth players see the clues. Each guesses the ball positions privately. A wrong guess costs the player their next turn.\n\nA signature lists the outcomes of all 20 shots. Only 2,292 signatures exist. Different layouts with identical signatures cannot be distinguished by firing more beams. The game accepts either equivalent guess. The demonstration reveals the balls to explain each beam.',
 'A shot returns Hit, Reflection or an exit port.\n\nCheck directly ahead first. A ball there absorbs the beam, even when a diagonal ball is present. A ball beside the entrance reflects an incoming beam immediately.\n\nInside the board, one ball diagonally ahead turns the beam 90° away. Balls on both forward diagonals reverse it. Scroll through the examples on the card.\n\nSeparate physics check · Place balls at (1,5), (3,3) and (5,1), counting rows then columns from 1. T3 hits, T2 leaves at L2, and T4 reflects.',
 'Backtracking · Where could the balls be?\nDecide whether each cell contains a ball. Abandon a branch when it has too many balls, too few cells left, or a definite contradiction with a clue. If a beam depends on an undecided cell, wait. Keep every consistent layout.\n\nBranch and Bound · Which beam next?\nGroup indistinguishable layouts. Choose a shot that minimizes the worst-case number of additional beams needed to identify the signature. For k signatures and at most M outcomes per shot, at least ⌈log_M k⌉ shots are needed when M > 1. A feasible sequence of splits gives an upper bound. Skip branches that cannot improve it.\n\nEvaluation · A different board\nT2 → L1 and L3 → B2 leave 45 layouts with 45 signatures, a 98.04% reduction from 2,300. The lower and upper bounds meet at four additional beams in the worst case. This result applies to these clues only.\n\nDifferent branches can revisit the same state. That repeated work motivates Review 2.',
 'Dynamic Programming · What can we reuse?\nA different order of clues can leave the same candidate layouts and the same available shots. Save the Branch and Bound result for that state and reuse it when the state recurs.\n\nAs the candidate set grows, storing more states needs more memory. That motivates a quicker, local choice in Review 3.',
 'Greedy · Which shot helps right now?\nOne option is to choose a port by how well its possible clues split the current candidates. This avoids storing a search over future choices, but a good immediate split need not give the best sequence.\n\nDivide and Conquer · How can we split generation?\nDivide the board into regions. Generate partial placements for each possible allocation of the three balls. Combine compatible parts, then check every clue on the whole board because a beam can cross regions.'
]
