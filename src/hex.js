import {basis,v,x,y,z,h,panel} from './kit.js'

// The two nine-triangle strips share a five-span spine. Their outer
// four-span edges meet the square grid along z = 0.
const tiles=[],edges=[],points=new Map()
function vertex(i,j){
  const key=i+','+j
  if(!points.has(key))points.set(key,v(i/2,0,j<0?j*h:j))
  return points.get(key)
}
function tile(...corners){
  const index=tiles.length
  tiles.push(corners.reduce((p,t)=>p.add(t),v()).divideScalar(corners.length))
  corners.forEach((u,i)=>{
    const w=corners[(i+1)%corners.length]
    const shared=edges.find(e=>e.u===u&&e.w===w||e.u===w&&e.w===u)
    if(shared)shared.b=index
    else edges.push({u,w,a:index})
  })
}
for(const j of [-2,0]){
  for(let i=-5;i<5;i+=2)tile(vertex(i,-1),vertex(i+2,-1),vertex(i+1,j))
  for(let i=-4;i<4;i+=2)tile(vertex(i,j),vertex(i+2,j),vertex(i+1,-1))
}
for(let j=0;j<2;j++)for(let i=-4;i<4;i+=2){
  tile(vertex(i,j),vertex(i+2,j),vertex(i+2,j+1),vertex(i,j+1))
}
const outer=edges.filter(e=>e.b==null)
const inner=edges.filter(e=>e.b!=null)
const hex=inner.filter(e=>e.a<18&&e.b<18)
const tip=(e,p)=>e.u===p?e.w:e.u
const pivot=(a,b)=>a.u===b.u||a.u===b.w?a.u:a.w===b.u||a.w===b.w?a.w:null
const mid=e=>e.u.clone().lerp(e.w,.5)

// A gate swings across one elementary triangle. The third side must
// remain open, otherwise the swing would lead to an isolated pocket.
const turns=hex.flatMap(from=>hex.flatMap(to=>{
  const at=pivot(from,to)
  if(!at||from===to||tip(from,at).distanceTo(tip(to,at))>1.001)return []
  const cell=[from.a,from.b].find(i=>i===to.a||i===to.b)
  return cell==null?[]:[{from,to,at,cell}]
}))

function partition(walls){
  if(!walls.length)return []
  const [first,...rest]=walls
  const next=rest.find(e=>{
    const at=pivot(first,e)
    return at&&tip(first,at).distanceTo(tip(e,at))>1.999
  })
  if(next){
    const at=pivot(first,next)
    return [{u:tip(first,at),w:tip(next,at)},...partition(rest.filter(e=>e!==next))]
  }
  return [first,...partition(rest)]
}

// Build the walkable graph once per gate setting. This lets the search
// try all sixteen entrance and exit combinations without carving again.
function passages(blocked){
  const links=tiles.map(()=>[])
  for(const e of inner)if(!blocked.includes(e)){
    links[e.a].push(e.b);links[e.b].push(e.a)
  }
  const seen=new Set([0])
  for(const i of seen)for(const j of links[i])seen.add(j)
  if(seen.size!==tiles.length)return null
  return (start,end)=>{
    const paths=new Map([[start,[start]]])
    for(const [i,p] of paths){
      if(i===end)return p
      for(const j of links[i])if(!paths.has(j))paths.set(j,[...p,j])
    }
  }
}

function canopy(pick){
  const pieces=[]
  for(const sign of [-1,1]){
    // Split a 5-to-4 trapezoid into two three-triangle trapezoids and
    // three single triangles. Each group takes consecutive lattice cells.
    let start=0
    for(const n of pick([[3,1,3,1,1],[1,3,1,3,1],[3,3,1,1,1],[1,1,1,3,3],[3,1,1,1,3]])){
      const up=start%2===0?sign:-sign
      const p=v(-2+start*.5+(n-1)*.25,1,-h+sign*h/2-(n===1?up*h/6:0))
      pieces.push(panel(n===1?'triangle':'trapezoid','Blue',p,basis(x,v(0,0,up))))
      start+=n
    }
  }
  // Two skylights over the square runs. Leave two bays open.
  for(const side of [-1,1]){
    pieces.push(panel('door','Blue',v(side,1,.5),basis(x,z)))
    pieces.push(panel('window','Blue',v(side*1.5,1,1.5),basis(x,z)))
  }
  return pieces
}

export function hexLayout({pick,shuffle},wall){
  // Carve a spanning tree by joining disjoint sets of cells.
  const parent=tiles.map((_,i)=>i)
  const root=i=>parent[i]===i?i:(parent[i]=root(parent[i]))
  const walls=[]
  for(const e of shuffle(inner)){
    const a=root(e.a),b=root(e.b)
    if(a===b)walls.push(e)
    else parent[a]=b
  }
  const options=turns.filter(g=>walls.includes(g.from)&&!walls.includes(g.to)&&
    [...walls,...outer].some(e=>e!==g.from&&(e.u===g.at||e.w===g.at)))
  if(options.length<2)return
  const movable=[]
  for(const g of options){
    const trace=passages(walls.map(e=>e===g.from?g.to:e))
    if(trace)movable.push({...g,trace})
  }
  if(movable.length<2)return
  const order=shuffle(movable)
  for(const [i,A] of order.entries())for(const B of order.slice(i+1)){
    if(A.cell===B.cell||A.at===B.at||A.from===B.from||A.to===B.to)continue
    const fixed=walls.filter(e=>e!==A.from&&e!==B.from)
    if(partition(fixed).length>6)continue
    const both=passages([...fixed,A.to,B.to])
    if(!both)continue
    const searches=[passages(walls),A.trace,B.trace,both]
    for(const entrance of shuffle(outer.filter(e=>e.u.z===2&&e.w.z===2))){
      for(const exit of shuffle(outer.filter(e=>e.u.z!==e.w.z&&Math.min(e.u.z,e.w.z)<0))){
        const routes=searches.map(find=>find(entrance.a,exit.a))
        if(routes.some(r=>r.length<10)||new Set(routes.map(r=>r.join())).size!==4)continue
        const boundary=outer.filter(e=>e!==entrance&&e!==exit)
        if(![A,B].every(g=>[...boundary,...fixed].some(e=>e.u===g.at||e.w===g.at)))continue
        const runs=partition([...boundary,...fixed])
        if(runs.length>15||![A,B].every(g=>runs.some(e=>e.u===g.at||e.w===g.at)))continue
        return assemble(A,B,routes,runs,entrance,exit,pick,wall)
      }
    }
  }
}

function assemble(A,B,routes,runs,entrance,exit,pick,wall){
    // Use exactly seven double-length walls, splitting any extra pairs.
    const parts=[]
    let doubles=0
    for(const e of runs){
      if(e.u.distanceTo(e.w)>1.5&&doubles++>=7){
        parts.push(wall(e.u,mid(e)),wall(mid(e),e.w))
      }else parts.push(wall(e.u,e.w))
    }
    const switches=[A,B].map(({from,to,at},i)=>{
      const positions=[from,to].map(e=>wall(at,tip(e,at),i?'Turquoise':'Orange'))
      return {at,positions,index:parts.push(positions[0])-1}
    })
    const roofIndex=parts.length
    parts.push(...canopy(pick))
    const ends=[entrance,exit].map(e=>mid(e).addScaledVector(mid(e).sub(tiles[e.a]).normalize(),.27))
    return {parts,roofIndex,switches,routes:routes.map(r=>r.map(i=>tiles[i])),ends}
}
