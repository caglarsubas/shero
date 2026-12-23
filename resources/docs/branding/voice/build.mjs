import {readFileSync as read,writeFileSync as write,mkdirSync,copyFileSync,existsSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from '@playwright/test'
import {fonts,art} from './fonts.mjs'
const out=process.argv[2]||'dist',pdf=process.argv[3]||join(out,'Shero-Product-Voice-EN-TR.pdf')
mkdirSync(join(out,'Licenses'),{recursive:true})
for(const f of ['dm-sans','fraunces'])copyFileSync(join(art,'Fonts',f+'-LICENSE.txt'),join(out,'Licenses',f+'-LICENSE.txt'))
const svg=p=>'data:image/svg+xml;base64,'+read(join(art,p)).toString('base64')
const vals={FONTS:fonts,CATALOG:read(join(out,'catalog.json'),'utf8').replaceAll('<','\\u003c'),LOGO:svg('Logos/Shero-Orbit-O-Ink.svg'),ART:svg('Artwork/Shero-Encounter.svg')}
const url=join(out,'index.html')
write(url,read('guide.html','utf8').replace(/@([A-Z]+)@/g,(_,name)=>vals[name]))
const browser=await chromium.launch()
try{
 const p=await browser.newPage({offline:true,viewport:{width:1280,height:900}})
 p.on('pageerror',e=>{console.error(e);process.exitCode=1})
 await p.emulateMedia({media:'print'})
 await p.goto(pathToFileURL(resolve(url)).href)
 await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()))})
 const data=await p.evaluate(()=>fit())
 console.log('Print fit',JSON.stringify(data))
 if(data.some(arr=>arr[0]>1))throw Error("Text overflows")
 await p.pdf({path:pdf,preferCSSPageSize:true,printBackground:true,tagged:true,outline:true})
}finally{await browser.close()}
