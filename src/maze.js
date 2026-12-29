import {hexLayout} from './hex.js'
import {v,x,y,z,h,basis,panel,connected,valid,validate,geometry} from './kit.js'
import {choices,hip} from './solver.js'

// Cells use row-major indices 0..15. A wall separates two cells and runs
// between two vertices on the 5 by 5 lattice. Row zero is the far end.
export const point=i=>v(i%5-2,0,Math.floor(i/5)-2)
export const center=i=>v(i%4-1.5,0,Math.floor(i/4)-1.5)
const edges=[]
for(let i=0;i<16;i++){
  const j=i+Math.floor(i/4)
  if(i%4<3)edges.push({a:i,b:i+1,u:j+1,w:j+6})
  if(i<12)edges.push({a:i,b:i+4,u:j+5,w:j+6})
}
const ends=e=>[e.u,e.w]
const other=(e,p)=>e.u===p?e.w:e.u
const pivot=(e,f)=>ends(e).find(i=>ends(f).includes(i))

// A perfect maze has 15 passages and nine interior wall spans.
function tree(shuffle){
  const component=Array.from({length:16},(_,i)=>i),walls=[]
  for(const e of shuffle(edges)){
    const a=component[e.a],b=component[e.b]
    if(a===b)walls.push(e)
    else component.forEach((val,i)=>{if(val===a)component[i]=b})
  }
  return walls
}
function path(walls,start,end){
  const links=Array.from({length:16},()=>[])
  for(const e of edges)if(!walls.includes(e)){
    links[e.a].push(e.b);links[e.b].push(e.a)
  }
  const seen=new Map([[start,[start]]])
  for(const [i,route] of seen)for(const j of links[i])if(!seen.has(j))seen.set(j,[...route,j])
  return seen.size===16?seen.get(end):null
}
function layouts(walls,start,end,shuffle){
  const first=path(walls,start,end)
  if(first.length<8)return
  const options=[]
  for(const from of walls)for(const to of edges){
    if(walls.includes(to))continue
    const at=pivot(from,to)
    if(at==null)continue
    const a=other(from,at)-at,b=other(to,at)-at
    if(Math.abs(a)===Math.abs(b))continue
    const route=path(walls.map(e=>e===from?to:e),start,end)
    if(!route||route.length<8||route.join()===first.join())continue
    options.push({from,to,at,route})
  }
  for(const A of shuffle(options))for(const B of options){
    if(A.at===B.at||A.from===B.from||A.to===B.to)continue
    const fixed=walls.filter(e=>e!==A.from&&e!==B.from)
    if(![A,B].every(g=>fixed.some(e=>ends(e).includes(g.at))))continue
    // Each swing sweeps a single cell. Keep the two sweeps independent.
    if([A.from.a,A.from.b].some(i=>[A.to.a,A.to.b].includes(i)&&
      [B.from.a,B.from.b].includes(i)&&[B.to.a,B.to.b].includes(i)))continue
    const both=path([...fixed,A.to,B.to],start,end)
    if(!both||both.length<8)continue
    const routes=[first,A.route,B.route,both]
    if(new Set(routes.map(r=>r.join())).size!==4)continue
    // At least one choice must be beyond the first three transitions.
    const fork=(a,b)=>a.findIndex((t,i)=>t!==b[i])
    if(Math.max(fork(first,A.route),fork(first,B.route))<4)continue
    for(const e of shuffle(fixed))for(const f of fixed){
      const at=pivot(e,f)
      if(e===f||at==null||other(e,at)+other(f,at)!==2*at)continue
      return {fixed,pair:[e,f],gates:[A,B],routes}
    }
  }
}

export function wall(a,b,c='Blue'){
  const u=b.clone().sub(a)
  return panel(u.length()>1.5?'rectangle':'square',c,a.clone().lerp(b,.5).addScaledVector(y,.5),basis(u.normalize(),y))
}
export function squareRoof(pick){
  const c='Blue',r=[],side=pick([-1,1]),rear=pick([-1,1])
  const apex=v(side,1,rear)
  r.push(...hip(apex,c),panel('square',c,apex.clone().addScaledVector(y,Math.SQRT1_2),basis(x,z)))
  // Two opposite strips of three equilateral triangles make a low canopy.
  for(const sign of [-1,1]){
    const outer=-rear+sign
    for(const dx of [-.5,.5])r.push(panel('triangle',c,v(-side+dx,1,outer-sign*h/3),basis(x,v(0,0,-sign))))
    r.push(panel('triangle',c,v(-side,1,outer-sign*2*h/3),basis(x,v(0,0,sign))))
    // The long cutouts serve as skylights above two partially open runs.
    const a=side*sign,b=-rear*sign
    r.push(panel('door',c,v(a,1,b*.5),basis(x,z)))
    r.push(panel('window',c,v(a*.5,1,b*1.5),basis(x,z)))
  }
  return r
}

