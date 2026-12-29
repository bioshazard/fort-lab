import {v,y,h,basis,panel,connected,valid,validate,geometry} from './kit.js'
import {graph,grow,replay,legacyShape} from './footprint.js'
import {wall,squareRoof} from './maze.js'

export const presets={
  Balanced:[7,6,4,4,4],
  Endurance:[10,1,1,1,1],
  Shapeshifter:[3,10,0,1,1],
  Labyrinth:[4,3,10,1,1],
  Blackout:[3,2,1,10,2]
}
export const labels=['Tunnel length','Gates','Dead ends','Roof coverage','Compactness']
export const gateColors=['Orange','Turquoise','Marshmallow','Meadow']
function random(seed){
  let s=seed>>>0
  function roll(){
    s=(s+0x6D2B79F5)>>>0
    let n=Math.imul(s^s>>>15,s|1)
    n^=n+Math.imul(n^n>>>7,n|61)
    return ((n^n>>>14)>>>0)/4294967296
  }
  function shuffle(a){
    const out=a.slice()
    for(let i=a.length-1;i>0;i--){
      const j=Math.floor(roll()*(i+1));[out[i],out[j]]=[out[j],out[i]]
    }
    return out
  }
  return {roll,pick:a=>a[Math.floor(roll()*a.length)],shuffle}
}
const tip=(e,p)=>e.u===p?e.w:e.u
const pivot=(a,b)=>a.u===b.u||a.u===b.w?a.u:a.w===b.u||a.w===b.w?a.w:null
const other=(e,i)=>e.a===i?e.b:e.a
const mid=(a,b)=>a.clone().lerp(b,.5)
const applyMask=(fixed,gates,m)=>[...fixed,...gates.map((g,j)=>m>>j&1?g.to:g.from)]
function carve(g,rng,parent){
  const roots=g.cells.map(c=>c.id)
  const root=i=>roots[i]===i?i:(roots[i]=root(roots[i]))
  const shuffled=rng.shuffle(g.inside)
  // Preserve most of a successful passage tree when mutating its walls.
  if(parent){
    const prefer=new Set(parent)
    for(const e of shuffled.slice(0,3))prefer.add(e.id)
    shuffled.sort((a,b)=>Number(prefer.has(a.id))-Number(prefer.has(b.id)))
  }
  const walls=[]
  for(const e of shuffled){
    const a=root(e.a),b=root(e.b)
    if(a===b)walls.push(e)
    else roots[a]=b
  }
  return walls
}

// One spanning tree per mask. A second traversal cannot reach extra cells
// via a loop, since we leave exactly N - 1 passages open.
function tree(g,walls){
  const links=g.cells.map(()=>[])
  for(const e of g.inside)if(!walls.includes(e)){
    links[e.a].push(e);links[e.b].push(e)
  }
  const seen=new Set([0])
  for(const i of seen)for(const e of links[i])seen.add(other(e,i))
  return seen.size===links.length?links:null
}
function paths(tree,start){
  const result=[]
  result[start]=[start]
  const q=[start]
  for(const i of q)for(const e of tree[i]){
    const j=other(e,i)
    if(!result[j]){result[j]=result[i].concat(j);q.push(j)}
  }
  return result
}
function switches(g,walls){
  const options=[]
  for(const from of walls)for(const cell of [from.a,from.b]){
    for(const to of g.cells[cell].edges){
      if(to.b<0||walls.includes(to))continue
      const at=pivot(from,to)
      if(!at)continue
      if(!g.edges.some(e=>e!==from&&(e.u===at||e.w===at)&&(e.b<0||walls.includes(e))))continue
      if(tree(g,walls.map(e=>e===from?to:e)))options.push({from,to,at,cell})
    }
  }
  return options
}

