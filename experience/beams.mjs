// Coordinates start at the top left. Each example fires from the top edge.
export const examples=[
 {port:3,balls:[[2,2],[1,2],[3,2]],rule:'Direct hit',note:'The ball straight ahead absorbs the beam before either diagonal can turn it.'},
 {port:3,balls:[[1,2],[0,4],[4,4]],rule:'One diagonal',note:'The ball ahead on the left turns the beam 90° to the right.'},
 {port:3,balls:[[1,2],[3,2],[4,4]],rule:'Two diagonals',note:'Both diagonals are occupied. The beam reverses and retraces its path.'},
 {port:3,balls:[[3,0],[0,3],[4,4]],rule:'At the entrance',note:'A ball beside the entrance reflects the beam immediately.'},
 {port:2,balls:[[3,0],[4,2],[3,4]],rule:'Clear path',note:'Nothing turns or absorbs this beam. It leaves through the opposite port.'}
]

export function trace({port,balls}){
 // Numeric ports keep the original top-edge examples compatible.
 const entry=typeof port==='number'?'T'+port:port
 if(!/^[TRBL][1-5]$/.test(entry))throw RangeError('Invalid port '+entry)
 const n=Number(entry[1])-1
 let [x,y,dx,dy]={T:[n,-1,0,1],R:[5,n,-1,0],B:[n,5,0,-1],L:[-1,n,1,0]}[entry[0]]
 const path=[[x,y]]
 const occupied=(a,b)=>balls.some(([c,r])=>a===c&&b===r)
 const seen=new Set()
 const result=outcome=>({path,outcome})
 while(true){
   const key=[x,y,dx,dy].join()
   if(seen.has(key))throw Error('Non-terminating example')
   seen.add(key)
   const a=x+dx,b=y+dy
   if(occupied(a,b)){
     path.push([a,b])
     return result('Hit')
   }
   const left=occupied(a+dy,b-dx),right=occupied(a-dy,b+dx)
   if(path.length===1&&(left||right)){
     path.push([x+dx/2,y+dy/2],[x,y])
     return result('Reflection')
   }
   if(left&&right){dx=-dx;dy=-dy;continue}
   if(left||right){
     const side=left?-1:1
     ;[dx,dy]=[dy*side,-dx*side]
     continue
   }
   x=a;y=b;path.push([x,y])
   if(x<0||x>4||y<0||y>4){
     const exit=x<0?'L'+(y+1):x>4?'R'+(y+1):y<0?'T'+(x+1):'B'+(x+1)
     return result(exit===entry?'Reflection':exit)
   }
 }
}
