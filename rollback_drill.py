import os,sys,subprocess,json,urllib.request,urllib.error,urllib.parse,time,pathlib,hashlib
LAB='apd-static-lab-20261205'; PROD='alertasapd-web-candidate'
MARKER='/apd-rollback-test-20261205.txt'
def api(path,method='GET'):
    req=urllib.request.Request('https://api.cloudflare.com/client/v4/accounts/'+os.environ['CLOUDFLARE_ACCOUNT_ID']+'/pages/projects/'+path,headers={'Authorization':'Bearer '+os.environ['CLOUDFLARE_API_TOKEN'],'Content-Type':'application/json'},method=method)
    with urllib.request.urlopen(req,timeout=15) as r:d=json.load(r)
    assert d.get('success');return d['result']
def fetch(host,path):
    req=urllib.request.Request('https://'+host+path+'?rollbackcheck='+str(time.time_ns()),headers={'User-Agent':'APD-static-delivery-audit','Accept-Encoding':'identity','Cache-Control':'no-cache'})
    try:
        with urllib.request.urlopen(req,timeout=10) as r:
            assert urllib.parse.urlsplit(r.geturl()).hostname==host
            return r.status,r.read(),dict((k.lower(),v) for k,v in r.headers.items())
    except urllib.error.HTTPError as e:return e.code,b'',{}
def wait(fn,seconds=90):
    deadline=time.monotonic()+seconds
    while True:
        try:return fn()
        except Exception:
            if time.monotonic()>=deadline:raise
            time.sleep(5)
def lab():
    p=api(LAB);assert p['production_branch']=='lab' and set(p['domains'])=={LAB+'.pages.dev'} and not p.get('source');return p['canonical_deployment']
def prod():
    p=api(PROD);assert set(p['domains'])=={PROD+'.pages.dev','alertasapd.com.ar','www.alertasapd.com.ar'};return p['canonical_deployment']['id']
baseline=lab();prod_id=prod()
assert baseline['id'] and baseline['environment']=='production'
host=LAB+'.pages.dev'
previous={}
for route in ['/','/app_v2.js','/styles.css','/auth_session_patch.js']:
    status,b,h=fetch(host,route);assert status==200;previous[route]=hashlib.sha256(b).hexdigest()
assert fetch(host,MARKER)[0]==404
assert 'noindex' in fetch(host,'/')[2].get('x-robots-tag','')
assert "form-action 'none'" in fetch(host,'/')[2].get('content-security-policy','')
root=pathlib.Path(sys.argv[1]);root.mkdir()
(root/'index.html').write_text('<!doctype html><title>Isolated rollback check</title><p>APD rollback laboratory</p>')
(root/'404.html').write_text('<!doctype html><title>Not found</title>')
(root/MARKER.lstrip('/')).write_text('isolated-rollback-fixture-20261205\n')
(root/'_headers').write_text("/*\n  X-Robots-Tag: noindex, nofollow, noarchive\n  Content-Security-Policy: connect-src 'none'; form-action 'none'; frame-ancestors 'none'\n  X-Content-Type-Options: nosniff\n")
print('Lab baseline captured; production identity recorded: PASS',flush=True)
try:
    subprocess.run([sys.argv[2],'pages','deploy',str(root),'--project-name='+LAB,'--branch=lab','--commit-hash='+os.environ['GITHUB_SHA']],cwd=os.environ['RUNNER_TEMP'],check=True,timeout=180)
    def changed():
        d=lab();assert d['id']!=baseline['id'] and d['environment']=='production'
        status,b,h=fetch(host,MARKER)
        assert status==200 and b==b'isolated-rollback-fixture-20261205\n'
        assert 'noindex' in h.get('x-robots-tag','') and "form-action 'none'" in h.get('content-security-policy','')
        assert prod()==prod_id
        return d
    wait(changed)
    print('Real lab replacement and marker: PASS',flush=True)
finally:
    current=lab()
    if current['id']!=baseline['id']:
        assert (current.get('deployment_trigger') or {}).get('metadata',{}).get('commit_hash')==os.environ['GITHUB_SHA'],'Concurrent deployment; manual rollback needed'
        api(LAB+'/deployments/'+baseline['id']+'/rollback','POST')
    def restored():
        assert lab()['id']==baseline['id']
        for route,sha in previous.items():
            status,b,h=fetch(host,route);assert status==200 and hashlib.sha256(b).hexdigest()==sha
        assert fetch(host,MARKER)[0]==404
        assert prod()==prod_id
    wait(restored)
    print('REAL_LAB_ROLLBACK_PASS: original deployment and 4 asset hashes restored; production unchanged',flush=True)
