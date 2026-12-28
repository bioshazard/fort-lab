import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {shade} from './shade.js'
import {model} from './models.js'
import {v,x,y,z,kit,geometry,panel,basis} from './kit.js'

function grid(){
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,
    vertexShader:`varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 p;void main(){
      vec2 d=abs(fract(p.xz*2.-.5)-.5)/fwidth(p.xz*2.);
      float line=1.-smoothstep(0.,.95,min(d.x,d.y));
      float dotAlpha=1.-smoothstep(.65,1.45,length(d));
      float fade=1.-smoothstep(2.,10.,length(p.xz));
      gl_FragColor=vec4(.40,.47,.51,(line*.102+dotAlpha*.205)*fade);
    }`})
  const m=new T.Mesh(new T.PlaneGeometry(120,120).rotateX(-Math.PI/2),mat)
  m.renderOrder=-4;m.position.y=-.017
  return m
}
function shadow(){
  const c=document.createElement('canvas');c.width=c.height=1024
  const ctx=c.getContext('2d'),map=new T.CanvasTexture(c)
  const m=new T.Mesh(new T.PlaneGeometry(16,16).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map,color:0x222138,transparent:true,opacity:.64,depthWrite:false}))
  m.position.y=-.015;m.renderOrder=-3
  m.update=parts=>{
    ctx.clearRect(0,0,1024,1024)
    ctx.lineJoin='round';ctx.lineCap='round'
    for(const p of parts){
      const points=geometry(p).points
      ctx.beginPath()
      for(const a of points)ctx.lineTo(512+64*(a.x+a.y*.38),512+64*(a.z-a.y*.27))
      ctx.closePath();ctx.filter='blur(11px)';ctx.fillStyle='#151c2c30';ctx.fill()
      for(const e of geometry(p).edges){
        if(e.a.y>.02||e.b.y>.02)continue
        ctx.beginPath();ctx.moveTo(512+64*e.a.x,512+64*e.a.z);ctx.lineTo(512+64*e.b.x,512+64*e.b.z)
        ctx.filter='blur(4px)';ctx.lineWidth=6;ctx.strokeStyle='#251e3590';ctx.stroke()
      }
    }
    map.needsUpdate=true
  }
  return m
}
function lights(scene){
  const sun=new T.DirectionalLight(0xfff6e7,2.3)
  sun.position.set(-3,5,5);scene.add(sun,new T.HemisphereLight(0xfffcfa,0xdde4fd,1.66))
  const fill=new T.DirectionalLight(0xe3f4ff,.45)
  fill.position.set(2,1,-3);scene.add(fill)
  return sun
}
function thumbs(renderer){
  const s=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.01,100)
  lights(s);renderer.setSize(270,180,false)
  for(const k in kit){
    const m=model(panel(k,'Turquoise',v(),k==='door'?basis(y,x.clone().negate()):undefined))
    s.add(m)
    const size={triangle:1.04,trapezoid:1.49,rectangle:1.5,door:2.19}[k]||1.18
    cam.position.set(.33,.4,1.9);cam.lookAt(0,0,0)
    cam.rotateZ(-.09)
    cam.left=-.75*size;cam.right=.75*size;cam.top=size/2;cam.bottom=-size/2
    cam.updateProjectionMatrix();renderer.render(s,cam)
    document.querySelector('#thumb-'+k).src=renderer.domElement.toDataURL()
    s.remove(m)
  }
}
export function stage(el){
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
  const canvas=renderer.domElement
  thumbs(renderer);el.prepend(canvas)
  renderer.setPixelRatio(Math.min(2,devicePixelRatio))
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,200)
  const controls=new OrbitControls(camera,canvas)
  controls.maxPolarAngle=Math.PI*.5;controls.minZoom=8;controls.maxZoom=1600
  controls.zoomToCursor=true
  const scene=new T.Scene(),objects=new T.Group(),ground=grid(),shadowMesh=shadow()
  const sun=lights(scene)
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera,{left:-5,right:5,bottom:-5,top:5,near:.1,far:25})
  sun.shadow.normalBias=.004;sun.shadow.bias=-.00012
  scene.add(objects,ground,shadowMesh)
  const ray=new T.Raycaster()
  const line=new T.Mesh(new T.CylinderGeometry(.013,.013,1,10),new T.MeshBasicMaterial({color:0xff5c25,depthTest:false}))
  line.visible=false;line.renderOrder=10;scene.add(line)
  const marks=document.querySelector('#marks')
  const pins=document.querySelector('#pins')
  const dots=new T.InstancedMesh(new T.SphereGeometry(.043,10,6),
    new T.MeshBasicMaterial({color:0x008f83}),240)
  dots.frustumCulled=false;dots.visible=false;scene.add(dots)
  const lift=new T.Group()
  scene.add(lift)
  let tunnel=null,swing=null,roofMotion=null
  function animateRoof(tiles,lowering){
    if(matchMedia('(prefers-reduced-motion:reduce)').matches)return
    const materials=new Map()
    for(const part of tiles){
      const m=model(part)
      for(const child of m.children){
        if(!materials.has(child.material)){
          const mat=child.material.clone()
          mat.transparent=true
          materials.set(child.material,mat)
        }
        child.castShadow=false
        child.material=materials.get(child.material)
      }
      lift.add(m)
    }
    if(lowering)objects.children.slice(tunnel.roofIndex).forEach(m=>m.visible=false)
    roofMotion={start:performance.now(),lowering,materials}
    refresh()
  }
  function clearLift(){
    if(!roofMotion)return
    for(const material of roofMotion.materials.values())material.dispose()
    lift.clear()
    objects.children.forEach(m=>m.visible=true)
    roofMotion=null
  }
  function displayMaze(map,showPath,covered){
    clearLift();tunnel=map;swing=null
    pins.hidden=!map||covered
    dots.visible=!!map&&showPath
    if(map){
      const route=map.route
      const [entrance,exit]=map.ends
      const path=[entrance,...route,exit]
      let n=0
      for(let i=1;i<path.length;i++){
        const steps=Math.round(path[i-1].distanceTo(path[i])*8)
        for(let j=0;j<steps;j++){
        const p=path[i-1].clone().lerp(path[i],j/steps)
        dots.setMatrixAt(n++,new T.Matrix4().makeTranslation(p.x,.035,p.z))
        }
      }
      dots.count=n;dots.instanceMatrix.needsUpdate=true
    }
    refresh()
  }
  function animateGate(i,from){
    if(!tunnel||matchMedia('(prefers-reduced-motion:reduce)').matches)return
    const {index,at,center}=tunnel.gates[i]
    const axis=at.clone().setY(.5)
    const old=geometry(from).p.clone().sub(axis),next=center.clone().sub(axis)
    const angle=Math.atan2(next.clone().cross(old).y,next.dot(old))
    swing={index,axis,angle,start:performance.now()}
    refresh()
  }
  let ghost,parts=[],ambient=[],focus=-1,hover=-1,dirty=true,edges=[]
  const refresh=()=>{dirty=true}
  controls.addEventListener('change',refresh)
  function renderParts(next,idx=-1){
    if(parts!==next){parts=next;ambient=shade(parts);shadowMesh.update(parts)}
    focus=idx;hover=-1;objects.clear()
    parts.forEach((p,i)=>{
      const m=model(p,i===idx?'selected':'normal',ambient[i])
      m.userData.i=i;objects.add(m)
    })
    refresh()
  }
  function highlight(idx){
    if(idx===hover)return
    for(const i of [hover,idx]){
      if(i<0||i===focus||!parts[i])continue
      const m=model(parts[i],i===idx?'hover':'normal',ambient[i])
      objects.children[i].children.forEach((child,j)=>child.material=m.children[j].material)
    }
    hover=idx;refresh()
  }
  function preview(p,ok=true){
    if(ghost)scene.remove(ghost)
    if(p){ghost=model(p,ok?'ghost':'invalid');scene.add(ghost)}
    else ghost=null
    refresh()
  }
  function hinge(edge){
    line.visible=!!edge
    if(edge){
      line.position.copy(edge.a).lerp(edge.b,.5)
      line.quaternion.setFromUnitVectors(y,edge.dir)
    }
    refresh()
  }
  function mark(list){
    marks.replaceChildren()
    edges=list.map((e,i)=>{
      const node=document.createElement('span')
      node.className='mark';marks.append(node)
      return {node,pos:e.a.clone().lerp(e.b,.5),e,i}
    })
    refresh()
  }
  function project(pos){
    const a=pos.clone().project(camera)
    return {x:(a.x+1)*el.clientWidth/2,y:(1-a.y)*el.clientHeight/2,depth:a.z}
  }
  function updateOverlay(){
    for(const a of edges){
      const p=project(a.pos)
      Object.assign(a,p)
      a.node.style.transform='translate('+Math.round(a.x)+'px,'+Math.round(a.y)+'px)'
      const hits=cast(a.x,a.y)
      a.hidden=hits.length&&hits[0].point.distanceTo(a.pos)>.075
      a.node.hidden=!!a.hidden
    }
    if(!pins.hidden){
      const points=[...tunnel.ends,...tunnel.gates.map(g=>objects.children[g.index].position.clone().setY(1.11))]
      points.forEach((pt,i)=>{
        const {x,y}=project(pt)
        pins.children[i].style.left=x+'px'
        pins.children[i].style.top=y+'px'
      })
    }
    const q=camera.quaternion.clone().invert()
    for(const [i,u] of [x,y,z].entries()){
      const d=u.clone().applyQuaternion(q),node=document.querySelectorAll('#axes button')[i]
      node.style.transform='translate('+d.x*29+'px,'+(-d.y*29)+'px)'
      node.style.zIndex=Math.round(d.z*10)+15
      const stem=document.querySelectorAll('#axes i')[i]
      stem.style.transform='rotate('+Math.atan2(-d.y,d.x)+'rad) scaleX('+Math.hypot(d.x,d.y)+')'
    }
  }
  function cast(px,py){
    ray.setFromCamera(new T.Vector2(2*px/el.clientWidth-1,1-2*py/el.clientHeight),camera)
    return ray.intersectObjects(objects.children,true)
  }
  function pick(event){
    const rect=canvas.getBoundingClientRect(),px=event.clientX-rect.left,py=event.clientY-rect.top
    const hits=cast(px,py)
    const idx=hits[0]?.object.parent.userData.i??-1
    const point=ray.ray.intersectPlane(new T.Plane(y,0),v())
    const near=edges.filter(t=>!t.hidden).map(t=>({...t,d:Math.hypot(t.x-px,t.y-py)})).sort((a,b)=>a.d-b.d||a.depth-b.depth)
    return {point,idx,edge:near[0]?.d<38?near[0].e:null}
  }
  function fit(view){
    const w=el.clientWidth,h=el.clientHeight,small=matchMedia('(max-width: 760px)').matches
    const wide=small&&matchMedia('(max-height:550px)').matches
    const left=wide?215:small?22:Math.min(315,w*.29),right=wide?56:small?22:85,top=small?65:70,bottom=wide?65:small?251:125
    const dir=view||camera.position.clone().sub(controls.target)
    camera.position.copy(dir).normalize().multiplyScalar(64)
    controls.target.set(0,0,0);camera.lookAt(controls.target);camera.updateMatrixWorld()
    const bounds=new T.Box3()
    for(const p of parts)for(const t of geometry(p).points)bounds.expandByPoint(t.clone().applyMatrix4(camera.matrixWorldInverse))
    if(!parts.length)bounds.expandByPoint(v().applyMatrix4(camera.matrixWorldInverse))
    const center=bounds.getCenter(v()).applyMatrix4(camera.matrixWorld),size=bounds.getSize(v())
    camera.zoom=Math.max(8,Math.min((w-left-right)/Math.max(size.x,3.4),(h-top-bottom)/Math.max(size.y,3.3)))
    camera.position.add(center);controls.target.copy(center)
    camera.setViewOffset(w,h,(right-left)/2,(bottom-top)/2,w,h)
    camera.updateProjectionMatrix();controls.update();refresh()
  }
  function resize(){
    const w=el.clientWidth,h=el.clientHeight
    renderer.setSize(w,h,false)
    Object.assign(camera,{left:-w/2,right:w/2,top:h/2,bottom:-h/2})
    fit()
  }
  const home=()=>fit(tunnel?v(.29,2.5,1):v(.81,.5,1))
  camera.position.set(.81,.5,1)
  new ResizeObserver(resize).observe(el)
  function draw(){
    requestAnimationFrame(draw)
    if(!dirty)return
    dirty=false
    if(swing){
      const {index,start,angle,axis}=swing
      const t=Math.min(1,(performance.now()-start)/360)
      const rotation=new T.Quaternion().setFromAxisAngle(y,angle*(1-t*t*(3-2*t)))
      const m=objects.children[index]
      m.quaternion.fromArray(parts[index].q).premultiply(rotation)
      m.position.fromArray(parts[index].p).sub(axis).applyQuaternion(rotation).add(axis)
      dirty=t<1
      if(!dirty)swing=null
    }
    if(roofMotion){
      const {start,lowering,materials}=roofMotion
      const t=Math.min(1,(performance.now()-start)/400)
      const f=lowering?1-t:t
      lift.position.y=f*f*1.8
      for(const mat of materials.values())mat.opacity=1-f*f
      if(t===1)clearLift()
      else dirty=true
    }
    renderer.render(scene,camera);updateOverlay()
  }
  resize();draw()
  return {canvas,controls,displayMaze,animateRoof,animateGate,renderParts,preview,highlight,mark,hinge,pick,fit,home,
    grid(){ground.visible=!ground.visible;refresh();return ground.visible},
    zoom(f){camera.zoom=T.MathUtils.clamp(camera.zoom*f,8,1600);camera.updateProjectionMatrix();refresh()}}
}
