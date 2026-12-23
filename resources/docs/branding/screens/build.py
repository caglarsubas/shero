"""Make the editorial table from source alone and the optional local screen comparison."""
import csv, json, sys, base64, shutil, os
from pathlib import Path

here=Path(__file__).resolve().parent
root=here.parents[3]
out=root/'output/brand-screen-review'
out.mkdir(parents=True,exist_ok=True)
src=root/'.local/branding/screen-audit'
def records(path,sep='|'):
 with path.open(encoding='utf-8-sig',newline='') as f:
  return list(csv.DictReader(f,delimiter=sep))
review=records(here/'review.psv')
words=records(here/'strings.psv')
keys={v['key'] for v in records(here.parent/'voice/messages.csv',',')}
assert len({v['id'] for v in review})==len(review)==24
assert len({v['current'] for v in words})==len(words)
assert all(v['tr'] and not v.get(None) for v in words)
entries=[]
for row in review:
 assert row['guide'] in keys and row['group'] in {'decision','consent','recovery'} and row['priority'] in {'fix','keep','clarify'}
 assert all(row.values()) and None not in row
 match=[w for w in words if w['current'].startswith(row['focus'])]
 assert len(match)==1,row
 w=match[0]
 entries.append(dict(screen=row['id'],area=row['group'],priority=row['priority'],guide=row['guide'],title_en=row['title_en'],title_tr=row['title_tr'],current_en=w['current'],proposed_en=w['en'] or w['current'],proposed_tr=w['tr'],review_en=row['note_en'],review_tr=row['note_tr']))
def table(p,rows):
 with (out/p).open('w',encoding='utf-8-sig',newline='') as f:
  writer=csv.DictWriter(f,fieldnames=rows[0],lineterminator='\n')
  writer.writeheader()
  writer.writerows(rows)
table('Shero-screen-review-EN-TR.csv',entries)
table('Shero-wording-EN-TR.csv',[dict(current=w['current'],proposed_en=w['en'] or w['current'],proposed_tr=w['tr']) for w in words])
print(len(entries),'screen reviews,',len(words),'paired strings')
if '--table' in sys.argv:sys.exit()
load=lambda f:json.loads(f.read_text())
seen=load(src/'used.json')
info=load(src/'chromium-390/results.json')['steps']
assert set(seen)==set(info)=={r['id'] for r in review}
for row,entry in zip(review,entries):
 k=row['id']
 assert entry['current_en'] in seen[k]
 row['route']=info[k]['route']
 row['lines']=[[entry['current_en'],entry['proposed_en'],entry['proposed_tr']]]
 for w in words:
  if w['current'] not in seen[k] or w['current']==entry['current_en']:continue
  if w['en'] and w['en']!=w['current'] and w['current'] not in ['Home','Help','About me']:
   if info[k]['det'] and w['current'] not in ' '.join(info[k]['text'].split()):continue
   row['lines'].append([w['current'],w['en'],w['tr']])
 for d in ['current','en','tr','webkit']:assert (out/d/(k+'.png')).stat().st_size>1000
review.sort(key=lambda r:['consent','recovery','decision'].index(r['group']))
item=next(x for x in review if x['id']=='failure')
review.remove(item)
review.insert(7,item)
def uri(file,t):return 'data:'+t+';base64,'+base64.b64encode(file.read_bytes()).decode()
art=next((d for d in [Path(os.getenv('SHERO_BRAND_ART',here.parent/'voice/art'))] if (d/'Logos/Shero-Orbit-O-Ink.svg').exists() and (d/'Fonts/dm-sans-latin-wght-normal.woff2').exists()),None)
assert art,'Provide the approved brand kit in voice/art.'
fonts=''
(out/'Licenses').mkdir(exist_ok=True)
for name,slug in [('DM Sans','dm-sans'),('Fraunces','fraunces')]:
 shutil.copyfile(art/'Fonts'/(slug+'-LICENSE.txt'),out/'Licenses'/(slug+'-LICENSE.txt'))
 for region in ['latin','latin-ext']:
  font=uri(art/'Fonts'/f'{slug}-{region}-wght-normal.woff2','font/woff2')
  rng='unicode-range:U+0100-0130,U+0132-024F,U+1E00-1EFF;' if region=='latin-ext' else ''
  fonts+='@font-face{font-family:"'+name+'";font-weight:100 900;src:url('+font+') format("woff2");'+rng+'}\n'
html=(here/'review.html').read_text().replace('@FONTS@',fonts).replace('@MARK@',uri(art/'Logos/Shero-Orbit-O-Ink.svg','image/svg+xml')).replace('@DATA@',json.dumps(review,ensure_ascii=False).replace('<','\\u003c'))
(out/'index.html').write_text(html)
print('Verified screen references and both languages.')
