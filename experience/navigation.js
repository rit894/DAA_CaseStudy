import {chapters,notes} from './content.js'

// Hold the original camera at the rules panel for five two-second traces.
export const rulesAt=11.9, shotLength=2, hold=10
export const duration=30+hold
export const sceneTime=t=>t-Math.max(0,Math.min(hold,t-rulesAt))
export const cuts=[0,4.5,5.65,8,9.8,rulesAt,13.7+hold,15.5+hold,17.4+hold,23.4+hold,26.4+hold,duration]

export const anchors={'#spine':cuts[2],'#team':cuts[3],'#board':cuts[4],'#rules':rulesAt+1.6,'#reviews':cuts[6],'#descent':cuts[8],'#ending':cuts[10]}
export function jumpToAnchor(){
  if(Object.hasOwn(anchors,location.hash)){
    const range=document.documentElement.scrollHeight-innerHeight
    scrollTo(0,range*anchors[location.hash]/duration)
  }
}

const $=id=>document.getElementById(id)
const main=document.querySelector('main')
const gameLink=document.querySelector('#console a')
// Keep the native scroll track and HTML chapters usable without WebGL.
export function fallback(){
  const screen=new AbortController()
  const options={signal:screen.signal}
  const slides=[chapters[0],chapters[0],...chapters.map(([title,summary],i)=>[title,summary+'\n\n'+notes[i]]),['BEAM DUEL','Every Beam Leaves a Clue.'],['Game coming soon','Group 10'],chapters[0]]
  const pane=document.createElement('section')
  pane.id='recovery'
  pane.setAttribute('aria-live','polite')
  const title=document.createElement('h2'),summary=document.createElement('p')
  const retry=document.createElement('button')
  retry.textContent='Retry 3D preview'
  retry.onclick=()=>location.reload()
  pane.append(title,summary,retry)
  main.append(pane)
  main.classList.add('recovering')
  const range=()=>Math.max(1,document.documentElement.scrollHeight-innerHeight)
  const index=()=>Math.min(slides.length-1,cuts.filter(t=>t<=scrollY/range()*duration+.02).length-1)
  let last=-1
  function update(){
    const i=index()
    if(i===last)return
    last=i
    pane.scrollTop=0
    if(i===10&&gameLink)title.replaceChildren(gameLink.cloneNode(true))
    else title.textContent=slides[i][0]
    summary.classList.toggle('roster',i===3)
    summary.textContent=slides[i][1]
    $('view').textContent=i===slides.length-1?'Return to start':'Next scene'
  }
  const previous=$('view').onclick
  $('view').onclick=()=>scrollTo(0,range()*cuts[(index()+1)%slides.length]/duration)
  addEventListener('hashchange',jumpToAnchor,options)
  addEventListener('scroll',update,options)
  addEventListener('resize',update,options)
  update()
  return ()=>{
    screen.abort()
    $('view').onclick=previous
    main.classList.remove('recovering')
    pane.remove()
  }
}
