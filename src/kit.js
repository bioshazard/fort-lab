import {Vector3, Quaternion, Matrix4} from 'three'

export const v=(...args)=>new Vector3(...args)
export const x=v(1), y=v(0,1), z=v(0,0,1), h=Math.sqrt(3)/2
export const deg=Math.PI/180
export const colors={
  Turquoise:'#0abfb9', Blue:'#2773da', Pine:'#208976', Meadow:'#91b455',
  Orange:'#fc6935', Marshmallow:'#ef95b1', 'Sand Dune':'#d4b58c', 'Sea Mist':'#97d2d5', Charcoal:'#394355'
}
const box=w=>[[-w/2,-.5],[w/2,-.5],[w/2,.5],[-w/2,.5]]
function shape(label,count,coords,hole){
  const points=coords.map(([a,b])=>v(a,b))
  // A 100 cm side exposes both independent 50 cm spans.
  const edges=points.flatMap((a,i)=>{
    const b=points[(i+1)%points.length], n=Math.round(a.distanceTo(b))
    return Array.from({length:n},(_,j)=>({
      a:a.clone().lerp(b,j/n), b:a.clone().lerp(b,(j+1)/n), side:i
    }))
  })
  return {label,count,points,edges,hole}
}
export const kit={
  square:shape('Square',10,box(1)),
  window:shape('Window',2,box(1),.66),
  triangle:shape('Triangle',6,[[-.5,-h/3],[.5,-h/3],[0,2*h/3]]),
  trapezoid:shape('Trapezoid',4,[[-1,-h/2],[1,-h/2],[.5,h/2],[-.5,h/2]]),
  rectangle:shape('Rectangle',7,box(2)),
  door:shape('Door',2,box(2),1.66)
}
export const keys=Object.keys(kit)
export const left=(parts,k)=>kit[k].count-parts.filter(a=>a.k===k).length
export function basis(u,w){
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(u,w,u.clone().cross(w))).normalize()
}
export function panel(k,c,p,q=new Quaternion()){
  return {k,c,p:p.toArray(),q:q.toArray()}
}
export function validate(parts){
  if(!Array.isArray(parts)||parts.length>31)return false
  const vec=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(t=>Number.isFinite(t)&&Math.abs(t)<100)
  return parts.every(a=>a&&keys.includes(a.k)&&Object.hasOwn(colors,a.c)&&vec(a.p,3)&&vec(a.q,4)&&
    Math.abs(Math.hypot(...a.q)-1)<1e-6)&&keys.every(k=>left(parts,k)>=0)
}
const cache=new WeakMap()
export function geometry(part){
  if(cache.has(part))return cache.get(part)
  const p=v(...part.p), q=new Quaternion(...part.q), model=kit[part.k]
  const apply=t=>t.clone().applyQuaternion(q).add(p)
  const points=model.points.map(apply), normal=z.clone().applyQuaternion(q)
  const edges=model.edges.map(({a,b,side},i)=>{
    const dir=b.clone().sub(a).normalize().applyQuaternion(q)
    return {a:apply(a),b:apply(b),dir,inside:normal.clone().cross(dir),side,i,part}
  })
  const axes=[normal,...edges.map(e=>e.dir)]
  const planes=[normal,...edges.map(e=>e.inside)]
  const result={p,points,normal,edges,axes,planes}
  cache.set(part,result)
  return result
}
export const same=(a,b)=>a.distanceToSquared(b)<1e-9
export const matches=(a,b)=>same(a.a,b.a)&&same(a.b,b.b)||same(a.a,b.b)&&same(a.b,b.a)
export function joins(part,parts){
  const edges=parts.filter(p=>p!==part).flatMap(p=>geometry(p).edges)
  return geometry(part).edges.filter(e=>edges.some(other=>matches(e,other)))
}
export function connected(parts){
  const seen=new Set(parts.slice(0,1))
  for(const p of seen)for(const b of parts)if(!seen.has(b)&&joins(b,[p]).length)seen.add(b)
  return seen.size===parts.length
}
// Separating axes of thin, inset convex prisms. Edge sharing is allowed.
// Cutouts are conservatively treated as solid for collision checks.
export function collides(a,b){
  const A=geometry(a), B=geometry(b)
  if(A.p.distanceToSquared(B.p)>5.01)return false
  function separated(d){
    if(d.lengthSq()<1e-10)return false
    const n=d.clone().normalize()
    const interval=g=>{
      const dots=g.points.map(t=>t.dot(n)), t=Math.abs(g.normal.dot(n))
      const pad=.007*t-.017*Math.sqrt(Math.max(0,1-t*t))
      return [Math.min(...dots)-pad,Math.max(...dots)+pad]
    }
    const [l,r]=interval(A),[s,t]=interval(B)
    return r<=s||t<=l
  }
  return !(A.planes.some(separated)||B.planes.some(separated)||
    A.axes.some(i=>B.axes.some(j=>separated(i.clone().cross(j)))))
}
export function valid(part,parts){
  return geometry(part).points.every(a=>a.y>=-1e-5)&&!parts.some(p=>p!==part&&collides(part,p))
}
export function rotate(part,edge,angle){
  const r=new Quaternion().setFromAxisAngle(edge.dir,angle*deg)
  return panel(part.k,part.c,v(...part.p).sub(edge.a).applyQuaternion(r).add(edge.a),
    r.multiply(new Quaternion(...part.q)).normalize())
}
// Map a local basis to the reversed target segment, then rotate about that seam.
export function attach(k,c,i,edge,angle=0){
  const {a,b}=kit[k].edges[i],dir=b.clone().sub(a).normalize()
  const q=basis(edge.dir.clone().negate(),edge.inside.clone().negate())
    .multiply(basis(dir,z.clone().cross(dir)).invert())
  const base=panel(k,c,edge.b.clone().sub(a.clone().applyQuaternion(q)),q)
  return rotate(base,edge,angle)
}
// Additional angles come from points on the same circle around the hinge.
// This closes gables, pyramids and other non-orthogonal seams without drift.
function closures(part,e,parts){
  const axis=e.dir
  function cylindrical(pt){
    const offset=pt.clone().sub(e.a),d=offset.dot(axis)
    return {d,r:offset.addScaledVector(axis,-d)}
  }
  const targets=parts.flatMap(p=>geometry(p).edges.map(t=>cylindrical(t.a)))
  const angles=new Set()
  for(const vertex of geometry(part).edges){
    const {r,d}=cylindrical(vertex.a)
    if(r.lengthSq()<1e-8)continue
    for(const t of targets){
      if(Math.abs(t.d-d)>1e-6||Math.abs(t.r.lengthSq()-r.lengthSq())>1e-6)continue
      const a=Math.atan2(axis.dot(r.clone().cross(t.r)),r.dot(t.r))/deg
      if(Math.abs(a)>.001)angles.add(Math.round(a*1e7)/1e7)
    }
  }
  return [...angles]
}
export function closeJoint(p,edge,others){
  return closures(p,edge,others).map(angle=>({angle,part:rotate(p,edge,angle)}))
    .filter(t=>valid(t.part,others)&&joins(t.part,others).length>1)
    .sort((a,b)=>joins(b.part,others).length-joins(a.part,others).length||Math.abs(a.angle)-Math.abs(b.angle))[0]
}
export function suggest(k,c,i,e,parts){
  const base=attach(k,c,i,e)
  const options=[0,90,-90,45,-45,135,-135,60,-60,120,-120,...closures(base,e,parts)]
  let best,score=-1
  for(const angle of new Set(options)){
    const part=rotate(base,e,angle)
    if(!valid(part,parts))continue
    const n=joins(part,parts).length
    if(n>score){best={part,angle};score=n}
  }
  return best
}

// Report seam groups, not pairs. A shared three-panel span counts once.
export function inspect(parts){
  const seams=[],groups=parts.map(p=>new Set([p]))
  for(const p of parts)for(const e of geometry(p).edges){
    const group=seams.find(a=>matches(a[0],e))
    if(!group){seams.push([e]);continue}
    group.push(e)
    const a=groups.find(g=>g.has(p)),b=groups.find(g=>g.has(group[0].part))
    if(a!==b){
      for(const t of b)a.add(t)
      groups.splice(groups.indexOf(b),1)
    }
  }
  const size=v()
  for(const axis of ['x','y','z']){
    const coords=parts.flatMap(p=>geometry(p).points.map(t=>t[axis]))
    size[axis]=parts.length?Math.round(50*(Math.max(...coords)-Math.min(...coords))):0
  }
  const grounded=g=>[...g].some(p=>geometry(p).points.some(t=>t.y<.00001))
  return {size,groups,airborne:groups.filter(g=>!grounded(g)),
    joined:seams.filter(g=>g.length>1).length,open:seams.filter(g=>g.length===1).length,
    shared:seams.filter(g=>g.length>2).length}
}
