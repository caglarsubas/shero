import sys,subprocess
from pathlib import Path
from PIL import Image
from pypdf import PdfReader
import re,json,unicodedata
pdf=Path(sys.argv[1]); out=Path(sys.argv[2]); temp=Path(sys.argv[3]);temp.mkdir(parents=True,exist_ok=True)
doc=PdfReader(str(pdf))
assert len(doc.pages)==20,len(doc.pages)
subprocess.run(['pdftoppm','-scale-to','1060','-png',str(pdf),str(temp/'pg')],check=True)
for i in range(5):
 pages=Image.new('RGB',(2*466,2*657),'#baa994')
 for j in range(4):
  n=i*4+j+1
  if n>20:break
  im=Image.open(temp/f'pg-{n:02d}.png');im.thumbnail((461,652))
  pages.paste(im,(j%2*466,j//2*657))
 pages.save(temp/f'pages{i}.png')
def safe(s):
 return re.sub(r'\s+','',unicodedata.normalize('NFKC',s)).replace('’',"'")
text=subprocess.check_output(['pdftotext','-raw',str(pdf),'-'],text=True).split('\f')
catalog=json.loads((out/'catalog.json').read_text())
missing=[]
for n,group in enumerate(catalog['writing'],1):
 for line in [*group['title'],*group['deck'],*(x for row in group['items'] for x in row)]:
  if safe(line) not in safe(text[n]): missing.append((group['id'],line))
for n,group in enumerate(catalog['groups'],1+len(catalog['writing'])):
 page=safe(text[n])
 for row in group['items']:
  for lang in ['en','tr']:
   for string in [row['key'],row[lang]['state'],row[lang]['text'],*row[lang]['actions']]:
    if safe(string) not in page:missing.append((row['key'],string))
print('Unmatched text',len(missing),missing[:3])
assert not missing
for j in (0,2,3,5,10,18):
 assert '�' not in doc.pages[j].extract_text()
print('20 pages, all keys, labels and sentences found on the expected page.')
