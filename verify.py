import os,json,urllib.request,urllib.error,urllib.parse,hashlib
base='https://api.cloudflare.com/client/v4/accounts/'+os.environ['CLOUDFLARE_ACCOUNT_ID']+'/workers/scripts/ancient-wildflower-cd37'
def get(path):
    req=urllib.request.Request(base+path,headers={'Authorization':'Bearer '+os.environ['CLOUDFLARE_API_TOKEN']})
    with urllib.request.urlopen(req,timeout=15) as r:d=json.load(r)
    assert d['success'];return d['result']
def digest(x):
    return hashlib.sha256(json.dumps(x,sort_keys=True,separators=(',',':')).encode()).hexdigest()
before=get('/deployments')
rows=before['deployments'] if isinstance(before,dict) else before
assert rows
v=rows[0]['versions']
assert len(v)==1 and v[0]['percentage']==100
settings=get('/settings')
bindings=settings['bindings']
selected=[x for x in bindings if x['name']=='MERCADOPAGO_SUCCESS_URL']
assert len(selected)==1 and selected[0]['type']=='plain_text'
assert selected[0]['text'].strip()=='https://alertasapd.com.ar/','Return URL not yet canonical'
print('PAYMENT_RETURN_URL: PASS',flush=True)
other=sorted([x for x in bindings if x['name']!='MERCADOPAGO_SUCCESS_URL'],key=lambda x:x['name'])
assert len(other)==29
assert digest(other)=='09d33bb407a817b1d265ba742583de38d1fe77432d14b70721dd7fb849f948f5','Other binding metadata differs'
print('OTHER_BINDINGS_METADATA: 29/29 PASS',flush=True)
schedules=get('/schedules')
if isinstance(schedules,dict):schedules=schedules['schedules']
assert len(schedules)==4
assert digest(sorted(x['cron'] for x in schedules))=='62ae388baa958b64ad1e41d068a5f108b6bb3908fb0ff528c2ff7c8dfaf45161'
print('CRON: 4/4 PASS',flush=True)
for route,wanted in [('/api/version',200),('/api/planes',200),('/api/mis-alertas',401)]:
    req=urllib.request.Request('https://ancient-wildflower-cd37.apdocentepba.workers.dev'+route,headers={'Origin':'https://alertasapd.com.ar','User-Agent':'APD-release-smoke'})
    try:
        with urllib.request.urlopen(req,timeout=15) as res:status=res.status
    except urllib.error.HTTPError as e:status=e.code
    assert status==wanted,route+' unexpected status '+str(status)
    print('BACKEND_SMOKE:',route,status,flush=True)
assert get('/deployments')==before,'Concurrent Worker deployment detected'
print('ACTIVE_VERSION:',v[0]['version_id'])
print('POST_CHANGE_METADATA_AND_SMOKE_PASS (no real payment; opaque secrets not compared)')
