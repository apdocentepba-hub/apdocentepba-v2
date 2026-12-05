"""Publish only reviewed static assets. No DNS, Worker or database API writes."""
import os,sys,pathlib,json,urllib.request,urllib.error,urllib.parse,hashlib,concurrent.futures,re,time,subprocess,unittest
PROJECT='alertasapd-web-candidate'
TARGET=PROJECT+'.pages.dev'
HOSTS=('alertasapd.com.ar','www.alertasapd.com.ar')
LAB='apd-static-lab-20261205'
# Permit only Cloudflare's injected analytics tag in HTML; never normalize executable application files.
beacon=re.compile(rb'<script\b(?=[^>]*\bsrc=["\x27]https://static\.cloudflareinsights\.com/beacon\.min\.js(?:/[a-zA-Z0-9]+)?["\x27])(?=[^>]*\bdata-cf-beacon=)[^>]*></script>\r?\n(?=</body>)',re.I)
# Reverse only the exact documented edge transformations, then require full source equality.
email_anchor=re.compile(rb'<a href="/cdn-cgi/l/email-protection" class="__cf_email__" data-cfemail="([0-9a-fA-F]+)">\[email&#160;protected\]</a>')
email_href=re.compile(rb'(?<=href=")/cdn-cgi/l/email-protection#([0-9a-fA-F]+)(?=")')
email_script=re.compile(rb'<script data-cfasync="false" src="/cdn-cgi/scripts/[0-9a-fA-F]+/cloudflare-static/email-decode\.min\.js"></script>')
def decode_email(m):
    data=bytes.fromhex(m.group(1).decode('ascii'))
    if len(data)<2:raise ValueError('Invalid email encoding')
    decoded=bytes(b^data[0] for b in data[1:])
    if not re.fullmatch(rb'[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}(?:\?subject=[a-zA-Z0-9%._+\-]+)?',decoded):
        raise ValueError('Unexpected decoded email')
    return decoded
def reverse_edge(actual):
    actual=beacon.sub(b'',actual)
    actual=email_anchor.sub(decode_email,actual)
    actual=email_href.sub(lambda m:b'mailto:'+decode_email(m),actual)
    return email_script.sub(b'',actual)

def matches(expected,actual,rel):
    if expected==actual:return True
    if rel.endswith('.html'):return reverse_edge(actual)==expected
    if rel=='robots.txt':return expected in actual
    return False

def fetch(host,path='/'):
    req=urllib.request.Request('https://'+host+path,headers={'User-Agent':'APD-static-delivery-audit','Accept-Encoding':'identity','Cache-Control':'no-cache'})
    try:
        with urllib.request.urlopen(req,timeout=15) as res:return res.status,urllib.parse.urlsplit(res.geturl()).hostname,{k.lower():v for k,v in res.headers.items()},res.read()
    except urllib.error.HTTPError as e:return e.code,None,{},b''
def verify(root,hosts,temporary):
    paths=[p for p in root.rglob('*') if p.is_file() and p.name!='_headers']
    assert len(paths)==150
    def check(item):
        host,p=item;rel=p.relative_to(root).as_posix();url='/' if rel=='index.html' else '/'+urllib.parse.quote(rel)
        try:
            status,final,h,b=fetch(host,url)
            return status==200 and final==host and (b==p.read_bytes() if temporary else matches(p.read_bytes(),b,rel))
        except Exception:return False
    for host in hosts:
        status,final,h,b=fetch(host)
        assert status==200 and final==host
        csp=h.get('content-security-policy','')
        assert ("form-action 'none'" in csp)==temporary
        assert ("connect-src 'self'" in csp)==temporary
        assert ('noindex' in h.get('x-robots-tag','').lower())==temporary
        for path in ('/worker_cloudflare.js','/.git/config','/.env','/package.json'):
            assert fetch(host,path)[0] in (403,404,410)
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
        results=list(pool.map(check,[(h,p) for h in hosts for p in paths]))
    print('Delivery checks:',sum(results),'/',len(results),flush=True)
    assert all(results)