function assemble(plan,start,end,pick){
  const {fixed,pair,gates,routes}=plan
  const parts=[]
  const add=(a,b)=>parts.push(wall(point(a),point(b)))
  const boundary=(origin,stride,gap)=>{
    const span=(a,b)=>add(origin+a*stride,origin+b*stride)
    if(gap===null){span(0,2);span(2,4);return}
    // Pair two adjacent spans opposite the gap and fill the third with a square.
    const a=gap<2?2:0,b=gap^1
    span(a,a+2);span(b,b+1)
  }
  boundary(20,1,start%4)
  boundary(0,1,end<4?end:null)
  for(const i of [0,4])boundary(i,5,end>=4&&end%4===(i?3:0)?Math.floor(end/4):null)
  const joint=pivot(...pair)
  add(other(pair[0],joint),other(pair[1],joint))
  for(const e of fixed)if(!pair.includes(e))add(e.u,e.w)
  const switches=gates.map(({from,to,at},i)=>{
    const positions=[from,to].map(e=>wall(point(at),point(other(e,at)),i?'Turquoise':'Orange'))
    const index=parts.push(positions[0])-1
    return {index,at:point(at),positions}
  })
  const roofIndex=parts.length
  parts.push(...squareRoof(pick))
  const outside=center(end)
  if(outside.z===-1.5)outside.z=-2.3
  else outside.x=Math.sign(outside.x)*2.3
  return {parts,roofIndex,switches,routes:routes.map(r=>r.map(center)),ends:[center(start).setZ(2.3),outside]}
}

function state(plan,mask){
  const parts=plan.parts.slice()
  plan.switches.forEach(({positions,index},i)=>parts[index]=positions[(mask>>i)&1])
  return parts
}
const cache=new Map()
function generate(seed,layout){
  const rng=choices(seed),{pick,shuffle}=rng
  const mixed=layout==='hex'
  for(let trial=0;trial<(mixed?9000:3200);trial++){
    let plan
    if(mixed)plan=hexLayout(rng,wall)
    else{
      const start=pick([12,13,14,15]),end=pick([0,1,2,3,4,7,8,11])
      const result=layouts(tree(shuffle),start,end,shuffle)
      if(result)plan=assemble(result,start,end,pick)
    }
    if(!plan||!validate(plan.parts)||plan.parts.length!==31||!plan.parts.every(p=>valid(p,plan.parts)))continue
    const permanent=plan.parts.slice(0,plan.roofIndex-2)
    if(!plan.switches.every(g=>permanent.some(p=>geometry(p).points.some(t=>t.distanceTo(g.at)<1e-7))))continue
    if(![0,1,2,3].every(mask=>{
      const parts=state(plan,mask)
      return connected(parts)&&plan.switches.every(g=>valid(parts[g.index],parts))
    }))continue
    return plan
  }
  // Both layouts have a known-good seed if the search budget runs out.
  if(seed===123)throw Error('Invalid fallback layout')
  return generate(123,layout)
}
function getPlan(seed,layout){
  const key=layout+seed
  if(!cache.has(key)){
    if(cache.size>=10)cache.delete(cache.keys().next().value)
    cache.set(key,generate(seed,layout))
  }
  return cache.get(key)
}
export function maze(seed,mask=0,layout='hex'){
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff||!Number.isInteger(mask)||mask<0||mask>3||
    !['hex','square'].includes(layout))throw Error('Invalid maze')
  const plan=getPlan(seed,layout)
  return {name:'Tunnel maze',seed,mask,layout,parts:state(plan,mask)}
}
export function mapFor(design){
  const {seed,mask,layout}=design
  if(mask===undefined)return null
  const {switches,routes,roofIndex,ends}=getPlan(seed,layout)
  const route=routes[mask]
  const distance=route.slice(1).reduce((sum,p,i)=>sum+p.distanceTo(route[i]),0)
  const approach=ends[0].distanceTo(route[0])+ends[1].distanceTo(route.at(-1))-(layout==='hex'?.54:.6)
  return {meters:(distance+approach)/2,ends,gates:switches.map(g=>({index:g.index,at:g.at,center:geometry(design.parts[g.index]).p})),
    route,roofIndex}
}
