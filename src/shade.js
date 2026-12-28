// Estimate ambient visibility on either side of a panel, including the
// opposite walls seen through an open door. Cached once per layout.
import {geometry,kit,v} from './kit.js'
import {Quaternion} from 'three'
const cache=new WeakMap()
function occluded(origin,dir,wall){
  const g=geometry(wall)
  const t=g.normal.dot(dir)
  if(Math.abs(t)<1e-6)return false
  const d=g.p.clone().sub(origin).dot(g.normal)/t
  if(d<.001||d>3.2)return false
  const hit=origin.clone().addScaledVector(dir,d)
  for(const e of g.edges)if(hit.clone().sub(e.a).dot(e.inside)<0)return false
  if(kit[wall.k].hole){
    hit.sub(g.p).applyQuaternion(new Quaternion(...wall.q).invert())
    if(Math.abs(hit.x)<kit[wall.k].hole/2&&Math.abs(hit.y)<.33)return false
  }
  return true
}
export function shade(parts){
  if(cache.has(parts))return cache.get(parts)
  const result=parts.map(p=>{
    const origin=geometry(p).p,rotation=new Quaternion(...p.q)
    return [1,-1].map(side=>{
      let blocked=0
      for(let j=0;j<32;j++){
        const a=j*2.39996,b=Math.sqrt((j+.5)/32)
        const dir=v(Math.cos(a)*b,Math.sin(a)*b,side*Math.sqrt(1-b*b)).applyQuaternion(rotation)
        if(parts.some(o=>o!==p&&occluded(origin,dir,o)))blocked++
      }
      return Math.round(blocked/4)
    })
  })
  cache.set(parts,result)
  return result
}
