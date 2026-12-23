import {chromium,webkit} from '@playwright/test'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const out=process.argv[2]||'dist',qa=process.argv[3]||'qa'
mkdirSync(qa,{recursive:true})
const file=pathToFileURL(resolve(out,'index.html')).href
const catalog=JSON.parse(readFileSync(join(out,'catalog.json')))
const groups=[...catalog.groups,...catalog.writing],summaries=[]
for (const engine of [chromium,webkit]){
 const client=await engine.launch()
 try{
 const page=await client.newPage({offline:true,viewport:{width:1350,height:940}})
 const issues=[]
 page.on('request',r=>{if(/^https?:/.test(r.url()))issues.push(r.url())})
 page.on('pageerror',e=>issues.push(e.message))
 page.setDefaultTimeout(4000)
 await page.addInitScript(()=>{
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{if(window.deny) throw Error('No clipboard');window.copied=value}}})
   navigator.mediaDevices&&(navigator.mediaDevices.getUserMedia=()=>{throw Error('Microphone access')})})
 await page.goto(file);await page.evaluate(()=>document.fonts.ready)
 const pic=async name=>page.screenshot({path:join(qa,engine.name()+'-'+name+'.png')})
 const mode=async m=>{await page.locator('[data-mode='+m+']').click();assert.equal(await page.locator('[data-mode='+m+']').getAttribute('aria-pressed'),'true')}
 const show=async id=>{await page.evaluate(val=>location.hash=val,id);await page.waitForFunction(val=>document.querySelector('#select').value===val,id)}
 const fit=async tag=>{
 const errors=await page.evaluate(()=>{
   const e=[]
   if(document.documentElement.scrollWidth>innerWidth+1)e.push('page overflow')
   for(const node of document.querySelectorAll('#screen .line,#screen .line p,#screen .chapter-head p,#screen h1,#screen h2,#screen h3,#screen button,#screen input,#screen select,#screen a,#screen .result')){
    const r=node.getBoundingClientRect()
    if(!r.width)continue
    if(r.left<-.2||r.right>innerWidth+1||(node.tagName!=='SELECT'&&node.scrollWidth>node.clientWidth+2&&node.clientWidth>0))e.push([node.tagName,r.left,r.right,node.innerText?.slice(0,40),'overflow'])
    if(/^(BUTTON|SELECT)$/.test(node.tagName)&&r.height<43.9)e.push([node.tagName,node.innerText,'short'])
   }
   return e
 });assert.deepEqual(errors,[],tag)
 }
 await pic('home')
 const copy=page.locator('button[data-id="brand.promise"]')
 await copy.click()
 assert.equal(await page.evaluate(()=>window.copied),['en','tr'].map(l=>groups[0].items[0][l].text).join('\n\n'))
 await page.evaluate(()=>window.deny=true)
 await copy.click()
 assert.equal(await page.locator('article textarea').inputValue(),await page.evaluate(()=>window.copied))
 await page.evaluate(()=>window.deny=false)
 await mode('both')
 for(const width of [320,390,768,1024,1350]){
  await page.setViewportSize({width,height:900})
  for(const g of groups){
   await show(g.id);await fit(g.id+' at '+width)
   assert.equal(await page.locator('#content article').count(),5)
   for(const l of ['en','tr'])assert.deepEqual(await page.locator('#content article [lang='+l+'] .sentence').allTextContents(),g.items.map(v=>v[l]?.text??v[l==='en'?2:3]))
   if(g.id==='choice'){
    for(const [id,key] of [['','neither'],['show','share'],['match','both'],['show','match'],['match','neither']]){
      if(id)await page.locator('#'+id).click()
      assert.equal(await page.locator('#answer').getAttribute('data-choice'),key)
      await fit('two choices '+key+' '+width)
      if(key==='both'&&[390,1350].includes(width)){
       await page.locator('#desk').evaluate(n=>n.scrollIntoView())
       await pic('choice'+width)
      }
    }
   }
  }
  await mode('tr');await show('mic');await fit('tr mic');if(width===390)await pic('tr')
  await mode('en');await fit('en mic');await mode('both')
 }
 await page.setViewportSize({width:390,height:844})
 await page.locator('#select').selectOption('choice');await page.waitForSelector('#match')
 await page.locator('#match').press('Space')
 await mode('tr');assert.equal(await page.locator('#answer').getAttribute('data-choice'),'match')
 await show('decision');await show('choice');assert.equal(await page.locator('#answer').getAttribute('data-choice'),'neither')
 for(const [q,key] of [['ESLESTIRMEDE','choice.match'],['soru sor','hear.unclear'],['decision.closed','decision.closed'],['microphone','mic.access']]){
   await page.locator('#search').fill(q)
   assert.ok(await page.locator('#msg-'+key.replace('.','\\.')).count(),q)
 }
 await page.locator('#search').fill('zzzzzz')
 assert.equal(await page.locator('#content article').count(),0)
 await page.locator('#search').fill('');await page.goto(file+'#tr/decision.pass')
 await page.waitForSelector('#content .highlight')
 assert.ok(await page.locator('#content .highlight').innerText().then(t=>t.includes('tekrar önermem')))
 await page.reload();await page.waitForSelector('#content .highlight')
 assert.equal(await page.locator('html').getAttribute('lang'),'tr')
 await fit('tr deep link')
 await page.emulateMedia({media:'print'})
 const pages=await page.evaluate(()=>fit())
 assert.ok(pages.every(x=>x[0]<=1),JSON.stringify(pages))
 assert.deepEqual(issues,[])
 summaries.push({engine:engine.name(),widths:[320,390,768,1024,1350],sections:groups.length,states:80,permissions:'All four plus reset, keyboard and language switch',search:true,hash:true,copy:'Simulated clipboard and fallback',issues})
 console.log(engine.name(),'passed',summaries.at(-1))
 }finally{await client.close()}
}
writeFileSync(join(out,'browser-checks.json'),JSON.stringify(summaries,null,2)+'\n')
