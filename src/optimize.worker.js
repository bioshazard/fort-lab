import {optimizer} from './search.js'

self.onmessage=({data:{seed,weights,previous}})=>{
  const opt=optimizer(seed,weights,previous)
  let sent=null
  // Publish only improvements, at a low enough rate for mobile renderers.
  function advance(){
    const start=performance.now()
    do opt.step()
    while(performance.now()-start<220)
    const {tries,layouts,best,winner,stats}=opt.result()
    self.postMessage({tries,layouts,best,stats,recipe:winner===sent?null:winner})
    sent=winner
    setTimeout(advance,18)
  }
  advance()
}
