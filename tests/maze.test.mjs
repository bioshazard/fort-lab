import test from 'node:test'
import assert from 'node:assert/strict'
import {maze,mapFor,center} from '../src/maze.js'
import {geometry,connected,valid,validate,joins,keys,kit} from '../src/kit.js'

// Reconstruct the passage graph from the 3D wall segments independently
// of the generator. No reliance on its internal cell adjacency list.
function check(m){
  const {roofIndex,gates,route}=mapFor(m)
  const floor=m.parts.slice(0,roofIndex)
  const spans=floor.flatMap(p=>geometry(p).edges.filter(e=>Math.max(e.a.y,e.b.y)<1e-6))
  const blocked=p=>spans.some(e=>e.a.clone().lerp(e.b,.5).distanceTo(p)<1e-7)
  const cells=Array.from({length:16},(_,i)=>center(i))
  const openings=[]
  for(const p of cells)for(const axis of ['x','z'])if(Math.abs(p[axis])===1.5){
    const outside=p.clone()
    outside[axis]=Math.sign(p[axis])*2
    if(!blocked(outside))openings.push(p)
  }
  assert.deepEqual(openings,[route.at(-1),route[0]])
  assert.equal(spans.length,23)
  const start=cells.find(p=>p.equals(route[0]))
  const paths=new Map([[start,[start]]])
  for(const [p,path] of paths)for(const q of cells){
    if(paths.has(q)||p.distanceTo(q)!==1||blocked(p.clone().lerp(q,.5)))continue
    paths.set(q,[...path,q])
  }
  assert.equal(paths.size,16)
  assert.deepEqual(paths.get(openings[0]),route)
  assert(route.length>=8)
  assert.equal(gates.length,2)
  for(const gate of gates){
    const part=m.parts[gate.index]
    assert.equal(part.k,'square')
    assert(joins(part,floor).some(e=>e.a.clone().lerp(e.b,.5).distanceTo(gate.at.clone().setY(.5))<1e-7))
  }
  assert(validate(m.parts))
  for(const k of keys)assert.equal(m.parts.filter(p=>p.k===k).length,kit[k].count)
  assert(connected(m.parts)&&m.parts.every(p=>valid(p,m.parts)))
  return route.map(p=>p.toArray().join(',')).join('/')
}
test('31 panels, two hinged gates and four distinct solvable routes across 200 mazes',()=>{
  const shapes=new Set()
  for(let i=0;i<200;i++){
    const designs=[0,1,2,3].map(mask=>maze(i,mask,'square'))
    const routes=designs.map(check)
    assert.equal(new Set(routes).size,4)
    shapes.add(routes.join('_'))
    const first=mapFor(designs[0])
    for(const [j,g] of first.gates.entries()){
      const other=mapFor(designs[1<<j]).gates[j]
      assert(other.at.equals(g.at))
      const axis=g.at.clone().setY(.5)
      const from=g.center.clone().sub(axis),to=other.center.clone().sub(axis)
      assert(Math.abs(from.dot(to))<1e-8)
      assert(Math.abs(from.length()-.5)<1e-8)
      assert.deepEqual(designs[0].parts.filter((_,i)=>i!==g.index),designs[1<<j].parts.filter((_,i)=>i!==g.index))
    }
  }
  console.log(shapes.size,"unique route sets")
  assert(shapes.size>190)
  assert.deepEqual(maze(1,3,"square"),maze(1,3,"square"))
  assert.throws(()=>maze(-1))
  assert.throws(()=>maze(12,4))
})

function assertClearRoute(m,map){
  const steps=[map.ends[0],...map.route,map.ends[1]]
  function turn(a,b,c){
    return (b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x)
  }
  for(const wall of m.parts.slice(0,map.roofIndex)){
    const [a,b]=geometry(wall).points
    for(let i=1;i<steps.length;i++){
      const p=steps[i-1],q=steps[i]
      assert(!(turn(a,b,p)*turn(a,b,q)<0&&turn(p,q,a)*turn(p,q,b)<0),'Route intersects a wall')
    }
  }
}
test('mixed tunnels have a flat hex canopy and two reversible 60° switches',()=>{
  const reference=maze(123)
  for(let seed=0;seed<60;seed++){
    const runs=[0,1,2,3].map(mask=>maze(seed,mask))
    const first=mapFor(runs[0])
    const canopy=runs[0].parts.slice(first.roofIndex).filter(p=>['triangle','trapezoid'].includes(p.k))
    assert.equal(canopy.length,10)
    assert(canopy.every(p=>geometry(p).points.every(t=>Math.abs(t.y-1)<1e-8&&t.z<=1e-8)))
    const exposed=canopy.flatMap(p=>geometry(p).edges.filter(e=>!joins(p,canopy).includes(e)))
    assert.equal(exposed.length,12)
    assert(connected(canopy))
    const routes=new Set()
    for(const m of runs){
      const map=mapFor(m)
      assert(validate(m.parts)&&m.parts.length===31)
      assert(connected(m.parts)&&m.parts.every(p=>valid(p,m.parts)))
      assertClearRoute(m,map)
      routes.add(JSON.stringify(map.route))
      for(const [j,g] of map.gates.entries()){
        assert.equal(m.parts[g.index].k,'square')
        assert(g.center.z<=0&&g.at.z<=0)
        assert(joins(m.parts[g.index],m.parts).some(e=>e.a.clone().lerp(e.b,.5).distanceTo(g.at.clone().setY(.5))<1e-7),'Gate must hinge at a fixed wall')
        const axis=g.at.clone().setY(.5)
        const other=mapFor(runs[m.mask^(1<<j)]).gates[j]
        const u=g.center.clone().sub(axis),w=other.center.clone().sub(axis)
        assert(Math.abs(u.angleTo(w)-Math.PI/3)<1e-7)
      }
    }
    assert.equal(routes.size,4)
  }
  assert.deepEqual(maze(123),reference)
})
