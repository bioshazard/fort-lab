import SearchWorker from './optimize.worker.js?worker&inline'
import {optimized,freeMap,presets,labels} from './search.js'

const $=id=>document.getElementById(id)
const goals={
  Balanced:'Balance long routes, gate choices and coverage.',
  Endurance:'Make the shortest setting as long as possible.',
  Shapeshifter:'Find more gates that meaningfully reroute the maze.',
  Labyrinth:'Add branches and dead ends in every setting.',
  Blackout:'Maximize opaque roof area over the floor.'
}
function metrics(el,m){
  const rows=[
    ['Route range',m.min.toFixed(1)+' – '+m.max.toFixed(1)+' m'],
    ['Gates / routes',m.gates+' / '+(1<<m.gates)],
    ['Min. dead ends',m.dead],
    ['Roof coverage',Math.round(m.coverage*100)+'%'],
    ['Footprint',m.width.toFixed(2)+' × '+m.depth.toFixed(2)+' m']
  ]
  el.innerHTML='<div class="metrics">'+rows.map(([title,value],i)=>
    '<div class="'+(i?'':'highlight')+'">'+title+'<b>'+value+'</b></div>').join('')+'</div>'
}
export function settings({getDesign,onPreview,onFinish}){
  let worker,preview,previous,bestScore,weights=[...presets.Balanced]
  const inputs=labels.map((text,i)=>{
    const label=document.createElement('label')
    label.innerHTML=text+'<input type="range" min="0" max="10"><output></output>'
    $('weights').append(label)
    const input=label.querySelector('input')
    input.oninput=()=>{weights[i]=Number(input.value);update()}
    return input
  })
  for(const key of Object.keys(presets)){
    const b=document.createElement('button')
    b.textContent=key;b.id='preset-'+key
    b.onclick=()=>{weights=[...presets[key]];update()}
    $('presets').append(b)
  }
  function update(){
    const preset=Object.keys(presets).find(key=>presets[key].every((n,i)=>weights[i]===n))
    for(const b of $('presets').children)b.setAttribute('aria-pressed',b.textContent===preset)
    $('goal').textContent=goals[preset]||'Custom weights'
    $('priority').textContent=preset||'Custom'
    $('startSearch').disabled=!weights.some(Boolean)
    inputs.forEach((input,i)=>{input.value=weights[i];input.nextElementSibling.value=weights[i]})
  }
  function open(){
    const current=getDesign()
    $('resumeLabel').hidden=!current.recipe
    if(current.weights)weights=[...current.weights]
    update();$('settings').showModal()
  }
  function finish(keep){
    if(!worker)return
    worker.terminate();worker=null
    document.body.classList.remove('busy')
    $('results').hidden=true
    document.querySelectorAll('header button,#audit').forEach(b=>b.inert=false)
    onFinish(keep?preview:null,previous)
    preview=null
  }
  function start(resume){
    if(worker)return
    previous=getDesign()
    if(!$('settings').open&&previous.weights)weights=[...previous.weights]
    update()
    $('settings').close()
    document.body.classList.add('busy')
    $('results').hidden=false
    $('keep').disabled=true
    $('liveStats').replaceChildren()
    $('progress').textContent='Growing the first layout…'
    document.querySelectorAll('header button,#audit').forEach(b=>b.inert=true)
    $('library').hidden=$('tunnel').hidden=$('detail').hidden=true
    $('hint').textContent='Searching for a connected 31-panel layout'
    bestScore=-Infinity
    const error=()=>{finish(false);$('goal').textContent='Search stopped unexpectedly. Please retry.';$('settings').showModal()}
    try{worker=new SearchWorker()}catch(e){
      worker={terminate(){}}
      error()
      return
    }
    worker.onerror=error
    worker.onmessage=({data})=>{
      if(!worker)return
      $('progress').textContent=data.tries.toLocaleString()+' wall layouts tested'
      if(!data.recipe||data.best<=bestScore)return
      try{
        bestScore=data.best
        preview={...optimized(data.recipe),weights:[...weights]}
        metrics($('liveStats'),data.stats)
        $('keep').disabled=false
        onPreview(preview,true)
      }catch(e){console.error(e);error()}
    }
    worker.postMessage({seed:crypto.getRandomValues(new Uint32Array(1))[0],weights,previous:resume?previous.recipe:null})
  }
  function flip(i){
    if(!preview||i>=preview.recipe.gates.length)return
    preview={...optimized(preview.recipe,preview.mask^(1<<i)),weights:[...weights]}
    onPreview(preview,false)
  }
  $('optimize').onclick=open
  $('startSearch').onclick=()=>start($('resume').checked)
  $('discard').onclick=()=>finish(false)
  $('keep').onclick=()=>finish(true)
  return {open,start,flip,cancel:()=>finish(false),busy:()=>!!worker}
}
export function showReport(design,choose){
  const map=freeMap(design)
  metrics($('finalStats'),map.stats)
  const list=$('configurations')
  list.replaceChildren()
  for(let i=0;i<1<<map.gates.length;i++){
    const b=document.createElement('button')
    b.setAttribute('aria-pressed',i===design.mask)
    const flipped=map.gates.map((_,j)=>i>>j&1?'ABCD'[j]:'').join(' ')
    const meters=freeMap(optimized(design.recipe,i)).meters
    b.innerHTML='<span>'+(flipped.trim()||'Original')+'</span><b>'+meters.toFixed(1)+' m</b>'
    b.onclick=()=>{$('report').close();choose(i)}
    list.append(b)
  }
  $('report').showModal()
}