// Partition collinear wall runs into singles and doubles. Never match
// through a hinge, even where joining spans would save a rectangle.
function pairWalls(edges,pivots){
  const pairs=[],used=new Set()
  for(const e of edges)if(!used.has(e)){
    const chain=[e]
    for(const start of [e.u,e.w]){
      let at=start,last=e
      while(!pivots.includes(at)){
        const next=edges.find(t=>t!==last&&(t.u===at||t.w===at)&&tip(t,at).distanceToSquared(tip(last,at))>3.9999)
        if(!next)break
        if(start===e.u)chain.unshift(next)
        else chain.push(next)
        at=tip(next,at);last=next
      }
    }
    chain.forEach(t=>used.add(t))
    for(let i=1;i<chain.length;i+=2)pairs.push([chain[i-1],chain[i]])
  }
  return pairs
}
function matchRoof(pairs,n,used=new Set(),start=0){
  if(!n)return []
  for(let i=start;i<pairs.length;i++){
    const e=pairs[i]
    if(used.has(e.a)||used.has(e.b))continue
    used.add(e.a);used.add(e.b)
    const rest=matchRoof(pairs,n-1,used,i+1)
    if(rest)return [e,...rest]
    used.delete(e.a);used.delete(e.b)
  }
}
function prepare(g){
  const slots=g.cells.filter(c=>c.corners.length===4).length
  const remaining=30-g.spans
  if(g.square)return {required:7,roofPairs:[],singles:3}
  if(remaining<4||remaining>slots)return
  for(let n=Math.min(5,Math.floor(remaining/2));n>=2;n--){
    const roofPairs=matchRoof(g.pairs,n)
    if(roofPairs)return {required:9-n,roofPairs,singles:remaining-2*n}
  }
}
function pack(g,stock,fixed,gates,openings){
  const edges=[...g.outer.filter(e=>!openings.includes(e)),...fixed]
  const pivots=gates.map(t=>t.at)
  if(!pivots.every(p=>edges.some(e=>e.u===p||e.w===p)))return
  const pairs=pairWalls(edges,pivots)
  if(pairs.length<stock.required)return
  const doubles=pairs.slice(0,stock.required)
  const used=new Set(doubles.flat())
  return [...doubles.map(([a,b])=>{
    const p=pivot(a,b)
    return {u:tip(a,p),w:tip(b,p)}
  }),...edges.filter(e=>!used.has(e))]
}
function metrics(g,stock,gates,trees,routes,entrance,exit){
  let min=Infinity,max=0,dead=Infinity,total=0
  const sets=[]
  for(const [m,route] of routes.entries()){
    const links=trees[m]
    const leaves=links.reduce((n,a,i)=>n+Number(a.length===1&&i!==entrance.a&&i!==exit.a),0)
    dead=Math.min(dead,leaves)
    const path=route.map(i=>g.cells[i].p)
    let length=entrance.mid.distanceTo(path[0])+exit.mid.distanceTo(path.at(-1))
    const segments=new Set()
    for(let i=1;i<path.length;i++){
      length+=path[i].distanceTo(path[i-1])
      segments.add(Math.min(route[i-1],route[i])*64+Math.max(route[i-1],route[i]))
    }
    sets.push(segments)
    length/=2
    min=Math.min(min,length);max=Math.max(max,length);total+=length
  }
  let change=1
  for(const [i,set] of sets.entries())for(let j=0;j<gates.length;j++){
    if(i>>j&1)continue
    const b=sets[i^(1<<j)]
    let shared=0
    for(const edge of set)if(b.has(edge))shared++
    change=Math.min(change,1-shared/(set.size+b.size-shared))
  }
  const area=g.square?16:g.cells.length-18+9*h
  // Projected material area. Subtract the nominal window and door openings.
  const covered=(g.square?4+6*h/2+6-2*.66**2:9*h+30-g.spans)-2*1.66*.66
  return {min,max,mean:total/routes.length,dead,change,gates:gates.length,coverage:covered/area,
    width:g.width/2,depth:g.depth/2,area:area/4}
}
export function score(m,w){
  const length=(m.min*.72+m.mean*.18+m.max*.10)/7
  const components=[length,m.gates/4*(.88+.12*m.change),m.dead/8,(m.coverage-.4)*2,3/(m.width*m.depth)]
  return components.reduce((n,a,i)=>n+w[i]*a,0)/Math.max(1,w.reduce((a,b)=>a+b,0))*100
}
// Dropping the currently open span of a gate splits a tree in two.
// Every pair that really uses this gate must lie on opposite sides.
// Intersect these cuts for every setting as the gate set grows.
function restrict(links,edge,outer,possible){
  const seen=1<<edge.a
  let cells=seen
  const q=[edge.a]
  for(let j=0;j<q.length;j++){
    const i=q[j]
    for(const e of links[i]){
      const t=other(e,i)
      if(e!==edge&&!(cells>>t&1)){cells|=1<<t;q.push(t)}
    }
  }
  let cut=0,any=0
  for(let i=0;i<outer.length;i++)if(cells>>outer[i].a&1)cut|=1<<i
  for(let i=0;i<possible.length;i++){
    possible[i]&=cut>>i&1?~cut:cut
    any|=possible[i]
  }
  return any!==0
}
function visit(g,stock,fixed,gates,trees,possible,consider){
  for(let i=0;i<possible.length;i++){
    if(!possible[i])continue
    const a=g.outer[i],all=trees.map(t=>paths(t,a.a))
    for(let j=i+1;j<possible.length;j++){
      if(!(possible[i]>>j&1))continue
      const b=g.outer[j]
      const routes=all.map(o=>o[b.a])
      if(routes.some(r=>r.length<6))continue
      const stats=metrics(g,stock,gates,trees,routes,a,b)
      consider(stats,()=>{
        if(!pack(g,stock,fixed,gates,[a,b]))return
        return {genes:g.genes,fixed:fixed.map(e=>e.id),gates:gates.map(t=>[t.from.id,t.to.id]),ends:[a.id,b.id]}
      })
    }
  }
}
function search(g,stock,rng,parent,consider){
  const walls=carve(g,rng,parent)
  const options=rng.shuffle(switches(g,walls))
  if(!options.length)return
  const initial=tree(g,walls)
  const allEnds=g.outer.map((_,i)=>((1<<g.outer.length)-1)&(-2<<i))
  function extend(start,gates,oldTrees,allowed){
    for(let i=start;i<options.length;i++){
      const t=options[i]
      if(gates.some(u=>t.from===u.from||t.to===u.to||t.at===u.at||u.cell===t.cell))continue
      const next=[...gates,t],fixed=walls.filter(e=>!next.some(c=>c.from===e))
      if(!next.every(p=>fixed.concat(g.outer).some(e=>e.u===p.at||e.w===p.at)))continue
      const trees=oldTrees.slice(),possible=allowed.slice()
      if(!oldTrees.every(links=>restrict(links,t.to,g.outer,possible)))continue
      if(pairWalls(g.outer.concat(fixed),next.map(t=>t.at)).length<stock.required)continue
      for(let mask=oldTrees.length;mask<1<<next.length;mask++){
        const links=tree(g,applyMask(fixed,next,mask))
        if(!links||!next.every((u,j)=>restrict(links,mask>>j&1?u.from:u.to,g.outer,possible)))break
        trees.push(links)
      }
      if(trees.length!==1<<next.length)continue
      visit(g,stock,fixed,next,trees,possible,consider)
      if(next.length<4)extend(i+1,next,trees,possible)
    }
  }
  extend(0,[],[initial],allEnds)
}

