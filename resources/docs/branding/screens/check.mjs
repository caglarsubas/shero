import {chromium,webkit} from '@playwright/test'
import {readFileSync as read,mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const out=resolve(process.argv[2]||'output/brand-screen-review')
const qa=resolve('.local/branding/screen-audit')
mkdirSync(qa,{recursive:true})
const steps=JSON.parse(read(out+'/verification.json')).browsers[0].steps
const records=[]
for(const engine of [chromium,webkit]){
 const browser=await engine.launch()
 try{
 let page=await browser.newPage({offline:true,viewport:{width:1370,height:1020}})
 const issues=[]
 page.on('request',r=>{if(/^https?:/i.test(r.url()))issues.push(r.url())})
 page.on('pageerror',error=>issues.push(error.message))
 await page.goto(pathToFileURL(out+'/index.html').href)
 await page.evaluate(()=>document.fonts.ready)
 await page.screenshot({path:qa+'/'+engine.name()+'-home.png'})
 const check=async (id,width,stage)=>{
  const errors=await page.evaluate(async()=>{
    await Promise.all([...document.images].map(i=>i.decode()))
    const errors=[]
    if(document.documentElement.scrollWidth>innerWidth+1)errors.push('overflow')
    for(const node of document.querySelectorAll('button,select,a,h1,h3,figure,footer,p')){
      const b=node.getBoundingClientRect()
      if(b.width&&(b.right>innerWidth+1||b.left< -1))errors.push([node.tagName,node.innerText.slice(0,16)])
    }
    if(!document.querySelector('h1').textContent||document.querySelectorAll('#steps a').length!==24)errors.push('missing')
    return errors
  })
  if(errors.length)issues.push({id,width,stage,errors})
 }
 for(const width of [320,390,768,1120,1370]){
  // Separate sessions keep browser history throttling independent across sizes.
  await page.close()
  page=await browser.newPage({offline:true,viewport:{width,height:900}})
  page.on('request',r=>{if(/^https?:/i.test(r.url()))issues.push(r.url())})
  page.on('pageerror',error=>issues.push(error.message))
  await page.goto(pathToFileURL(out+'/index.html').href)
  for(const lang of ['en','tr']){
   await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
   console.log(engine.name(),width,lang)
   await page.evaluate(()=>window.scrollTo(0,0))
   await page.waitForTimeout(240)
   const languageButton=page.locator('[data-lang='+lang+']')
   await languageButton.click({trial:true})
   await languageButton.click()
   await page.waitForTimeout(120)
   if(await page.locator('html').getAttribute('lang')!==lang)throw Error(JSON.stringify({url:page.url(),issues,lang,width}))
   await page.waitForFunction(lang=>document.documentElement.lang===lang,lang)
   for(const id of steps){
    await page.evaluate(({lang,id})=>{location.hash=lang+'/'+id+'/view'}, {lang,id})
    await page.waitForFunction(id=>document.getElementById('select').value===id,id)
    await check(id,width,lang)
   }
  }
 }
 await page.setViewportSize({width:390,height:844})
 await page.locator('select').selectOption('failure')
 await page.locator('[data-tab=test]').click()
 await page.waitForSelector('img[src="current/reload.png"]')
 await check('failure',390,'proof')
 await page.locator('[data-tab=copy]').click()
 await page.waitForSelector('.sentences')
 await check('failure',390,'copy')
 await page.screenshot({path:qa+'/'+engine.name()+'-tr.png'})
 for(const id of steps){
  for(const mode of ['test','copy']){
   await page.evaluate(({id,mode})=>location.hash='tr/'+id+'/'+mode,{id,mode})
   await page.waitForFunction(({id,mode})=>document.getElementById('select').value===id&&document.querySelector('[data-tab='+mode+']').getAttribute('aria-pressed')==='true',{id,mode})
   await check(id,390,mode)
  }
 }
 await page.reload()
 assert.equal(await page.locator('html').getAttribute('lang'),'tr')
 assert.equal(await page.locator('#select').inputValue(),steps.at(-1))
 await page.locator('.paging a').last().click()
 await page.waitForFunction(id=>document.getElementById('select').value!==id,steps.at(-1))
 console.log(engine.name(),issues.length,JSON.stringify(issues.slice(0,3)))
 assert.equal(issues.length,0)
 records.push({browser:engine.name(),widths:[320,390,768,1120,1370],locales:['en','tr'],screens:24,checks:['images','overflow','navigation','language','evidence','copy','reload'],issues})
 }finally{await browser.close()}
}
writeFileSync(out+'/viewer-checks.json',JSON.stringify(records,null,2)+'\n')
