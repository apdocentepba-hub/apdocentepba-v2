import os,sys,pathlib,json,urllib.request,urllib.error,urllib.parse,hashlib,concurrent.futures,re,time
root=pathlib.Path(sys.argv[1])
paths=sorted(p for p in root.rglob('*') if p.is_file())
assert len(paths)==150
project='alertasapd-web-candidate'
target=project+'.pages.dev'
hosts=['alertasapd.com.ar','www.alertasapd.com.ar']
token=os.environ['CF_TOKEN'].strip(); account=os.environ['CF_ACCOUNT'].strip()
def api(path):
    req=urllib.request.Request('https://api.cloudflare.com/client/v4/'+path,headers={'Authorization':'Bearer '+token})
    with urllib.request.urlopen(req,timeout=15) as res:d=json.load(res)
    assert d.get('success');return d['result']
project_path='accounts/'+account+'/pages/projects/'+project
p=api(project_path)
assert set(p.get('domains',[]))==set(hosts+[target])
assert api(project_path+'/deployments?per_page=10')[0]['url']=='https://fa052c4f.'+target
for host in hosts:
    d=api(project_path+'/domains/'+host)
    assert d['status']=='active' and (d.get('validation_data') or {}).get('status')=='active'
    print('Custom domain and certificate: PASS '+host)
zones=api('zones?name=alertasapd.com.ar&per_page=10');zones=[z for z in zones if z['name']=='alertasapd.com.ar' and z['account']['id']==account];assert len(zones)==1
for host in hosts:
    rows=api('zones/'+zones[0]['id']+'/dns_records?'+urllib.parse.urlencode({'name':host,'per_page':100}))
    rows=[r for r in rows if r['name']==host and r['type'] in ('A','AAAA','CNAME')]
    assert len(rows)==1 and rows[0]['type']=='CNAME' and rows[0]['content'].rstrip('.').lower()==target
    print('DNS points to Pages: PASS '+host)
def get(host,path):
    req=urllib.request.Request('https://'+host+path,headers={'User-Agent':'APD-static-delivery-audit','Accept-Encoding':'identity','Cache-Control':'no-cache'})
    try:
        with urllib.request.urlopen(req,timeout=12) as res:return res.status,urllib.parse.urlsplit(res.geturl()).hostname,{k.lower():v for k,v in res.headers.items()},res.read()
    except urllib.error.HTTPError as e:return e.code,None,{},b''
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

def compare(item):
    host,p=item; rel=p.relative_to(root).as_posix(); path='/' if rel=='index.html' else '/'+urllib.parse.quote(rel)
    expected=p.read_bytes()
    for i in range(2):
        try:
            status,final,h,actual=get(host,path)
            if status!=200 or final!=host:raise ValueError('status or host')
            if actual==expected:return host,rel,'exact'
            if p.suffix=='.html' and beacon.sub(b'',actual)==expected:return host,rel,'beacon-only'
            if p.suffix=='.html':
                normalized=reverse_edge(actual)
                if normalized==expected:return host,rel,'edge-email-and-beacon'
                if i==1:
                    # No contents, only offsets and lengths for precise follow-up.
                    import difflib
                    diffs=[(op,a,b,c,d) for op,a,b,c,d in difflib.SequenceMatcher(None,expected,normalized,autojunk=False).get_opcodes() if op!='equal']
                    print('NORMALIZED_DIAGNOSTIC:',host,rel,'sizes',len(expected),len(normalized),'spans',diffs[:10],flush=True)
            if rel=='robots.txt' and expected in actual:return host,rel,'managed-robots'
        except Exception as e:
            if i==1:print('COMPARE_EXCEPTION:',host,rel,type(e).__name__,flush=True)
        time.sleep(1)
    return host,rel,'mismatch'
with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:results=list(pool.map(compare,[(h,p) for h in hosts for p in paths]))
bad=0
for host in hosts:
    rows=[(p,s) for h,p,s in results if h==host]
    for status in ['exact','beacon-only','edge-email-and-beacon','managed-robots','mismatch']:
        print(host+' '+status+': '+str(sum(s==status for p,s in rows)))
    for p,s in rows:
        if s=='mismatch':print('DELIVERY REVIEW: '+host+' '+p);bad+=1
    status,final,h,b=get(host,'/')
    assert status==200 and final==host and "form-action 'none'" not in h.get('content-security-policy','') and "connect-src 'self'" not in h.get('content-security-policy','') and 'noindex' not in h.get('x-robots-tag','').lower()
    for path in ['/worker_cloudflare.js','/.git/config','/.env','/package.json']:
        status,_,_,_=get(host,path)
        if status not in (403,404,410):print('EXCLUDED ROUTE REVIEW: '+host+' '+path+' '+str(status));bad+=1
for host in [target,'fa052c4f.'+target]:
    status,final,h,b=get(host,'/')
    assert status==200 and 'noindex' in h.get('x-robots-tag','') and "form-action 'none'" in h.get('content-security-policy','') and "connect-src 'self'" in h.get('content-security-policy','')
print('Temporary aliases restricted: PASS')
if bad:sys.exit('Delivery audit found differences; no privatization')
print('INDEPENDENT_LIVE_DELIVERY_PASS')
