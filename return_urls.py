import os,json,urllib.request,urllib.error,urllib.parse
account=os.environ['CLOUDFLARE_ACCOUNT_ID']; token=os.environ['CLOUDFLARE_API_TOKEN']
base='https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/scripts/ancient-wildflower-cd37'
def get(path):
    req=urllib.request.Request(base+path,headers={'Authorization':'Bearer '+token})
    try:
        with urllib.request.urlopen(req,timeout=15) as r:d=json.load(r)
    except urllib.error.HTTPError as e:raise SystemExit('Read-only API request rejected: '+str(e.code))
    assert d['success'];return d['result']
dep=get('/deployments')
settings=get('/settings')
bindings=settings.get('bindings')
assert isinstance(bindings,list)
def category(name):
    rows=[b for b in bindings if b.get('name')==name]
    if not rows:return 'ABSENT'
    if len(rows)!=1:return 'AMBIGUOUS'
    b=rows[0]
    if b.get('type')!='plain_text':return 'OPAQUE_'+str(b.get('type'))
    val=(b.get('text') or '').strip()
    if not val:return 'EMPTY'
    u=urllib.parse.urlsplit(val)
    if u.scheme=='https' and u.hostname in ('alertasapd.com.ar','www.alertasapd.com.ar') and not u.username and not u.password:return 'CANONICAL_HTTPS'
    if u.hostname=='apdocentepba-hub.github.io':return 'LEGACY_GITHUB_PAGES'
    return 'OTHER_VALUE_NOT_PRINTED'
for name in ('MERCADOPAGO_SUCCESS_URL','APP_PUBLIC_URL'):
    print('URL_BINDING',name,category(name))
assert get('/deployments')==dep,'Concurrent Worker deployment detected'
print('READ_ONLY_CHECK_COMPLETE; no Worker writes; no secret values logged')
