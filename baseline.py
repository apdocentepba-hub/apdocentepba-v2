import os,json,urllib.request,urllib.parse,hashlib,collections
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
host=urllib.parse.urlsplit(selected[0]['text']).hostname
assert host=='apdocentepba-hub.github.io'
other=sorted([x for x in bindings if x['name']!='MERCADOPAGO_SUCCESS_URL'],key=lambda x:x['name'])
schedules=get('/schedules')
if isinstance(schedules,dict):schedules=schedules['schedules']
assert get('/deployments')==before,'Concurrent deployment'
print('ACTIVE_VERSION:',v[0]['version_id'])
print('OTHER_BINDINGS_COUNT:',len(other))
print('OTHER_BINDINGS_METADATA_SHA256:',digest(other))
print('CRON_COUNT:',len(schedules))
print('CRON_SHA256:',digest(sorted(x['cron'] for x in schedules)))
print('BASELINE_CAPTURED: read-only, no secret values printed')
