// Layout genes attach a real roof piece (or one square bay) to an exposed
// 50 cm span. The floor underneath a trapezoid has three triangle cells.
import {v,h} from './kit.js'

const types={
  T:[[0,0],[1,0],[.5,h]],
  Z:[[0,0],[1,0],[2,0],[1.5,h],[.5,h]],
  S:[[0,0],[1,0],[1,1],[0,1]]
}
const faces={T:[[0,1,2]],Z:[[0,1,4],[1,3,4],[1,2,3]],S:[[0,1,2,3]]}
const midpoint=(a,b)=>a.clone().lerp(b,.5)
const close=(a,b)=>a.distanceToSquared(b)<1e-12
const blank=()=>({genes:[],vertices:[],rim:[],tiles:[],centers:[],counts:{S:0,T:0,Z:0}})
const template={}
for(const [k,points] of Object.entries(types)){
  template[k]=points.map(([u,w],i)=>{
    const [a,b]=points[(i+1)%points.length],dx=a-u,dz=b-w
    return points.map(([x,z])=>[(x-u)*dx+(z-w)*dz,(z-w)*dx-(x-u)*dz])
  })
}
function attach(state,k,index,side){
  const edge=state.rim[index]
  if(!edge&&state.tiles.length)return
  const [origin,to]=edge?[edge[1],edge[0]]:[v(),v(1)]
  const dx=to.x-origin.x,dz=to.z-origin.z
  const coords=template[k]?.[side]
  if(!coords)return
  const vertices=state.vertices.slice(),polygon=[]
  for(const [u,w] of coords){
    const p=v(origin.x+dx*u-dz*w,0,origin.z+dz*u+dx*w)
    let found
    for(const q of state.vertices){
      const d=p.distanceToSquared(q)
      if(d<1e-12){found=q;break}
      // No sliver between two bays and no crossing unit segments.
      if(d<.99999)return
    }
    if(!found)vertices.push(p)
    polygon.push(found||p)
  }
  const centers=state.centers.slice()
  for(const cell of faces[k]){
    const c=cell.reduce((a,i)=>a.add(polygon[i]),v()).divideScalar(cell.length)
    if(state.centers.some(t=>t.distanceToSquared(c)<.332))return
    centers.push(c)
  }
  const rim=state.rim.slice()
  for(const [i,a] of polygon.entries()){
    const b=polygon[(i+1)%polygon.length]
    const other=rim.findIndex(([c,d])=>a===d&&b===c)
    if(other>=0)rim.splice(other,1)
    else rim.push([a,b])
  }
  // Interior contacts must join along edges. Reject pinches and enclosed holes.
  if(new Set(rim.map(t=>t[0])).size!==rim.length)return
  if(vertices.length-(centers.length*3+state.counts.S+(k==='S'?1:0)+rim.length)/2+centers.length!==1)return
  return {vertices,rim,tiles:[...state.tiles,{k,polygon}],centers,
    counts:{...state.counts,[k]:state.counts[k]+1},genes:[...state.genes,[k,index,side]]}
}

// Seed the same search with the two earlier outlines. Their interior walls,
// gates and endpoints can all be replaced on subsequent passes.
export function legacyShape(square){
  const todo=[]
  if(square){
    for(let i=0;i<4;i++)for(let j=0;j<4;j++)todo.push(['S',i,j,1])
  }else{
    for(let i=0;i<4;i++)for(let j=0;j<2;j++)todo.push(['S',i,j,1])
    for(const s of [1,-1]){
      let j=0
      for(const n of [3,1,1,1,3]){
        const sign=j%2?-s:s
        const center=j*.5+(n-1)*.25
        todo.push([n===3?'Z':'T',center-sign*(n+1)/4,-h+(s-sign)*h/2,sign])
        j+=n
      }
    }
  }
  let state=blank()
  while(todo.length){
    let added=false
    for(const [i,[k,x,z,s]] of todo.entries()){
      const wanted=types[k].map(([a,b])=>v(x+s*a,0,z+s*b))
      const side=wanted.findIndex((a,j)=>state.rim.some(([b,c])=>close(a,c)&&close(wanted[(j+1)%wanted.length],b)))
      if(state.tiles.length&&side<0)continue
      const index=side<0?0:state.rim.findIndex(([b,c])=>close(wanted[side],c)&&close(wanted[(side+1)%wanted.length],b))
      const next=attach(state,k,index,Math.max(side,0))
      if(!next)continue
      state=next;todo.splice(i,1);added=true;break
    }
    if(!added)throw Error('Seed attachment failed')
  }
  return state
}
export function replay(genes){
  if(!Array.isArray(genes)||genes.length>24)throw Error('Invalid outline')
  let state=blank()
  for(const g of genes){
    if(!Array.isArray(g)||g.length!==3||!Object.hasOwn(types,g[0])||!Number.isInteger(g[1])||!Number.isInteger(g[2]))throw Error('Invalid move')
    state=attach(state,...g)
    if(!state)throw Error('Overlapping outline')
  }
  return state
}
function bounds(state){
  const xs=state.vertices.map(p=>p.x),zs=state.vertices.map(p=>p.z)
  const lo=v(Math.min(...xs),0,Math.min(...zs)),hi=v(Math.max(...xs),0,Math.max(...zs))
  return {width:hi.x-lo.x,depth:hi.z-lo.z,offset:midpoint(lo,hi)}
}
function straight(state){
  const next=new Map(state.rim)
  let n=0
  for(const [a,b] of state.rim)if(a.distanceToSquared(next.get(b))>3.99)n++
  return n
}

