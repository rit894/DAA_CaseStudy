import * as T from 'three'
import {chapters} from './sculpture.js'
import {cuts} from './timeline.js'

const notes=[
  'Start with one tree. Check the squares directly above, below, left and right. A diagonal square cannot pair with that tree.',
  'A placed tent rules out all eight surrounding squares for other tents. When a row reaches its target, rule out every remaining square in that row too.',
  'Imagine a tree with two possible neighbors. Try the left square first. If another tree loses its only available square, undo the move and try the right square.',
  'Each branch represents a choice of where to pitch a tent. Following one branch adds a placement to the current board.',
  'Keep track of what each placement changed. When a choice fails, restore the previous board and try the next available square.',
  'Suppose a row still needs two tents but only one legal square remains. No continuation can fill the row, so stop exploring that branch.',
  'Check every row and column total, then check that no two tents touch. Finally, verify that each tree can be paired with a different adjacent tent.'
]
const $=id=>document.getElementById(id)

export function controls(canvas,camera,panels,seek,stop,paused){
  const nav=$('cardNav'),open=$('openCard'),dialog=$('detail')
  const ray=new T.Raycaster(),point=new T.Vector2()
  const faces=panels.map(panel=>panel.group.children.find(m=>m.renderOrder===1))
  const art=panels.map(panel=>panel.group.children.find(m=>m.renderOrder===2).material.uniforms.uMap.value.image)
  let current=0,pointer=null,down=null,hover=-1,returnTo=open
  function hit(event){
    if(!event||nav.hidden||dialog.open)return -1
    point.set(2*event.clientX/innerWidth-1,1-2*event.clientY/innerHeight)
    ray.setFromCamera(point,camera)
    const first=ray.intersectObjects(faces,false)[0]
    return first?faces.indexOf(first.object):-1
  }
  function jump(delta){
    stop()
    current=T.MathUtils.clamp(current+delta,0,chapters.length-1)
    seek(cuts[current+2])
  }
  function show(index,origin){
    if(index<0||dialog.open||nav.hidden)return
    stop()
    returnTo=origin
    const [title,summary]=chapters[index]
    $('detailNumber').textContent='0'+(index+1)+' / 0'+chapters.length+(index>2?'   ·   Sample':'   ·   Tents & Trees')
    $('detailTitle').textContent=title
    $('detailSummary').textContent=summary
    $('detailNote').textContent=notes[index]
    $('detailArt').style.backgroundImage='url('+art[index].toDataURL()+')'
    dialog.style.setProperty('--accent',['#76ebdf','#c5b3ff','#f0a8cc','#bca7ff','#ffc480','#7eeeff','#ffa2d1'][index])
    dialog.showModal()
    dialog.scrollTop=0
    if(!paused()){
      const center=panels[index].group.getWorldPosition(new T.Vector3()).project(camera)
      dialog.animate([
        {opacity:0,transform:'translate('+center.x*38+'vw,'+(-center.y*38)+'vh) scale(.61)'},
        {opacity:1,transform:'none'}
      ],{duration:440,easing:'cubic-bezier(.16,.78,.23,1)'})
    }
  }
  $('previousCard').onclick=()=>jump(-1)
  $('nextCard').onclick=()=>jump(1)
  open.onclick=()=>show(current,open)
  $('closeDetail').onclick=()=>dialog.close()
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return
    const rect=dialog.getBoundingClientRect()
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)dialog.close()
  })
  dialog.onclose=()=>{
    pointer=down=null
    returnTo.focus({preventScroll:true})
  }
  window.addEventListener('keydown',e=>{
    if(nav.hidden||dialog.open||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault()
      jump(e.key==='ArrowRight'?1:-1)
      open.focus({preventScroll:true})
    }else if(e.key==='Enter'&&e.target===document.body){
      e.preventDefault()
      show(current,open)
    }
  })
  canvas.addEventListener('pointermove',e=>{pointer=e.pointerType==='touch'?null:e})
  canvas.addEventListener('pointerleave',()=>{pointer=null})
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary)return
    down={x:e.clientX,y:e.clientY,id:hit(e)}
  })
  canvas.addEventListener('pointercancel',()=>{down=null})
  canvas.addEventListener('pointerup',e=>{
    if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)<7&&down.id===hit(e))show(down.id,open)
    down=null
  })
  return {
    dialog,
    update(index,active){
      current=index
      nav.hidden=!active
      $('previousCard').disabled=index===0
      $('nextCard').disabled=index===chapters.length-1
      open.setAttribute('aria-label','Open '+chapters[index][0])
      hover=hit(pointer)
      canvas.style.cursor=hover>=0?'pointer':''
      return hover>=0?hover:active&&open.matches(':focus-visible')?current:-1
    }
  }
}
