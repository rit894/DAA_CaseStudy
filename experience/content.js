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
 'Group 10',
 'BEAM DUEL',
 'Fire from one of 20 ports. T1–T5 run along the top, R1–R5 down the right, B1–B5 along the bottom and L1–L5 down the left.\n\nBoth players see the clues. Each guesses the ball positions privately. A wrong guess costs the player their next turn.\n\nThe demonstration reveals the balls so you can follow each beam.',
 'A shot returns Hit, Reflection or an exit port.\n\nCheck directly ahead first. A ball there absorbs the beam, even when a diagonal ball is present. A ball beside the entrance reflects an incoming beam immediately.\n\nInside the board, one ball diagonally ahead turns the beam 90° away. Balls on both forward diagonals reverse it. Scroll through the examples on the card.',
 'Backtracking · Where could the balls be?\nPlace three balls one at a time. Test each complete layout against the shared clues. If a beam would give a different result, undo a placement and try another. Keep the layouts that agree.\n\nBranch and Bound · Which beam next?\nFor example, group layouts by the clue each port would return. Prefer a shot that leaves fewer possibilities in its largest group. If a growing group already rules out an improvement on the best shot so far, stop checking that port.\n\nDifferent branches can lead back to the same candidates and remaining shots. Repeating that work motivates Review 2.',
 'Dynamic Programming · What can we reuse?\nA different order of clues can leave the same candidate layouts and the same available shots. Save the Branch and Bound result for that state and reuse it when the state recurs.\n\nAs the candidate set grows, storing more states needs more memory. That motivates a quicker, local choice in Review 3.',
 'Greedy · Which shot helps right now?\nOne option is to choose a port by how well its possible clues split the current candidates. This avoids storing a search over future choices, but a good immediate split need not give the best sequence.\n\nDivide and Conquer · How can we split generation?\nDivide the board into regions. Generate partial placements for each possible allocation of the three balls. Combine compatible parts, then check every clue on the whole board because a beam can cross regions.'
]