// Grow a small beam from scratch or splice a parent's prefix to a second
// parent's remaining shape order. Reselect attachment points on the new rim.
export function grow(rng,compact,parents=[]){
  const {pick,shuffle}=rng
  const parent=parents.length&&pick(parents)
  const start=parent?replay(parent.slice(0,pick([3,5,6,8]))):blank()
  const target={T:6,Z:4,S:Math.max(start.counts.S,pick([6,6,7,7,8,8,9,10]))}
  const bag=Object.keys(target).flatMap(k=>Array(target[k]-start.counts[k]).fill(k))
  const order=shuffle(bag)
  if(parent){
    const donor=pick(parents)
    for(const [k] of donor.slice(start.tiles.length).reverse()){
      const j=order.indexOf(k)
      if(j>=0)order.unshift(...order.splice(j,1))
    }
  }
  let beam=[start]
  for(const k of order){
    const pool=[]
    for(const state of beam){
      const indices=state.rim.length?shuffle(state.rim.map((_,i)=>i)).slice(0,9):[0]
      for(const i of indices){
        for(const side of k==='Z'?shuffle([0,1,2,3,4]).slice(0,3):[0]){
          const child=attach(state,k,i,side)
          if(!child)continue
          const {width,depth}=bounds(child)
          child.rank=straight(child)*1.45-child.rim.length*.85-
            compact*(width*depth*.28+Math.max(width,depth)*.7)+rng.roll()*3
          pool.push(child)
        }
      }
    }
    if(!pool.length)return
    beam=pool.sort((a,b)=>b.rank-a.rank).slice(0,4)
  }
  return pick(beam.filter(s=>{
    const units=22-s.counts.S-s.rim.length/2
    return units>=4&&units<=s.counts.S
  }))
}

export function graph(state){
  const {width,depth,offset}=bounds(state)
  const vertices=state.vertices.map(p=>p.clone().sub(offset))
  const edges=[],cells=[],tiles=[]
  for(const {k,polygon} of state.tiles){
    const points=polygon.map(p=>vertices[state.vertices.indexOf(p)])
    const tile={k,points,cell:cells.length}
    tiles.push(tile)
    for(const indices of faces[k]){
      const corners=indices.map(i=>points[i])
      const c={id:cells.length,corners,edges:[],p:corners.reduce((a,p)=>a.add(p),v()).divideScalar(corners.length)}
      cells.push(c)
      corners.forEach((u,i)=>{
        const w=corners[(i+1)%corners.length]
        let e=edges.find(e=>e.u===w&&e.w===u)
        if(e)e.b=c.id
        else{
          e={id:edges.length,a:c.id,b:-1,u,w,mid:midpoint(u,w)}
          edges.push(e)
        }
        c.edges.push(e)
      })
    }
  }
  const inside=edges.filter(e=>e.b>=0),outer=edges.filter(e=>e.b<0)
  const square=state.counts.S===16&&state.counts.T===0&&state.counts.Z===0
  if(square?width!==4||depth!==4:state.counts.T!==6||state.counts.Z!==4)throw Error('Invalid roof inventory')
  const spans=edges.length-cells.length-1
  const pairs=inside.filter(e=>cells[e.a].corners.length===4&&cells[e.b].corners.length===4)
  return {cells,edges,inside,outer,tiles,vertices,width,depth,spans,pairs,square,genes:state.genes}
}
