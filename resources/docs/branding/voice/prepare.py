import csv,json,sys,re,shutil
from pathlib import Path
base=Path(__file__).resolve().parent
dest=Path(sys.argv[1] if len(sys.argv)>1 else base/'dist')
dest.mkdir(parents=True,exist_ok=True)
def load(n):return json.loads((base/(n+'.json')).read_text())
def write(n,v):(dest/n).write_text(json.dumps(v,indent=2,ensure_ascii=False)+'\n')
groups=load('sections')
voice=load('writing')
guards=load('guards')
# A local audit can supply precise file positions. Editorial builds need only the source cues.
if (base/'evidence.json').is_file():
 refs={k:dict(path=v['path'],line=v['line']) for k,v in load('evidence')['references'].items()}
else:
 refs={}
 for line in (base/'references.txt').read_text().splitlines():
  k,area,anchor=line.split('|')
  assert k not in refs
  refs[k]=dict(area=area,anchor=anchor)
bykey={}; locales={'en':{},'tr':{}}
for row in csv.DictReader((base/'messages.csv').open(encoding='utf-8-sig')):
 k=row['key']; group=k.split('.')[0]
 assert k not in bykey and group in guards and row['reference'] in refs
 if k=='brand.closed':scope='status'
 elif group in ('brand',):scope='proposal'
 elif k in ('choice.neither','choice.match','choice.share','choice.both','choice.preview','review.moved','intro.why','ask.example','talk.week','report.observation','plan.opener'):scope='example'
 elif group in ('mic','hear','safety','join') or k in ('account.delete','talk.start','talk.unknown','ask.outside','after.impression'):scope='rehearsal'
 else:scope='draft'
 bykey[k]=dict(key=k,scope=scope,source=row['reference'])
 for language in ['en','tr']:
  message={f:row[f+'_'+language].strip() for f in ['state','text','actions']}
  message['actions']=message['actions'].split('~') if message['actions'] else []
  assert message['state'] and message['text'] and not re.search(r'[�\t\r\n;]',str(message['text']))
  assert all(t and len(t)<43 for t in message['actions'])
  locales[language][k]=message
  bykey[k][language]=message
 a,b=locales['en'][k],locales['tr'][k]
 assert len(a['actions'])==len(b['actions']) and re.findall(r'{.+?}',a['text'])==re.findall(r'{.+?}',b['text'])
 assert sum(len(x['text']) for x in [a,b])<550
assert len(bykey)==80 and len(groups)==16
for g in groups:
 g['items']=[v for k,v in bykey.items() if k.startswith(g['id']+'.')]
 g['note']=guards[g['id']]
 assert len(g['items'])==5
for lang,items in locales.items():write('Shero-'+lang+'.json',items)
write('catalog.json',dict(version=1,status="Editorial draft for internal review",writing=voice,groups=groups,references=refs))
shutil.copyfile(base/'messages.csv',dest/'Shero-EN-TR.csv')
print('Two aligned dictionaries with',len(bykey),'keys and',sum(len(i['actions']) for i in locales['tr'].values()),'action labels per language.')
