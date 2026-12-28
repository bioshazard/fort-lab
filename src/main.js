import {maze,mapFor} from "./maze.js"
import {drawPlan} from "./plan.js"
import {createIcons, Waypoints, Route, Pencil, Undo2, Redo2, CircleHelp, FolderOpen, ChevronDown, Shuffle,
  PaintRoller, ScanLine, RotateCcw, RotateCw, Magnet, Move, Trash2, X, House, Scan, Plus, Minus,
  MousePointer2, Hand, DraftingCompass, Grid3x3, Maximize, Box, FilePlus2, Download, Link} from 'lucide'
import {MOUSE} from 'three'
import {v,x,y,z,kit,keys,colors,left,panel,basis,geometry,rotate,valid,suggest,attach,
  closeJoint,inspect,validate,joins,matches,deg} from './kit.js'
import {stage} from './view.js'
import {starter,solve} from './solver.js'

const $=id=>document.getElementById(id)
const click=(id,f)=>$(id).onclick=f
createIcons({icons:{Waypoints,Route,Pencil,Undo2,Redo2,CircleHelp,FolderOpen,ChevronDown,Shuffle,PaintRoller,ScanLine,
  RotateCcw,RotateCw,Magnet,Move,Trash2,X,House,Scan,Plus,Minus,MousePointer2,Hand,DraftingCompass,
  Grid3x3,Maximize,Box,FilePlus2,Download,Link}})
const storage='fort-lab-v1',cabin=()=>({name:'The Hideout',parts:starter()})
const historyBack=[],historyNext=[]
let design=cabin(),selected=-1,tool=null,trim='Turquoise',hinge=0,moving=-1,turn=0
let tunnel=null,covered=false,showPath=true
let shown=[],pending,down,drag,noticeTimer,pan=false,hoverEvent
function toast(message){
  $('notice').hidden=false;$('notice').textContent=message
  clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').hidden=true,2400)
}
function read(raw){
  const a=JSON.parse(raw)
  if(a?.mask!==undefined){
    const decoded=maze(a.seed,a.mask,a.layout)
    if(typeof a.name==='string'&&a.name.length<=42)decoded.name=a.name
    return decoded
  }
  if(typeof a?.name!=='string'||a.name.length>42||!validate(a.parts)||!a.parts.every(t=>valid(t,a.parts)))throw Error()
  return {name:a.name,parts:a.parts}
}
try{
  const saved=localStorage.getItem(storage)
  if(saved)design=read(saved)
}catch{toast('Could not load this device’s saved design')}
if(location.hash==='#maze'){
  historyBack.push(snapshot())
  design=maze(crypto.getRandomValues(new Uint32Array(1))[0])
  history.replaceState(null,'',location.pathname)
}
if(location.hash.startsWith('#fort=')){
  try{
    const incoming=read(new TextDecoder().decode(Uint8Array.from(atob(location.hash.slice(6)),c=>c.charCodeAt(0))))
    historyBack.push(snapshot());design=incoming
    history.replaceState(null,'',location.pathname)
  }catch{toast('Invalid design link')}
}

