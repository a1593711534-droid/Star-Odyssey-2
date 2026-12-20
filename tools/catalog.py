"""Convert JPL mean satellite tables and full-precision SBDB rows to browser catalogs. Run within the directory containing data/."""
import json,gzip,re,math
from datetime import datetime
from pathlib import Path
from lxml import html
dest=Path(__file__).resolve().parents[1]/'site'/'assets'
def write(n,o):
 j=json.dumps(o,ensure_ascii=False,separators=(',',':')).encode()
 if n.endswith('.gz'):j=gzip.compress(j,compresslevel=6,mtime=0)
 (dest/n).write_bytes(j)
def rows(n):
 t=html.parse('data/'+n+'.html')
 return [[s.text_content().strip() for s in r.xpath('td')] for r in t.xpath('(//table)[1]//tr[td]')]
radii={t[2]:float(t[6]) for t in rows('phys')}
moons={}
for _,planet,name,key,_,frame,epoch,a,e,w,m,i,om,per,pa,pn,ra,dec,_,_ in rows('sat'):
 def number(n):
  return float(n) if n and n!='-' else 0
 day=(datetime.fromisoformat(epoch[:10])-datetime(2000,1,1,12)).days+.5+float(epoch[10:])
 moons[key]=[name,planet,radii.get(key,0),frame,day,*map(number,[a,e,w,m,i,om,per,pa,pn,ra,dec])]
featured="1 136199 136108 136472 4 2 3 10 16 433 101955 162173 99942 25143 3200 624 617 10199 2060 90377 50000 90482 225088 486958 1P 67P 109P 55P 9P 81P".split()
major={}
groups={'main':['MBA','IMB','OMB'],'near':['APO','AMO','ATE','IEO','MCA'],'trojan':['TJN'],'outer':['TNO','CEN'],'comet':['HTC','JFc']}
counts={}
sample=[]
for group,l in groups.items():
 result=[]
 for g in l:
  d=json.loads(Path('data/'+g+'.prec').read_bytes())
  for index,(name,des,epoch,a,e,i,om,w,ma,n,diam,H,period) in enumerate(d['data']):
   if not all([epoch,a,e,i,om,w,ma,n]) or float(e)>=1 or des=='134340':continue
   if diam:r=float(diam)/2
   elif H:r=-round(664.5*10**(-float(H)/5)/math.sqrt(.07 if g=='TNO' else .14),5)
   else:r=0
   item=[des,' '.join(name.split()),g,r,*map(float,[epoch,a,e,i,om,w,ma,n,period or 0])]
   if des in featured:major[des]=item
   else:result.append(item)
   if index%max(1,len(d['data'])//(1500 if g in ['TJN','TNO','MBA'] else 240))==0:sample.append([g,*[round(x,8) for x in item[4:12]]])
 counts[group]=len(result)
 for idx in range(0,len(result),10000):write(f'{group}{idx//10000}.json.gz',result[idx:idx+10000])
print(counts,sum(counts.values()),len(major),len(moons),len(sample))
write('catalog.json',dict(moons=list(moons.values()),major=[major[f] for f in featured if f in major],counts=counts))
write('sample.json',sample)
