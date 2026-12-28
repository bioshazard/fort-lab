import test from 'node:test'
import assert from 'node:assert/strict'
import {kit,keys,colors,geometry,v,panel,validate,joins,connected,valid,collides,
  rotate,attach,closeJoint,matches,suggest,x,y,z,basis,deg} from '../src/kit.js'
import {starter,solve} from '../src/solver.js'
const base=panel('square','Blue',v(0,.5,0))

test('Family Bundle dimensions, inventory and eight 45 degree orientations',()=>{
  assert.deepEqual(keys.map(k=>kit[k].count),[10,2,6,4,7,2])
  assert.equal(Object.keys(colors).length,9)
  for(const k of keys)for(const edge of kit[k].edges)assert(Math.abs(edge.a.distanceTo(edge.b)-1)<1e-10)
  assert(!validate(Array(3).fill({...base,k:'door'})))
  assert(!validate([{...base,q:[0,0,0,0]}]))
  assert(!validate([{...base,c:'no'}]))
  const e=geometry(base).edges[2],orientations=[]
  for(let angle=0;angle<360;angle+=45){
    const p=attach('square','Orange',0,e,angle)
    assert(matches(geometry(p).edges[0],e))
    assert(orientations.every(d=>d.distanceTo(geometry(p).normal)>.01))
    orientations.push(geometry(p).normal)
  }
})
test('either half of every long edge accepts one square without overlap',()=>{
  for(const k of ['rectangle','trapezoid','door']){
    const p={...base,k,p:[0,2,0]}
    const edges=geometry(p).edges.slice(0,2)
    const mates=edges.map(e=>attach('window','Blue',0,e,90))
    const all=[p,...mates]
    assert.equal(joins(p,all).length,2)
    assert(all.every(a=>valid(a,all)))
    assert(connected(all))
    assert.equal(joins(attach('rectangle','Pine',0,edges[1]),[p]).length,2)
  }
})
test('all pairs of spans snap after an arbitrary three-axis transform',()=>{
  for(const k of keys){
    const p=panel(k,'Orange',v(.2,5,1),basis(v(.6,0,.8),y))
    for(const e of geometry(p).edges)for(const other of keys){
      for(const i of kit[other].edges.keys()){
        const a=attach(other,'Pine',i,e,45)
        assert(matches(geometry(a).edges[i],e))
        assert(valid(a,[p]))
      }
    }
  }
})
test('rejects coplanar duplicates, panel crossings and underground folds',()=>{
  assert(collides(base,{...base}))
  assert(collides(base,panel('window','Orange',v(0,.5,0),basis(z,y))))
  assert(!valid(attach('square','Blue',0,geometry(base).edges[0]),[base]))
  assert(valid(suggest('square','Blue',0,geometry(base).edges[0],[base]).part,[base]))
})
test('aligns a sloped roof to the equilateral end from a 45 degree offset',()=>{
  const all=starter()
  const p=all[16],others=all.filter(t=>t!==p)
  const e=geometry(p).edges[0]
  const open=rotate(p,e,45)
  const aligned=closeJoint(open,e,others)
  assert(aligned)
  assert.equal(joins(aligned.part,others).length,joins(p,others).length)
})
test('pyramid closes at the non-grid angle to better than one micron',()=>{
  const all=Array.from({length:50},(_,i)=>solve(i)).find(a=>a.name.endsWith('Tower')).parts
  const p=all.find(t=>t.k==='triangle'),others=all.filter(t=>t!==p)
  const edge=geometry(p).edges[0]
  const theta=Math.acos(1/Math.sqrt(3))/deg
  const closed=closeJoint(rotate(p,edge,theta-45),edge,others)
  assert(closed)
  assert(geometry(p).p.distanceTo(geometry(closed.part).p)<1e-9)
})
test('all layouts are deterministic, connected, grounded and inventory-safe',()=>{
  const names=new Set()
  for(let i=0;i<500;i++){
    const {parts,name}=i?solve(i):{parts:starter(),name:'Starter'}
    names.add(name.split(' ').at(-1))
    assert(validate(parts))
    if(i)assert.equal(parts.length,31)
    assert(connected(parts))
    assert(parts.every(p=>valid(p,parts)))
    assert(parts.some(p=>geometry(p).points.some(t=>Math.abs(t.y)<1e-8)))
    if(i&&i<10)assert.deepEqual(parts,solve(i).parts)
  }
  assert.equal(names.size,4)
})
test('inspection distinguishes detached, airborne and multiply shared seams',async()=>{
  const {inspect}=await import('../src/kit.js')
  const e=geometry(base).edges[2]
  const report=inspect([base,attach('window','Pine',0,e,90),attach('triangle','Blue',0,e,0),
    panel('door','Blue',v(3,2,0))])
  assert.equal(report.joined,1)
  assert.equal(report.shared,1)
  assert.equal(report.groups.length,2)
  assert.equal(report.airborne.length,1)
  assert.equal(report.size.x,225)
})