for(const k of keys){
  const b=document.createElement('button')
  b.className='tile';b.id='part-'+k
  b.innerHTML='<small></small><img alt="" draggable="false" id="thumb-'+k+'">'+kit[k].label
  b.title=kit[k].label+' · '+kit[k].edges.length+' magnetic spans'
  b.onpointerdown=e=>{
    if(e.button!==0)return
    drag={k,x:e.clientX,y:e.clientY}
  }
  b.onclick=()=>choose(k)
  $('parts').append(b)
}
for(const [name,c] of Object.entries(colors)){
  const b=document.createElement('button')
  b.className='swatch';b.title=name;b.style.setProperty('--c',c)
  b.setAttribute('aria-label',name)
  b.onclick=()=>{
    trim=name
    if(selected>=0)replace({...design.parts[selected],c:name})
    else refresh()
  }
  $('swatches').append(b)
}
const view=stage($('stage'))
function clear(){
  selected=moving=-1;tool=null;hinge=turn=0
}
function snapshot(){return {design,selected,hinge,trim}}
function commit(next,focus=-1,edge=0,fit=false){
  historyBack.push(snapshot());if(historyBack.length>120)historyBack.shift()
  historyNext.length=0;design=next;clear()
  selected=focus;hinge=edge
  refresh()
  if(fit)view.home()
}
function replace(p){
  const parts=design.parts.slice();parts[selected]=p
  commit({...design,parts},selected,hinge)
}
function reset(){clear();refresh()}
function undo(from,to){
  if(!from.length)return
  to.push(snapshot())
  clear()
  const previous=from.pop()
  const refit=previous.design.name!==design.name||previous.design.parts.length===0||!design.parts.length
  ;({design,selected,hinge,trim}=previous)
  refresh()
  if(refit)view.home()
}
function setPan(on){
  pan=on;view.controls.mouseButtons.LEFT=on?MOUSE.PAN:MOUSE.ROTATE
  view.controls.touches.ONE=on?1:0
  $('pan').classList.toggle('on',on);$('orbit').classList.toggle('on',!on)
  view.canvas.style.cursor=on?'grab':'default'
}
function choose(k,i=-1){
  if(i<0&&!left(design.parts,k))return
  setPan(false);clear();tool=k;moving=i
  if(i!==-1)trim=design.parts[i].c
  refresh()
}
function select(i){
  if(tunnel){
    const gate=tunnel.gates.findIndex(g=>g.index===i)
    if(gate>=0)flip(gate)
    return
  }
  clear();selected=i
  if(i>=0){
    const p=design.parts[i];trim=p.c
    hinge=joins(p,design.parts)[0]?.i??0
  }
  refresh()
}
function refresh(){
  const {parts,name}=design
  const report=inspect(parts)
  const wasMaze=!!tunnel
  tunnel=mapFor(design)
  if(tunnel&&!wasMaze){covered=design.layout==="hex";showPath=true}
  $('library').hidden=!!tunnel
  $('tunnel').hidden=!tunnel
  $('maze').classList.toggle('active',!!tunnel)
  $('maze').title=tunnel?'Return to fort randomizer':'Generate a tunnel maze'
  $('maze').querySelector('span').textContent=tunnel?'Forts':'Maze'
  $('random').title=tunnel?'Generate another tunnel maze':'Generate a new fort'
  if(tunnel){
    drawPlan(tunnel,parts,showPath)
    for(const layout of ['hex','square'])$(layout).setAttribute('aria-pressed',design.layout===layout)
    $('roof').querySelector('span').textContent=covered?'Lift roof':'Lower roof'
    $('route').querySelector('span').textContent=showPath?'Hide path':'Show path'
    $('flipA').setAttribute('aria-pressed',!!(design.mask&1))
    $('flipB').setAttribute('aria-pressed',!!(design.mask&2))
  }
  const issues=report.groups.length>1||report.airborne.length>0
  $('audit').classList.toggle('warning',issues)
  $('audit').title=issues?'Check disconnected or floating sections':'Check connections and dimensions'
  $('audit').setAttribute('aria-label',$('audit').title)
  $('metrics').textContent=parts.length+' of 31 panels · '+report.joined+' joined spans · '+report.open+' open spans'
  $('size').textContent=report.size.x+' × '+report.size.z+' × '+report.size.y+' cm'
  $('status').textContent=parts.length?(report.groups.length===1?'One connected structure':report.groups.length+' separate sections'):'Empty floor'
  $('warning').textContent=[report.airborne.length?report.airborne.length+' sections have no contact with the floor.':'',
    report.shared?report.shared+' spans join more than two panels. Check these connections on the physical kit.':''].join(' ')
  $('groups').replaceChildren()
  for(const group of tunnel?[]:report.groups){
    const b=document.createElement('button')
    b.textContent='Select '+(report.airborne.includes(group)?'floating ':'')+'section · '+group.size+' panel'+(group.size===1?'':'s')
    b.onclick=()=>{$('check').close();select(parts.indexOf([...group][0]))}
    $('groups').append(b)
  }
  shown=tunnel&&!covered?parts.slice(0,tunnel.roofIndex):moving<0?parts:parts.filter((_,j)=>j!==moving)
  pending=null;hoverEvent=null
  try{localStorage.setItem(storage,JSON.stringify(design))}catch{toast('Save from Designs to keep your work')}
  $('name').textContent=name
  $('count').textContent=(31-parts.length)+' left'
  $('undo').disabled=!historyBack.length;$('redo').disabled=!historyNext.length
  $('color').textContent=trim
  for(const k of keys){
    const b=$('part-'+k),n=left(parts,k)
    b.querySelector('small').textContent='×'+n
    b.disabled=n===0;b.classList.toggle('active',tool===k)
  }
  for(const b of $('swatches').children)b.classList.toggle('on',b.title===trim)
  $('paint').disabled=parts.every(p=>p.c===trim)
  const a=parts[selected],k=tool||a?.k
  $('detail').hidden=!k
  for(const key of ['move','delete','closeJoint'])$(key).hidden=!a
  if(k){
    const seam=a&&joins(a,parts).some(e=>e.i===hinge)
    $('info').textContent=kit[k].label+' · '+(hinge+1)+'/'+kit[k].edges.length+(a?(seam?' joined':' open'):'')
  }
  $('hint').innerHTML=tool?(shown.length?'Tap a + to connect <b>·</b> T changes edge <b>·</b> Esc cancels':'Tap the grid to place your first panel'):
    a?'Orange line is the hinge <b>·</b> T changes edge <b>·</b> R / F fold':'Drag to orbit <b>·</b> Scroll to zoom <b>·</b> Select a panel to edit'
  if(tunnel)$('hint').textContent=covered?'Lift the roof to flip the square gates':'Flip A or B to reroute  ·  Lower the roof for the next run'
  view.displayMaze(tunnel,showPath,covered)
  view.preview(null);view.renderParts(shown,selected)
  view.hinge(a&&geometry(a).edges[hinge])
  const targets=[]
  if(tool)for(const p of shown)for(const e of geometry(p).edges){
    if(!targets.some(t=>matches(t,e)))targets.push(e)
  }
  view.mark(targets)
}
function aim(event){
  const {edge,point}=view.pick(event)
  hoverEvent=event
  if(shown.length&&edge&&pending?.edge===edge)return pending
  let part
  if(!shown.length&&point&&point.length()<50){
    const snap=t=>Math.round(t*2)/2
    const u=x.clone().applyAxisAngle(y,turn*deg)
    part=panel(tool,trim,v(snap(point.x),0,snap(point.z)),basis(u,y.clone().cross(u)))
  }else if(edge){
    const proposal=suggest(tool,trim,hinge,edge,shown)
    part=attach(tool,trim,hinge,edge,(proposal?.angle??0)+turn)
  }
  const ok=!!part&&valid(part,shown)
  view.hinge(edge);view.preview(part,ok)
  pending={part,ok,edge}
  return pending
}
function place(event){
  const {part,ok}=aim(event)
  if(!ok){toast(part?'That fold is blocked. Change the edge or angle.':'Choose a + on the fort to connect');return}
  const parts=[...shown,part]
  commit({...design,parts},parts.length-1,hinge)
}
function fold(sign){
  const angle=sign*parseInt($('step').value)
  if(tool){
    turn=(turn+angle)%360
    const last=hoverEvent;pending=null
    if(last)aim(last)
    toast('Rotation '+turn+'°')
  }else if(selected>=0){
    const p=design.parts[selected],edge=geometry(p).edges[hinge]
    const next=rotate(p,edge,angle)
    if(valid(next,design.parts.filter(t=>t!==p)))replace(next)
    else toast('Blocked by the floor or another panel')
  }
}
click('hinge',()=>{
  const k=tool||design.parts[selected]?.k
  if(!k)return
  const last=hoverEvent
  hinge=(hinge+1)%kit[k].edges.length;turn=0;refresh()
  if(tool)toast('Edge '+(hinge+1)+' of '+kit[k].edges.length+' · '+(kit[k].edges.filter(e=>e.side===kit[k].edges[hinge].side).length===2?'long side':'short side'))
  if(tool&&last)requestAnimationFrame(()=>aim(last))
})
click('closeJoint',()=>{
  const p=design.parts[selected]
  if(!p)return
  const next=closeJoint(p,geometry(p).edges[hinge],design.parts.filter(t=>t!==p))
  if(next){replace(next.part);toast('Aligned · '+Math.abs(next.angle).toFixed(1)+'°')}
  else toast('No other seam lines up on this hinge')
})
click('back',()=>fold(-1));click('forward',()=>fold(1))
click('move',()=>{if(selected>=0)choose(design.parts[selected].k,selected)})
click('delete',()=>{if(selected>=0)commit({...design,parts:design.parts.filter((_,i)=>i!==selected)})})
click('cancel',reset)
click('paint',()=>commit({...design,parts:design.parts.map(p=>({...p,c:trim}))},selected,hinge))
click('pan',()=>{reset();setPan(true)});click('orbit',()=>setPan(false))
click('undo',()=>undo(historyBack,historyNext));click('redo',()=>undo(historyNext,historyBack))
click('grid',()=>$('grid').classList.toggle('enabled',view.grid()))
click('full',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('Fullscreen unavailable')}})
click('plus',()=>view.zoom(1.24));click('minus',()=>view.zoom(1/1.24));click('home',view.home);click('fit',()=>view.fit())
document.querySelectorAll('#axes button').forEach((b,i)=>b.onclick=()=>view.fit([x,y,z][i]))
function generate(generator){
  setPan(false)
  commit(generator(crypto.getRandomValues(new Uint32Array(1))[0]),-1,0,true)
}
function flip(i){
  if(!tunnel)return
  const old=design.parts[tunnel.gates[i].index]
  if(covered)covered=false
  commit({...maze(design.seed,design.mask^(1<<i),design.layout),name:design.name})
  view.animateGate(i,old)
}
click('maze',()=>generate(tunnel?solve:maze))
function newMaze(layout){
  covered=layout==='hex'
  generate(seed=>maze(seed,0,layout))
}
click('hex',()=>{if(design.layout!=='hex')newMaze('hex')})
click('square',()=>{if(design.layout!=='square')newMaze('square')})
click('random',()=>tunnel?newMaze(design.layout):generate(solve))
click('flipA',()=>flip(0));click('flipB',()=>flip(1))
document.querySelectorAll('#pins .gate').forEach((b,i)=>b.onclick=()=>flip(i))
click('roof',()=>{
  covered=!covered
  refresh()
  view.animateRoof(design.parts.slice(tunnel.roofIndex),covered)
})
click('route',()=>{showPath=!showPath;refresh()})
click('convert',()=>commit({name:design.name,parts:design.parts},-1,0,true))
click('audit',()=>$('check').showModal())
click('help',()=>$('guide').showModal())
click('file',()=>$('menu').hidden=!$('menu').hidden)
document.addEventListener('click',e=>{if(!e.target.closest('#file'))$('menu').hidden=true})
click('new',()=>commit({name:'Untitled fort',parts:[]},-1,0,true))
click('restore',()=>commit(cabin(),-1,0,true))
click('rename',()=>{$('input').value=design.name;$('edit').showModal();$('input').select()})
click('title',()=>$('rename').click())
document.querySelector('form').onsubmit=e=>{
  e.preventDefault();$('edit').close();commit({...design,name:$('input').value.trim()||'Untitled fort'})
}
document.querySelectorAll('.dismiss').forEach(b=>b.onclick=()=>b.closest('dialog').close())
click('save',()=>{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(design)],{type:'application/json'}))
  a.download=design.name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
})
click('open',()=>$('upload').click())
$('upload').onchange=async e=>{
  try{commit(read(await e.target.files[0].text()),-1,0,true)}catch{toast('Choose a valid Fort Lab design')}
  e.target.value=''
}
click('share',async()=>{
  const share=tunnel?{name:design.name,seed:design.seed,mask:design.mask,layout:design.layout}:design
  const payload=btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(share))))
  const url=(location.protocol==='file:'?'https://bios.dev/fort-lab/':location.href.split('#')[0])+'#fort='+payload
  try{await navigator.clipboard.writeText(url);toast('Design link copied')}catch{prompt('Copy this design link',url)}
})
const canvas=view.canvas
canvas.addEventListener('pointerdown',e=>{
  if(e.isPrimary&&e.button===0)down=e
  else down=null
})
window.addEventListener('pointermove',e=>{
  if(drag&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>6){
    if(!drag.started){drag.started=true;choose(drag.k)}
    aim(e);return
  }
  if(e.target!==canvas||e.buttons||pan||e.pointerType==='touch')return
  if(tool)aim(e)
  else{
    const i=view.pick(e).idx
    view.highlight(i);canvas.style.cursor=i>=0?'pointer':'grab'
  }
})
window.addEventListener('pointerup',e=>{
  const was=down;down=null
  if(drag){
    const active=drag.started;drag=null
    if(active&&document.elementFromPoint(e.clientX,e.clientY)===canvas)place(e)
    return
  }
  if(!was||e.target!==canvas||pan||Math.hypot(e.clientX-was.clientX,e.clientY-was.clientY)>5)return
  if(tool)place(e)
  else select(view.pick(e).idx)
})
window.addEventListener('pointercancel',()=>{down=drag=null})
canvas.addEventListener('pointerleave',()=>{view.highlight(-1);if(tool&&!drag){pending=null;view.preview(null);view.hinge(null)}})
document.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]')||e.target.tagName==='SELECT'&&e.key!=='Escape')return
  const key=e.key.toLowerCase()
  if(e.ctrlKey||e.metaKey){
    if(key==='z'||key==='y'){e.preventDefault();$(key==='y'||e.shiftKey?'redo':'undo').click()}
    return
  }
  if(tunnel&&(key==='a'||key==='b')){flip(key==='a'?0:1);return}
  const id={r:'forward',f:'back',t:'hinge',m:'move',c:'closeJoint',delete:'delete',backspace:'delete',
    escape:'cancel',' ':'fit','?':'help','+':'plus','-':'minus'}[key]
  if(id){e.preventDefault();$(id).click();$('menu').hidden=true}
})
$('step').onchange=()=>$('step').blur()
refresh();view.home()
