import {panel,kit,colors,valid,basis,x,y,z,v,h,connected} from './kit.js'

const neg=a=>a.clone().negate()
const face=(k,c,p,u=x,w=y)=>panel(k,c,p,basis(u,w))
const upright=(k,c,p,u=x)=>face(k,c,p,y,neg(u))
const floor=(k,c,p)=>face(k,c,p,x,neg(z))
const slide=(p,u,d)=>p.clone().addScaledVector(u,d)

function gable(width,depth,c){
  const tiles=[], top=2+width*h
  for(const end of [-1,1]){
    const at=j=>v(0,j,end*depth/2)
    if(width===2)tiles.push(face('trapezoid',c,at(2+h/2)))
    tiles.push(face('triangle',c,at(top-2*h/3)))
  }
  for(const side of [-1,1]){
    const up=v(-side*.5,h,0)
    for(let i=0;i<depth;i++){
      const p=v(side*width/4,2+width*h/2,i+.5-depth/2)
      tiles.push(face(width===2?'rectangle':'square',c,p,up,z))
    }
  }
  return tiles
}

export function starter(){
  const c='Turquoise',r='Orange'
  return [
    upright('door',c,v(-.5,1,1)),face('square',c,v(.5,.5,1)),face('window',c,v(.5,1.5,1)),
    face('rectangle',c,v(1,.5,0),z),face('window',c,v(1,1.5,.5),z),face('square',c,v(1,1.5,-.5),z),
    upright('rectangle',c,v(-1,1,.5),z),upright('rectangle',c,v(-1,1,-.5),z),
    ...[.5,1.5].flatMap(j=>[-.5,.5].map(i=>face('square',c,v(i,j,-1)))),
    ...gable(2,2,r),floor('square',r,v(-.5,0,1.5))
  ]
}

function random(seed){
  let state=seed>>>0
  return ()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/2**32)
}
const directions=[z,x,neg(z),neg(x)]
const cell=p=>p.toArray().join(',')
const wall=(p,u)=>({p,u})
function spire(center,color){
  return directions.map(d=>face('triangle',color,slide(center,d,1/3).addScaledVector(y,Math.SQRT2/6),
    y.clone().cross(d),v(0,Math.sqrt(2/3),0).addScaledVector(d,-1/Math.sqrt(3))))
}

// Grow a connected floor plan, then solve the exposed wall cells as an
// exact cover. Vertical and horizontal dominoes share the rectangle budget.
export function solve(seed){
  const rng=random(seed),pick=a=>a[Math.floor(rng()*a.length)]
  function shuffle(a){
    const out=[...a]
    for(let i=out.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[out[i],out[j]]=[out[j],out[i]]}
    return out
  }
  for(let attempt=0;attempt<150;attempt++){
    const [c,r]=shuffle(Object.keys(colors)),roof=pick(['gable','tower','terrace'])
    const w=pick([1,2]),d=pick([1,2,3])
    const rooms=[]
    for(let i=0;i<w;i++)for(let j=0;j<d;j++)rooms.push(v(i+.5-w/2,0,j+.5-d/2))
    if(roof!=='gable'){
      const target=pick([3,4,5,6])
      while(rooms.length<target){
        const candidates=rooms.flatMap(p=>directions.map(n=>p.clone().add(n)))
        rooms.push(pick(candidates.filter(t=>!rooms.some(p=>p.equals(t)))))
      }
    }
    const bounds=rooms.reduce((a,p)=>a.add(p),v()).divideScalar(rooms.length)
    const occupied=new Set(rooms.map(cell)),walls=[]
    const parts=roof==='gable'?gable(w,d,r):[]
    const peak=pick(rooms)
    for(const p of rooms){
      for(const n of directions){
        if(occupied.has(cell(p.clone().add(n))))continue
        const u=y.clone().cross(n)
        for(const j of [.5,1.5])walls.push(wall(slide(slide(p,n,.5),y,j),u))
      }
      if(roof==='gable')continue
      const center=slide(p,y,2)
      if(roof==='tower'&&p===peak)parts.push(...spire(center,r))
      else parts.push(floor('square',r,center))
    }
    const counts=Object.fromEntries(Object.entries(kit).map(([k,t])=>[k,t.count]))
    for(const p of parts)counts[p.k]--
    let budget=900
    const cover=cells=>{
      if(--budget<0||cells.length>counts.square+counts.window+2*(counts.door+counts.rectangle))return false
      if(!cells.length)return counts.door<2&&counts.window<2
      const [a,...rest]=cells
      const candidates=[]
      for(const b of rest){
        if(!a.u.equals(b.u)||a.p.distanceToSquared(b.p)!==1)continue
        const center=a.p.clone().lerp(b.p,.5)
        if(a.p.y!==b.p.y){
          candidates.push([upright('door',c,center,a.u),b],[upright('rectangle',c,center,a.u),b])
        }else if(Math.abs(a.p.clone().sub(b.p).dot(a.u))===1){
          candidates.push([face('rectangle',c,center,a.u),b])
        }
      }
      if(a.p.y>1)candidates.push([face('window',c,a.p,a.u)])
      candidates.push([face('square',c,a.p,a.u)])
      for(const [piece,b] of shuffle(candidates)){
        if(!counts[piece.k])continue
        parts.push(piece);counts[piece.k]--
        if(cover(rest.filter(t=>t!==b)))return true
        counts[piece.k]++;parts.pop()
      }
      return false
    }
    if(!cover(shuffle(walls)))continue
    if(!parts.every(p=>valid(p,parts))||!connected(parts))continue
    const name=pick(['Clover','Willow','Pine','Sunset','Driftwood','Moonlight','Maple','Juniper'])
    return {name:name+' '+({gable:'Cabin',tower:'Tower',terrace:'Clubhouse'})[roof],seed,
      parts:parts.map(p=>({...p,p:v(...p.p).sub(bounds).toArray()}))}
  }
  throw Error('No solution within search budget')
}
