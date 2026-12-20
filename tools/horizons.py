"""Bake geometric ICRF state vectors into compact cubic Hermite tracks, one Horizons request at a time."""
import time, urllib.request,urllib.parse,struct,pathlib,json
dest=pathlib.Path(__file__).resolve().parents[1]/'site'/'assets'
tracks={}
b=bytearray()
items=[(p,str(i)+'99',10,24*60) for i,p in enumerate('Mercury Venus Earth Mars Jupiter Saturn Uranus Neptune Pluto'.split(),1)]
items+=[(m,c,c//100*100+99,step) for m,c,step in [
 ('Moon',301,720),('Phobos',401,30),('Deimos',402,90),('Io',501,120),('Europa',502,240),('Ganymede',503,480),('Callisto',504,720),
 ('Mimas',601,60),('Enceladus',602,90),('Tethys',603,120),('Dione',604,180),('Rhea',605,240),('Titan',606,720),('Hyperion',607,720),('Iapetus',608,1440),
 ('Ariel',701,120),('Umbriel',702,240),('Titania',703,480),('Oberon',704,720),('Miranda',705,90),('Triton',801,360),('Charon',901,360)]]
items += [('s'+code,code+';',10,1440) for code in '1 4 136108 136199 136472 90377 10199 433 101955 486958 99942 162173'.split()]
items += [('s1P','90000030',10,1440),('s67P','90000725',10,1440)]
for name,code,center,step in items:
 params=dict(COMMAND=code,OBJ_DATA='NO',MAKE_EPHEM='YES',EPHEM_TYPE='VECTORS',CENTER='500@'+str(center),START_TIME='2026-11-01',STOP_TIME='2028-01-01',STEP_SIZE=f'{step} m',REF_PLANE='FRAME',OUT_UNITS='KM-S',VEC_TABLE='2',CSV_FORMAT='YES',VEC_CORR='NONE')
 url='https://ssd.jpl.nasa.gov/api/horizons.api?format=text&'+urllib.parse.urlencode({k:"'"+str(v)+"'" for k,v in params.items()})
 try:
  txt=urllib.request.urlopen(url,timeout=80).read().decode()
  if '$$SOE' not in txt: print(name,txt[:255]);continue
  tag=next(x for x in txt.splitlines() if 'Target body name' in x)
  if name=='s1P' and 'Halley' not in tag or name=='s67P' and 'Churyumov' not in tag:print('Skipping',tag);continue
  rows=txt.split('$$SOE')[1].split('$$EOE')[0].strip().splitlines()
  offset=len(b)
  for r in rows:
   v=list(map(float,r.split(',')[2:8]))
   b.extend(struct.pack('<6d' if center==10 else '<6f',*v))
  tracks[name]=[offset,len(rows),step*60,8 if center==10 else 4]
  print(name,len(rows),tag)
 except Exception as e:print(name,e)
 time.sleep(.55)
(dest/'orbits.bin').write_bytes(b)
(dest/'orbits.json').write_text(json.dumps(tracks))