function buildRoof(g,stock){
  if(g.square)return squareRoof(a=>a[0])
  const pieces=[],used=new Set()
  for(const t of g.tiles)if(t.k!=='S'){
    const [a,b]=t.points,u=b.clone().sub(a),w=v(-u.z,0,u.x)
    const center=t.k==='T'?g.cells[t.cell].p.clone():b.clone().addScaledVector(w,h/2)
    pieces.push(panel(t.k==='T'?'triangle':'trapezoid','Blue',center.setY(1),basis(u,w)))
  }
  for(const [i,e] of stock.roofPairs.entries()){
    const a=g.cells[e.a].p,b=g.cells[e.b].p
    const u=b.clone().sub(a)
    pieces.push(panel(i<2?'door':'rectangle','Blue',mid(a,b).setY(1),basis(u,y.clone().cross(u))))
    used.add(e.a);used.add(e.b)
  }
  for(const c of g.cells.filter(c=>c.corners.length===4&&!used.has(c.id)).slice(0,stock.singles)){
    const u=c.corners[1].clone().sub(c.corners[0])
    pieces.push(panel('square','Blue',c.p.clone().setY(1),basis(u,y.clone().cross(u))))
  }
  return pieces
}
const fail=()=>{throw Error('Invalid optimized design')}
function decode(recipe){
  const g=graph(replay(recipe.genes)),stock=prepare(g)
  if(!stock||!Array.isArray(recipe.gates)||recipe.gates.length<1||recipe.gates.length>4||
    !Array.isArray(recipe.fixed)||recipe.fixed.length+recipe.gates.length!==g.inside.length-g.cells.length+1||
    !Array.isArray(recipe.ends)||recipe.ends.length!==2)fail()
  const lookup=i=>Number.isInteger(i)&&g.edges[i]||fail()
  const ends=recipe.ends.map(lookup),fixed=recipe.fixed.map(lookup)
  if(ends.some(e=>e.b>=0)||fixed.some(e=>e.b<0))fail()
  const gates=recipe.gates.map(([i,j])=>{
    const from=lookup(i),to=lookup(j),at=pivot(from,to)
    const cell=[from.a,from.b].find(k=>k===to.a||k===to.b)
    if(!at||from.b<0||to.b<0||cell===undefined)fail()
    return {from,to,at,cell}
  })
  const unique=items=>new Set(items).size===items.length
  if(!unique(gates.map(t=>t.at))||!unique(gates.map(t=>t.cell))||
    !unique([...fixed,...ends,...gates.flatMap(t=>[t.from,t.to])]))fail()
  const runs=pack(g,stock,fixed,gates,ends)
  if(!runs)fail()
  const roof=buildRoof(g,stock)
  let windows=2-roof.filter(p=>p.k==='window').length
  // Put observation windows in the boundary when there is room. The
  // two large door openings stay up top as skylights.
  runs.sort((a,b)=>Number(g.outer.includes(b))-Number(g.outer.includes(a)))
  const base=runs.map(({u,w})=>{
    const p=wall(u,w)
    if(windows&&p.k==='square'){windows--;p.k='window'}
    return p
  })
  const switches=gates.map(({at,from,to},i)=>({at,index:base.length+i,
    positions:[from,to].map(e=>wall(at,tip(e,at),gateColors[i]))}))
  const states=[],routes=[],trees=[]
  for(let mask=0;mask<1<<gates.length;mask++){
    const links=tree(g,applyMask(fixed,gates,mask))
    if(!links)fail()
    trees.push(links)
    routes.push(paths(links,ends[0].a)[ends[1].a])
    const pieces=switches.map((t,i)=>t.positions[mask>>i&1])
    const parts=[...base,...pieces,...roof]
    if(!mask&&(!validate(parts)||parts.length!==31))fail()
    if(!(mask?pieces:parts).every(p=>valid(p,parts))||!connected(parts))fail()
    states.push(parts)
  }
  if(!unique(routes.map(r=>r.join())))fail()
  const stats=metrics(g,stock,gates,trees,routes,...ends)
  return {stats,states,switches,roofIndex:states[0].length-roof.length,
    ends:ends.map(e=>e.mid.clone().addScaledVector(e.mid.clone().sub(g.cells[e.a].p).normalize(),.28)),
    routes:routes.map(r=>r.map(i=>g.cells[i].p))}
}
const plans=new WeakMap()
function plan(recipe){
  if(!plans.has(recipe))plans.set(recipe,decode(recipe))
  return plans.get(recipe)
}
export function optimized(recipe,mask=0){
  const {states}=plan(recipe)
  if(!Number.isInteger(mask)||!states[mask])fail()
  return {name:'Custom maze',layout:'free',recipe,mask,parts:states[mask]}
}
export function freeMap(design){
  const {mask,recipe,parts}=design
  const {switches,stats,ends,routes,roofIndex}=plan(recipe)
  const route=routes[mask]
  const path=[ends[0],...route,ends[1]]
  const meters=(path.slice(1).reduce((n,p,i)=>n+p.distanceTo(path[i]),0)-.56)/2
  return {ends,stats,meters,route,roofIndex,gates:switches.map(g=>({
    index:g.index,at:g.at,center:geometry(parts[g.index]).p
  }))}
}

