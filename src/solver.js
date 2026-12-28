import {Quaternion} from "three"
import {panel,kit,colors,valid,basis,x,y,z,v,h,validate,connected} from './kit.js'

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
function spire(center,color){
  return directions.map(d=>face('triangle',color,slide(center,d,1/3).addScaledVector(y,Math.SQRT2/6),
    y.clone().cross(d),v(0,Math.sqrt(2/3),0).addScaledVector(d,-1/Math.sqrt(3))))
}

// Four equal trapezoids narrow a two-by-two room to a square at the peak.
// Each slant has a half-unit horizontal run and a sqrt(1/2) rise.
export function hip(center,c){
  return directions.map(d=>face('trapezoid',c,slide(center,d,.75).addScaledVector(y,Math.SQRT2/4),
    y.clone().cross(d),v(0,Math.sqrt(2/3),0).addScaledVector(d,-1/Math.sqrt(3))))
}

export function choices(seed){
  const rng=random(Math.imul(seed,0x9e3779b1))
  const pick=a=>a[Math.floor(rng()*a.length)]
  function shuffle(a){
    const out=[...a]
    for(let i=out.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[out[i],out[j]]=[out[j],out[i]]}
    return out
  }
  return {pick,shuffle}
}

// Enumerate the exposed unit faces, leaving openings between neighboring rooms.
function walls(rooms){
  const cells=[]
  for(const {p,height} of rooms)for(const n of directions){
    const adjacent=rooms.find(t=>t.p.equals(p.clone().add(n)))
    // Leave the clerestory open where a lower roof meets the tall wing.
    if(adjacent)continue
    for(let j=0;j<height;j++){
      cells.push({p:slide(slide(p,n,.5),y,j+.5),u:y.clone().cross(n)})
    }
  }
  return cells
}

// Solve the remaining area as an exact matching of long and short pieces.
// Doors must be upright and windows take single upper cells where possible.
function cover(cells,parts,c,shuffle){
  const left=k=>kit[k].count-parts.filter(p=>p.k===k).length
  const pairs=[]
  for(const [i,a] of cells.entries())for(const b of cells.slice(i+1)){
    if(!a.u.equals(b.u)||a.p.distanceToSquared(b.p)!==1)continue
    const upright=a.p.y!==b.p.y
    if(upright||Math.abs(a.p.clone().sub(b.p).dot(a.u))===1)pairs.push({a,b,upright})
  }
  const options=shuffle(pairs),taken=new Set()
  const long=['door','door',...Array(left('rectangle')).fill('rectangle')]
  if(cells.length!==2*long.length+left('square')+left('window'))return false
  function search(i,start){
    const k=long[i]
    if(!k){
      const short=shuffle(cells.filter(a=>!taken.has(a))).sort((a,b)=>b.p.y-a.p.y)
      short.forEach(({p,u},j)=>parts.push(face(j<2?'window':'square',c,p,u)))
      return true
    }
    for(let j=start;j<options.length;j++){
      const {a,b,upright:vertical}=options[j]
      if(taken.has(a)||taken.has(b)||(k==='door'&&!vertical))continue
      taken.add(a);taken.add(b)
      parts.push((vertical?upright:face)(k,c,a.p.clone().lerp(b.p,.5),a.u))
      if(search(i+1,k===long[i+1]?j+1:0))return true
      parts.pop();taken.delete(a);taken.delete(b)
    }
    return false
  }
  return search(0,0)
}

export function solve(seed){
  const {pick,shuffle}=choices(seed)
  const style=pick(['Cabin','Tower','Clubhouse'])
  for(let attempt=0;attempt<32;attempt++){
    const [c,r]=shuffle(Object.keys(colors))
    const level=style==='Clubhouse'?1:2
    const rooms=[-.5,.5].flatMap(i=>[-.5,.5].map(j=>({p:v(i,0,j),height:level})))
    const side=pick([-1,1]),parts=[]
    if(style==='Cabin'){
      const turret=v(1.5*side,0,pick([-.5,.5]))
      rooms.push({p:turret,height:2})
      parts.push(...gable(2,2,r),...spire(slide(turret,y,2),r))
      for(const end of [-1,1]){
        const slope=v(0,-.5,h*end)
        parts.push(face('trapezoid',c,slide(v(0,2,end),slope,h/2),x,slope))
      }
    }else{
      parts.push(...spire(v(0,level+Math.SQRT1_2,0),r),...hip(v(0,level,0),r))
      const length=level===1?3:pick([2,3])
      const parallel=level===2&&(length===3||pick([true,false]))
      const offset=pick([-1,1])*.5
      const center=parallel?v(1.5*side,0,length===3?offset:0):v(side*(1+length/2),0,offset)
      const along=parallel?z:x
      for(let i=0;i<length;i++)rooms.push({p:slide(center,along,i+.5-length/2),height:2})
      for(const p of gable(1,length,r)){
        const relative=v(...p.p),axis=parallel?0:Math.PI/2
        const rotation=basis(z.clone().negate(),y)
        parts.push(panel(p.k,p.c,relative.applyAxisAngle(y,axis).add(center),
          parallel?new Quaternion(...p.q):rotation.multiply(new Quaternion(...p.q))))
      }
    }
    const cells=walls(rooms)
    // Where a compact footprint uses less wall area, tile its interior floor.
    const area=parts.reduce((a,p)=>a+({square:1,rectangle:2}[p.k]??0),0)
    const floorCount=30-cells.length-area
    if(floorCount<0||floorCount>rooms.length)continue
    const tiles=shuffle(rooms).slice(0,floorCount)
    while(tiles.length){
      const {p}=tiles.pop()
      const j=tiles.findIndex(t=>t.p.distanceToSquared(p)===1)
      if(j<0)parts.push(floor('square',c,p))
      else{
        const [other]=tiles.splice(j,1)
        const u=other.p.clone().sub(p)
        parts.push(face('rectangle',c,p.clone().lerp(other.p,.5),u,y.clone().cross(u)))
      }
    }
    if(!cover(cells,parts,c,shuffle))continue
    if(!validate(parts)||parts.length!==31||!parts.every(p=>valid(p,parts))||!connected(parts))continue
    const bounds=rooms.reduce((a,t)=>a.add(t.p),v()).divideScalar(rooms.length)
    return {name:pick(['Clover','Willow','Pine','Sunset','Driftwood','Moonlight','Maple','Juniper'])+' '+style,seed,
      parts:parts.map(p=>({...p,p:v(...p.p).sub(bounds).toArray()}))}
  }
  if(seed===1)throw Error('Invalid fallback layout')
  return {...solve(1),seed}
}
