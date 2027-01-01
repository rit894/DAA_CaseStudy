import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {trace,examples} from '../../experience/beams.mjs'

const [game,bnb]=process.argv.slice(2)
assert(game&&bnb,'Pass the game and Branch and Bound snapshot directories (each ending in beam-duel)')
const load=(root,file)=>import(pathToFileURL(resolve(root,file)).href)
const e=await load(game,'engine/index.js')
const {solveBacktracking}=await load(game,'backtracking/solver.js')
const {findBestShot}=await load(bnb,'bnb/solver.js')
const xy=({row,col})=>[col-1,row-1]
const boardXY=board=>board.map(i=>xy(e.cellCoord(i)))
const outcome=key=>key==='HIT'?'Hit':key==='REFLECTION'?'Reflection':key.slice(5)
const boards=e.allBoards()
assert.equal(boards.length,2300)
const signatures=new Set()
let count=0
for(const board of boards){
 const balls=boardXY(board)
 const keys=[]
 for(const port of e.PORTS){
   const actual=e.simulateBeamDetailed(board,port)
   keys.push(actual.key)
   const result=trace({balls,port})
   const path=actual.path.map(xy)
   // Drawing extends the engine path to the center of the absorbing ball,
   // or to the edge of the first tile and back for immediate reflections.
   if(actual.absorbedAt!==null)path.push(xy(e.cellCoord(actual.absorbedAt)))
   if(actual.reflectionCause==='ENTRANCE'){
     const {dir:[dr,dc]}=e.portEntry(port),[x,y]=path[0]
     path.push([x+dc/2,y+dr/2],[x,y])
   }
   assert.deepEqual(result,{path,outcome:outcome(actual.key)},board+' '+port)
   count++
 }
 signatures.add(keys.join('|'))
}
assert.equal(count,46000)
assert.equal(signatures.size,2292)
for(const example of examples){
 const board=example.balls.map(([x,y])=>e.cellIndex(y+1,x+1))
 const expected=e.simulateBeamDetailed(board,'T'+example.port)
 assert.equal(trace(example).outcome,outcome(expected.key))
}
const physics=[e.cellIndex(1,5),e.cellIndex(3,3),e.cellIndex(5,1)]
const results=['T3','T2','T4'].map(port=>e.simulateBeamDetailed(physics,port).key)
assert.deepEqual(results,['HIT','EXIT:L2','REFLECTION'])
const clues=[e.makeClue('T2','EXIT:L1'),e.makeClue('L3','EXIT:B2')]
assert(!e.matchesClues(physics,clues))
const filtered=boards.filter(b=>e.matchesClues(b,clues))
const {candidates,complete}=solveBacktracking(clues)
assert(complete)
assert.deepEqual(candidates.map(String).sort(),filtered.map(String).sort())
assert.equal(candidates.length,45)
const classes=e.groupBySignature(candidates).length
assert.equal(classes,45)
const reduction=(100*(1-candidates.length/boards.length)).toFixed(2)
assert.equal(reduction,'98.04')
const {status,lowerBound,upperBound}=findBestShot(candidates,{usedPorts:clues.map(c=>c.port)})
assert.deepEqual([status,lowerBound,upperBound],['OPTIMAL',4,4])
console.log({count,signatures:signatures.size,results,candidates:candidates.length,classes,reduction,status,lowerBound,upperBound})