// A small elite pool keeps both footprint and passage genes. Mutations
// sometimes retain an outline and sometimes cross the growth orders.
export function optimizer(seed,weights=presets.Balanced,previous=null){
  const rng=random(seed),elite=[]
  let tries=0,layouts=0,best=-Infinity,winner=null
  function accept(recipe){
    const {stats}=plan(recipe)
    const value=score(stats,weights)
    if(value>best){best=value;winner=recipe}
    const old=elite.findIndex(t=>JSON.stringify(t.recipe.genes)===JSON.stringify(recipe.genes))
    if(old>=0){
      if(elite[old].value>=value)return
      elite.splice(old,1)
    }
    elite.push({recipe,value})
    elite.sort((a,b)=>b.value-a.value)
    elite.length=Math.min(8,elite.length)
  }
  if(previous)accept(previous)
  const seeds=[legacyShape(false).genes,legacyShape(true).genes]
  let accepted=0
  function step(){
    const parent=elite.length&&rng.roll()<.34?rng.pick(elite).recipe:null
    const roll=rng.roll()
    const parents=roll<.23?seeds:roll<.58?elite.map(t=>t.recipe.genes):[]
    const state=parent?replay(parent.genes):grow(rng,weights[4]/5,parents)
    if(!state)return
    const g=graph(state),stock=prepare(g)
    if(!stock)return
    layouts++
    const saved=[]
    const consider=(stats,recipe)=>{
      const value=score(stats,weights)
      if(saved.length>=3&&value<=saved.at(-1).value)return
      const data=recipe()
      if(!data)return
      saved.push({value,data});saved.sort((a,b)=>b.value-a.value)
      saved.length=Math.min(saved.length,3)
    }
    for(let i=0;i<18;i++){
      const prior=parent&&i<10?[...parent.fixed,...parent.gates.map(pair=>pair[0])]:null
      search(g,stock,rng,prior,consider);tries++
    }
    for(const t of saved){
      try{accept(t.data);accepted++;break}catch(error){if(error.message!=='Invalid optimized design')throw error}
    }
  }
  return {step,result:()=>({tries,layouts,accepted,best,winner,stats:winner?plan(winner).stats:null})}
}
