import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {connected,geometry,valid,validate} from '../src/kit.js'
const url=process.env.LIVE?'https://bios.dev/fort-lab/':'file://'+process.cwd()+'/dist/index.html'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
try{
for(const mobile of [false,true]){
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1366,height:800},hasTouch:mobile})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(8000)
  await page.goto(url)
  const click=id=>page.locator('#'+id)[mobile?'tap':'click']()
  const hit=(x,y)=>mobile?page.touchscreen.tap(x,y):page.mouse.click(x,y)
  const data=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('fort-lab-v1')))
  const marker=async (i=0)=>{
    const m=page.locator('.mark:visible').nth(i)
    await m.waitFor()
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
    const {x,y,width,height}=await m.boundingBox()
    return [x+width/2,y+height/2]
  }
  assert.equal((await data()).parts.length,21)
  await click('audit')
  assert.equal(await page.locator('#status').textContent(),'One connected structure')
  await page.locator('#check .dismiss').click()
  await click('random')
  assert(connected((await data()).parts))
  await click('undo');assert.equal((await data()).name,'The Hideout')
  await click('file');await click('new');assert.equal((await data()).parts.length,0)
  await click('part-rectangle')
  await hit(...(mobile?[191,340]:[794,398]))
  assert.equal((await data()).parts[0].k,'rectangle')
  await click('part-square')
  const first=await marker()
  await hit(...first)
  let parts=(await data()).parts
  assert.equal(parts.length,2)
  assert(connected(parts))
  await click('back')
  parts=(await data()).parts
  if(Math.abs(geometry(parts[1]).p.y)<.01){await click('forward');parts=(await data()).parts}
  assert(Math.abs(geometry(parts[1]).p.y-Math.SQRT1_2*.5)<1e-7)
  assert(connected(parts))
  await page.locator('[title="Pine"]').click()
  assert.equal((await data()).parts[1].c,'Pine')
  await click('undo');await click('redo')
  await click('move');await hit(...await marker(1))
  assert(connected((await data()).parts))
  await click('delete')
  assert.equal((await data()).parts.length,1)
  if(!mobile){
    const b=await page.locator('#part-door').boundingBox()
    await page.mouse.move(b.x+20,b.y+20)
    await page.mouse.down()
    await page.mouse.move(400,350,{steps:3})
    await page.mouse.move(...await marker(0))
    await page.mouse.up()
    assert.equal((await data()).parts[1].k,'door')
    await page.keyboard.press('t');await page.keyboard.press('Escape')
    await click('file')
    const download=page.waitForEvent('download')
    await click('save')
    const file=await (await download).path()
    const saved=await data()
    await click('file');await click('new')
    await page.locator('#upload').setInputFiles(file)
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('fort-lab-v1')).parts.length===2)
    assert.deepEqual(await data(),saved)
    if(process.env.LIVE){
      await page.context().grantPermissions(['clipboard-read','clipboard-write'])
      await click('file');await click('share')
      const shared=await page.evaluate(()=>navigator.clipboard.readText())
      assert(shared.startsWith(url+'#fort='))
      await click('file');await click('new')
      await page.goto('about:blank');await page.goto(shared)
      assert.deepEqual(await data(),saved)
    }
  }
  await click('fit')
  const final=await data()
  assert(validate(final.parts)&&final.parts.every(p=>valid(p,final.parts)))
  await page.reload();assert.deepEqual(await data(),final)
  await click('file');await click('restore')
  await click('part-triangle')
  await marker()
  await page.screenshot({path:'/tmp/fort-active-'+mobile+'.png'})
  assert.deepEqual(errors,[])
  console.log(mobile?'Mobile passed':'Desktop passed')
  await page.close()
}
}finally{await browser.close()}
