import {geometry} from './kit.js'

// Draw the plan from actual wall endpoints so it follows the folded squares.
export function drawPlan(map,parts,showPath){
  const svg=document.querySelector('#map')
  const points=[...parts.slice(0,map.roofIndex).flatMap(p=>geometry(p).points),...map.ends]
  const xs=points.map(p=>p.x),zs=points.map(p=>p.z)
  svg.setAttribute('viewBox',[Math.min(...xs)-.5,Math.min(...zs)-.4,Math.max(...xs)-Math.min(...xs)+1,Math.max(...zs)-Math.min(...zs)+.8].join(' '))
  const coord=p=>[p.x,p.z].join(',')
  const {route,gates,roofIndex}=map
  const [entrance,exit]=map.ends
  const path=[entrance,...route,exit].map(coord).join(' ')
  let content=showPath?'<polyline points="'+path+'" fill="none" stroke="#00a695" stroke-linejoin="round" stroke-width=".09" stroke-dasharray=".14 .09"/>':''
  for(const [i,p] of parts.slice(0,map.roofIndex).entries()){
    const points=geometry(p).points.slice(0,2).map(coord).join(' ')
    const gate=gates.findIndex(g=>g.index===i)
    const color=gate<0?'#3d5067':['#ec5724','#008d88','#be537f','#688d2e'][gate]
    content+='<polyline points="'+points+'" stroke="'+color+'" stroke-linecap="round" stroke-width="'+(gate<0?.09:.18)+'"/>'
  }
  for(const [point,label] of [[entrance,'IN'],[exit,'OUT']]){
    content+='<text x="'+point.x+'" y="'+(point.z+.09)+'" font-size=".27" text-anchor="middle" font-weight="900" fill="#24344a">'+label+'</text>'
  }
  svg.innerHTML=content
  document.querySelector('#length').textContent=showPath?map.meters.toFixed(1)+' m route':'Path hidden'
}
