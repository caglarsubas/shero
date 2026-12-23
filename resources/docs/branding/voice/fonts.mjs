import {readFileSync} from 'node:fs';
export const art=process.env.SHERO_BRAND_ART||'art';
export const fonts=[['Fraunces','fraunces','normal'],['Fraunces','fraunces','italic'],['DM Sans','dm-sans','normal']].flatMap(([family,name,style])=>['latin','latin-ext'].map(sub=>{
 const src=readFileSync(art+'/Fonts/'+name+'-'+sub+'-wght-'+style+'.woff2').toString('base64');
 const range=sub==='latin-ext'?'unicode-range:U+0100-0130,U+0132-024F,U+1E00-1EFF;':'';
 return '@font-face{font-family:"'+family+'";font-weight:100 900;font-style:'+style+';src:url(data:font/woff2;base64,'+src+') format("woff2");'+range+'}';
})).join('\n');