def api(path,method='GET'):
    account=os.environ['CLOUDFLARE_ACCOUNT_ID'];token=os.environ['CLOUDFLARE_API_TOKEN']
    req=urllib.request.Request('https://api.cloudflare.com/client/v4/accounts/'+account+'/pages/projects/'+path,method=method,headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'})
    with urllib.request.urlopen(req,timeout=20) as res:d=json.load(res)
    assert d.get('success')
    return d['result']
def project_guard():
    p=api(PROJECT)
    assert p['production_branch']=='release' and set(p['domains'])==set(HOSTS+(TARGET,)) and not p.get('source')
    for host in HOSTS:
        d=api(PROJECT+'/domains/'+host);assert d['status']=='active' and d['validation_data']['status']=='active'
    old=p['canonical_deployment'];assert old['id'] and old['url'].endswith('.'+TARGET)
    return old
def backend():
    worker='ancient-wildflower-cd37.apdocentepba.workers.dev'
    for route,wanted in [('/api/version',200),('/api/planes',200),('/api/mis-alertas',401)]:
        req=urllib.request.Request('https://'+worker+route,headers={'Origin':'https://alertasapd.com.ar','User-Agent':'APD-release-smoke'})
        try:
            with urllib.request.urlopen(req,timeout=15) as res:status=res.status
        except urllib.error.HTTPError as e:status=e.code
        assert status==wanted,'Backend smoke status changed'
def newest_main():
    return subprocess.check_output(['gh','api','repos/'+os.environ['GITHUB_REPOSITORY']+'/git/ref/heads/main','--jq','.object.sha'],text=True).strip()
def deploy(root,cli,project,branch):
    subprocess.run([cli,'pages','deploy',str(root),'--project-name='+project,'--branch='+branch,'--commit-hash='+os.environ['GITHUB_SHA']],cwd=os.environ['RUNNER_TEMP'],check=True,timeout=180)
def waitcheck(check,seconds=90):
    deadline=time.monotonic()+seconds
    while True:
        try:return check()
        except Exception:
            if time.monotonic()>=deadline:raise
            time.sleep(5)
def rollback(old):
    current=project_guard()
    if current['id']!=old['id']:
        api(PROJECT+'/deployments/'+old['id']+'/rollback','POST')
    def confirm():
        p=project_guard();assert p['id']==old['id']
        # Validate that the restored public pages serve the prior deployment's content.
        prev=urllib.parse.urlsplit(old['url']).hostname
        for path in ('/','/app_v2.js','/auth_session_patch.js','/styles.css'):
            status,final,h,wanted=fetch(prev,path);assert status==200 and final==prev
            for host in HOSTS:
                s,f,_,actual=fetch(host,path)
                assert s==200 and f==host and matches(wanted,actual,'index.html' if path=='/' else path)
        backend()
    waitcheck(confirm)
    print('ROLLBACK_VERIFIED: prior Pages deployment restored',flush=True)
def publish(root,cli):
    old=project_guard();backend()
    lab=api(LAB);assert lab['production_branch']=='lab' and set(lab['domains'])=={LAB+'.pages.dev'} and not lab.get('source')
    lab_id=lab['canonical_deployment']['id']
    assert newest_main()==os.environ['GITHUB_SHA'],'Stale main snapshot; no deploy'
    deploy(root,cli,LAB,'ci-smoke')
    waitcheck(lambda:verify(root,('ci-smoke.'+LAB+'.pages.dev',),True))
    assert api(LAB)['canonical_deployment']['id']==lab_id
    assert project_guard()['id']==old['id'],'Concurrent Pages deployment; stop'
    assert newest_main()==os.environ['GITHUB_SHA'],'Main advanced during preview; stop'
    try:
        deploy(root,cli,PROJECT,'release')
        def confirm():
            p=project_guard();assert p['id']!=old['id']
            assert (p.get('deployment_trigger') or {}).get('metadata',{}).get('commit_hash')==os.environ['GITHUB_SHA']
            verify(root,HOSTS,False)
            verify(root,(urllib.parse.urlsplit(p['url']).hostname,TARGET),True)
            backend()
            assert project_guard()['id']==p['id']
        waitcheck(confirm,120)
    except BaseException:
        current=project_guard()
        if current['id']!=old['id']:
            assert (current.get('deployment_trigger') or {}).get('metadata',{}).get('commit_hash')==os.environ['GITHUB_SHA'],'Unexpected deployment owner; manual recovery required'
        rollback(old)
        raise
    print('PRODUCTION_RELEASE_VERIFIED',flush=True)
class Unit(unittest.TestCase):
    def test_matching(self):
        self.assertTrue(matches(b'a',b'a','a.js'))
        self.assertFalse(matches(b'a',b'b','a.js'))
        tag=b'<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js/abc123" data-cf-beacon="x"></script>\n'
        self.assertTrue(matches(b'<body>x</body>',b'<body>x'+tag+b'</body>','index.html'))
        self.assertFalse(matches(b'<body>x</body>',b'<body>y'+tag+b'</body>','index.html'))
    def test_email(self):
        mail=b'test@example.invalid'
        enc=(bytes([29])+bytes(x^29 for x in mail)).hex().encode()
        ob=b'<a href="/cdn-cgi/l/email-protection" class="__cf_email__" data-cfemail="'+enc+b'">[email&#160;protected]</a>'
        self.assertTrue(matches(mail,ob,'x.html'))
        self.assertFalse(matches(b'other@example.invalid',ob,'x.html'))
if __name__=='__main__':
    if sys.argv[1]=='test':unittest.main(argv=[sys.argv[0]])
    elif sys.argv[1]=='read-only':
        old=project_guard();backend()
        verify(pathlib.Path(sys.argv[2]),HOSTS,False)
        print('Production baseline and Pages-only API gate: PASS')
    elif sys.argv[1]=='publish':publish(pathlib.Path(sys.argv[2]),sys.argv[3])
    else:raise SystemExit('Unknown operation')
