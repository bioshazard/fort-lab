import {examples} from '../src/examples.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {optimized,optimizer,presets,freeMap,score} from '../src/search.js'
import {graph,replay} from '../src/footprint.js'
import {geometry,joins,connected,validate,valid,kit,keys} from '../src/kit.js'

// Rebuild the walkable graph by crossing the actual rendered wall spans.
// Independent of both the search tree and the stored gate masks.
function verify(recipe){
  const g=graph(replay(recipe.genes))
  const routes=new Set(),distances=[],stats=freeMap(optimized(recipe)).stats
  for(let mask=0;mask<1<<stats.gates;mask++){
    const design=optimized(recipe,mask)
    const {parts}=design
    const map=freeMap(design)
    const walls=parts.slice(0,map.roofIndex)
    assert.equal(parts.length,31)
    for(const k of keys)assert.equal(parts.filter(p=>p.k===k).length,kit[k].count)
    assert(validate(parts)&&connected(parts)&&parts.every(p=>valid(p,parts)))
    const locked=walls.slice(0,-stats.gates)
    for(const {at,index} of map.gates){
      const part=parts[index]
      assert.equal(part.k,'square')
      assert(joins(part,locked).some(e=>e.a.clone().lerp(e.b,.5).distanceTo(at.clone().setY(.5))<1e-6))
    }
    const blocks=walls.flatMap(p=>geometry(p).edges.filter(e=>Math.abs(e.a.y)+Math.abs(e.b.y)<1e-6)
      .map(e=>e.a.clone().lerp(e.b,.5)))
    const open=e=>!blocks.some(p=>p.distanceTo(e.mid)<1e-6)
    const gaps=g.outer.filter(open)
    assert.equal(gaps.length,2)
    const [entry,exit]=map.ends.map(point=>gaps.find(e=>e.mid.distanceTo(point)<.29))
    const paths=new Map([[entry.a,[entry.a]]])
    for(const [i,route] of paths)for(const e of g.cells[i].edges.filter(open)){
      const j=e.a===i?e.b:e.a
      if(j>=0&&!paths.has(j))paths.set(j,[...route,j])
    }
    assert.equal(paths.size,g.cells.length)
    const indices=paths.get(exit.a)
    routes.add(indices.join())
    const route=indices.map(i=>g.cells[i].p)
    assert.deepEqual(route,map.route)
    const points=[entry.mid,...route,exit.mid]
    const length=points.slice(1).reduce((n,p,i)=>n+p.distanceTo(points[i]),0)/2
    assert(Math.abs(length-map.meters)<1e-6)
    distances.push(length)
  }
  assert.equal(routes.size,1<<stats.gates)
  assert(Math.abs(stats.min-Math.min(...distances))<1e-6)
  assert(Math.abs(stats.max-Math.max(...distances))<1e-6)
  assert(stats.coverage>0&&stats.coverage<=1)
}

test('free growth, stock, hinge anchors, route diversity and worst-case distances',()=>{
  const footprints=new Set()
  for(const [i,weights] of Object.values(presets).entries()){
    const opt=optimizer(154+i*6784,weights)
    let previous=-Infinity
    for(let n=0;n<44;n++){
      opt.step()
      const {best,winner}=opt.result()
      if(best>previous){
        verify(winner)
        footprints.add(JSON.stringify(winner.genes))
        previous=best
      }
      assert(best>=previous)
    }
    const {winner,best,stats}=opt.result()
    assert(winner)
    assert.equal(best,score(stats,weights))
    const restored=JSON.parse(JSON.stringify(winner))
    assert.deepEqual(optimized(restored),optimized(winner))
    const resume=optimizer(22,weights,restored)
    resume.step()
    assert(resume.result().best>=best)
    assert.throws(()=>optimized(restored,1<<stats.gates))
    assert.throws(()=>optimized({...winner,ends:[0,0]}))
  }
  assert(footprints.size>=5)
})
test('scoring prefers robust length, gates, dead ends, darkness and compactness independently',()=>{
  const a={min:2,max:7,mean:6,dead:2,change:.5,gates:2,coverage:.5,width:2,depth:2}
  for(const [i,attr] of ['min','gates','dead','coverage','width'].entries()){
    const w=[0,0,0,0,0];w[i]=10
    const b={...a,[attr]:a[attr]+(i===4?-.2:.2)}
    assert(score(b,w)>score(a,w))
  }
  assert(score({...a,min:5,max:6},presets.Endurance)>score(a,presets.Endurance))
})

test('published example mazes retain all their routes',()=>{
  verify(examples.switchback.recipe)
  verify(examples.longway.recipe)
  const m=freeMap(optimized(examples.switchback.recipe))
  assert.equal(m.gates.length,3)
  assert(m.stats.min>5&&m.stats.max>7.8)
  assert(freeMap(optimized(examples.longway.recipe,1)).meters>8.69)
})
