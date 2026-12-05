import os,json,urllib.request,urllib.error,urllib.parse,hashlib,re,sys
token=os.environ['CF_TOKEN'].strip();account=os.environ['CF_ACCOUNT'].strip()
assert token and re.fullmatch(r'[0-9a-fA-F]{32}',account)
base='https://api.cloudflare.com/client/v4/'
def call(route,method='GET',body=None):
    req=urllib.request.Request(base+route,headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'},method=method,data=json.dumps(body).encode() if body else None)
    try:
        with urllib.request.urlopen(req,timeout=20) as res:return res.status,json.load(res)
    except urllib.error.HTTPError as e:return e.code,{}
code,p=call('zones?name=alertasapd.com.ar&per_page=10')
assert code==200 and p['success']
zones=[z for z in p['result'] if z['name']=='alertasapd.com.ar' and z['account']['id']==account];assert len(zones)==1
rows=[]
for name in ['alertasapd.com.ar','www.alertasapd.com.ar']:
    code,p=call('zones/'+zones[0]['id']+'/dns_records?'+urllib.parse.urlencode({'name':name,'per_page':100}))
    assert code==200 and p['success'] and p.get('result_info',{}).get('total_pages',1)<=1
    rows.extend({k:x.get(k) for k in ('name','type','content','proxied','ttl')} for x in p['result'] if x['name']==name and x['type'] in ('A','AAAA','CNAME'))
fingerprint=hashlib.sha256(json.dumps(sorted(rows,key=lambda x:(x['name'],x['type'],x['content'])),sort_keys=True,separators=(',',':')).encode()).hexdigest()
assert len(rows)==5 and fingerprint=='6d2f3259787a47d9a9afb2cb3930afcc49ac8a11c9abd0478389493b3a60f8dc', 'DNS changed since backup; stop'
print('Current DNS vs saved rollback: PASS (5 records)')
project='alertasapd-web-candidate'
path='accounts/'+account+'/pages/projects'
code,p=call(path+'/'+project)
if code!=404:sys.exit('Safety stop: candidate project exists or lookup failed HTTP '+str(code))
code,p=call(path,'POST',{'name':project,'production_branch':'release'})
assert code in (200,201) and p.get('success')
d=p['result'];assert d['name']==project and d['production_branch']=='release' and not d.get('source')
assert all(x==project+'.pages.dev' for x in d.get('domains',[]))
print('New isolated candidate project: PASS; no custom domains')
