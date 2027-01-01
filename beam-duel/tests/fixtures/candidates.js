// TEST FIXTURE. A brute-force filter so Branch and Bound work can start before the
// Backtracking solver exists, and an independent reference for checking that solver.
// Do not present its output as Backtracking.
import { allBoards, matchesClues, makeClue } from '../../engine/index.js'

export const DEMO_CLUES = Object.freeze([makeClue('T2', 'EXIT:L1'), makeClue('L3', 'EXIT:B2')])

export const bruteForceCandidates = clues => allBoards().filter(board => matchesClues(board, clues))
