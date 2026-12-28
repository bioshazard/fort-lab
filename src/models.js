import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {kit,colors,v,z} from './kit.js'

// A repeatable layer of fine fibres over a coarser mottled felt base.
function fabric(webbing=false){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
  canvas.width=canvas.height=512
  let seed=4
  const rand=()=>((seed=Math.imul(48271,seed)>>>0)/4294967296)
  ctx.fillStyle='#bbb';ctx.fillRect(0,0,512,512)
  if(webbing){
    for(let i=0;i<512;i+=3){
      ctx.fillStyle='#fff5';ctx.fillRect(0,i,512,1)
      ctx.fillStyle='#0002';ctx.fillRect(i,0,1,512)
    }
    ctx.fillStyle='#fff8'
    for(let i=0;i<512;i+=8)for(const j of [48,462])ctx.fillRect(i,j,5,12)
  }else{
    for(let i=0;i<100000;i++){
      const x=rand()*512,y=rand()*512,t=rand()*Math.PI,l=rand()*8
      ctx.strokeStyle=rand()>.57?'#1e28383c':'#ffffff62'
      ctx.lineWidth=rand()*1.5+.4
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(t)*l,y+Math.sin(t)*l);ctx.stroke()
    }
  }
  const map=new T.CanvasTexture(canvas)
  map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=8
  map.colorSpace=T.SRGBColorSpace
  if(webbing)map.repeat.set(1,1)
  else map.repeat.set(.8,.8)
  return map
}
const felt=fabric(),tape=fabric(true)
const molds={},materials={}
function cut(width){
  const w=width/2,d=.33,r=.055
  const p=new T.Path()
  p.moveTo(-w+r,-d);p.lineTo(w-r,-d);p.quadraticCurveTo(w,-d,w,-d+r)
  p.lineTo(w,d-r);p.quadraticCurveTo(w,d,w-r,d);p.lineTo(-w+r,d)
  p.quadraticCurveTo(-w,d,-w,d-r);p.lineTo(-w,-d+r);p.quadraticCurveTo(-w,-d,-w+r,-d)
  return p
}
function extrude(s,depth,bevel){
  return new T.ExtrudeGeometry(s,{depth:depth-2*bevel,bevelThickness:bevel,bevelSize:bevel,
    bevelSegments:2,curveSegments:6}).translate(0,0,-depth/2+bevel)
}
function makeMold(k){
  const {points,hole}=kit[k],n=points.length
  const shape=new T.Shape(points.map(a=>new T.Vector2(a.x*.985,a.y*.985)))
  if(hole)shape.holes.push(cut(hole))
  const face=extrude(shape,.017,.0018)
  const rails=[],caps=[]
  for(let i=0;i<n;i++){
    const a=points[i],b=points[(i+1)%n],prev=points[(i+n-1)%n]
    const u=b.clone().sub(a).normalize(),w=prev.clone().sub(a).normalize()
    const inside=z.clone().cross(u),l=a.distanceTo(b),angle=Math.atan2(u.y,u.x)
    const center=a.clone().lerp(b,.5).addScaledVector(inside,.024)
    const rail=new RoundedBoxGeometry(l-.123,.041,.023,2,.006)
    const uv=rail.attributes.uv
    for(let j=0;j<uv.count;j++)uv.setX(j,uv.getX(j)*l)
    rails.push(rail.rotateZ(angle).translate(...center.toArray()))
    // Injection-moulded corner housings overlap the end of each woven binding.
    const corner=a.clone().lerp(v(),.012)
    const tip=(d,s)=>corner.clone().addScaledVector(d,s)
    const cap=new T.Shape([corner,tip(u,.091),tip(w,.091)].map(t=>new T.Vector2(t.x,t.y)))
    caps.push(extrude(cap,.026,.0028))
    if(l>1.5){
      caps.push(new RoundedBoxGeometry(.066,.043,.025,2,.004).rotateZ(angle).translate(...center.toArray()))
    }
  }
  return [face,mergeGeometries(rails),mergeGeometries(caps)]
}
function finish(color,state,shading){
  const transparent=state==='ghost'||state==='invalid'
  const tint=new T.Color(state==='invalid'?'#ff314a':colors[color])
  const make=(color,map,roughness)=>new T.MeshStandardMaterial({color,map,roughness,
    transparent,opacity:transparent?.52:1,depthWrite:!transparent,
    emissive:state==='selected'?0x23403e:state==='hover'?0x141719:0})
  const set=[make(state==='invalid'?0xffa1a1:0xc9d1dd,felt,.95),make(tint.clone().multiplyScalar(1.7),tape,.78),
    make(tint.clone().multiplyScalar(1.16),null,.45)]
  const [a,b]=shading
  for(const mat of set){
    mat.customProgramCacheKey=()=> 'ambient'
    mat.onBeforeCompile=shader=>{
      shader.uniforms.visibility={value:new T.Vector2(1-.095*a,1-.095*b)}
      shader.vertexShader='varying float side;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n side=normal.z;')
      shader.fragmentShader='varying float side; uniform vec2 visibility;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
        'outgoingLight *= mix(visibility.y,visibility.x,side*.5+.5);\n#include <opaque_fragment>')
    }
  }
  return set
}
export function model(part,state='normal',shading=[0,0]){
  const group=new T.Group()
  const meshes=molds[part.k]??=makeMold(part.k)
  const mats=materials[part.c+state+shading]??=finish(part.c,state,shading)
  meshes.forEach((geo,i)=>{
    const m=new T.Mesh(geo,mats[i])
    m.castShadow=m.receiveShadow=!m.material.transparent
    group.add(m)
  })
  group.position.fromArray(part.p);group.quaternion.fromArray(part.q)
  return group
}
