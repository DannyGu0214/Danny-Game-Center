import json,statistics as st,sys
R={'crew':[], 'nocrew':[]}; bad=0
for l in open(sys.argv[1],encoding='utf-8'):
    t,_,j=l.partition(' ')
    try: d=json.loads(j)
    except Exception: bad+=1; continue
    R[t].append(d)
print('bad',bad)
for t,rows in R.items():
    rows.sort(key=lambda d:d['seed'])
    end=[d for d in rows if '새 대륙(엔딩)' in d]
    stuck_sea=[d for d in rows if d.get('oceanMin') is None]
    stuck_oc=[d for d in rows if d.get('oceanMin') is not None and '새 대륙(엔딩)' not in d]
    print(t,len(rows),'엔딩',len(end),'바다못나감',len(stuck_sea),'대양멈춤',len(stuck_oc),'구조합',sum(d.get('rescues',0) for d in rows))
    for d in rows: print(' ',d['seed'],d.get('새 대륙(엔딩)'),'탐사선',d.get('탐사선'),'sea',d.get('seaMin'),'ocean',d.get('oceanMin'),'구조',d.get('rescues'),'' if d.get('새 대륙(엔딩)') else (d['res']['coin'],d['state']['crew']))
    if end: print('  평균',round(st.mean(d['새 대륙(엔딩)'] for d in end),1),'대양',round(st.mean(d['oceanMin'] for d in end),1),'큰바다',round(st.mean(d['seaMin'] for d in end),1))
