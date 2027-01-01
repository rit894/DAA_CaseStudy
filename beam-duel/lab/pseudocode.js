// Events point into these listings with pseudocodeLine (1 = first line).
// Each solver owner keeps their listing in step with their implementation.
import { ALGORITHM } from '../shared/contracts.js'

export const PSEUDOCODE = Object.freeze({
  [ALGORITHM.BACKTRACKING]: Object.freeze([
    'BACKTRACK(index, placed, board)',
    '  record ENTER_NODE',
    '  remaining ← 25 − index',
    '  if placed > 3: prune, too many balls',
    '  if placed + remaining < 3: prune, too few squares',
    '  for each clue:',
    '    result ← simulatePartial(board, clue.port)',
    '    if result is known and ≠ clue: prune',
    '  if index = 25:',
    '    if placed = 3 and all clues match: save board',
    '    return',
    '  board[index] ← BALL',
    '  BACKTRACK(index + 1, placed + 1, board)',
    '  board[index] ← UNKNOWN',
    '  board[index] ← EMPTY',
    '  BACKTRACK(index + 1, placed, board)',
    '  board[index] ← UNKNOWN',
    '  record EXIT_NODE'
  ]),
  [ALGORITHM.BRANCH_AND_BOUND]: Object.freeze([
    'DEPTH(S, best)',
    '  if S has one signature class: return 0',
    '  for each informative port p:',
    '    split S by the outcome of p',
    '    bound ← 1 + max LB(part)',
    '    if bound ≥ best: prune p',
    '    worst ← 0',
    '    for each part:',
    '      worst ← max(worst, DEPTH(part, best − 1))',
    '      if 1 + worst ≥ best: stop, p cannot improve',
    '    if 1 + worst < best: best ← 1 + worst',
    '  return best'
  ])
})
