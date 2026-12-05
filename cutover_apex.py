import os,sys,json,hashlib,urllib.request,urllib.error,urllib.parse,time,signal
token=os.environ['CF_TOKEN'].strip(); account=os.environ['CF_ACCOUNT'].strip()
assert token and len(account)==32
base='https://api.cloudflare.com/client/v4/'
project='alertasapd-web-candidate'
target=project+'.pages.dev'
expected_deployment='https://fa052c4f.'+target
names=['www.alertasapd.com.ar','alertasapd.com.ar']
fields=('name','type','content','proxied','ttl')
types={'A','AAAA','CNAME'}
def log(s): print(s,flush=True)
def call(route,method='GET',body=None,allow=()):
    req=urllib.request.Request(base+route,method=method,headers={'Authorization':'Bearer '+token,'Content-Type':'application/json','User-Agent':'APD-cutover-audit'},data=json.dumps(body).encode() if body is not None else None)
    try:
        with urllib.request.urlopen(req,timeout=15) as response: d=json.load(response)
        if not d.get('success'): raise RuntimeError('Cloudflare API unsuccessful: '+method)
        return d
    except urllib.error.HTTPError as e:
        if e.code in allow:return None
        raise RuntimeError('Cloudflare API '+method+' HTTP '+str(e.code)) from None
zones=call('zones?name=alertasapd.com.ar&per_page=10')['result']
zones=[z for z in zones if z['name']=='alertasapd.com.ar' and z['account']['id']==account]
assert len(zones)==1
zone=zones[0]['id']
dns='zones/'+zone+'/dns_records'
pages='accounts/'+account+'/pages/projects/'+project
def records(name=None):
    allrows=[]
    for page in range(1,21):
        args={'per_page':100,'page':page}
        if name:args['name']=name
        d=call(dns+'?'+urllib.parse.urlencode(args))
        allrows+=d['result']
        if page>=d.get('result_info',{}).get('total_pages',1):return allrows
    raise RuntimeError('DNS listing incomplete')
def routing(name):return [x for x in records(name) if x['name']==name and x['type'] in types]
def canon(rows):return sorted([{k:x.get(k) for k in fields} for x in rows],key=lambda x:(x['name'],x['type'],x['content']))
def fingerprint(rows):return hashlib.sha256(json.dumps(canon(rows),sort_keys=True,separators=(',',':')).encode()).hexdigest()
def others(rows):return sorted([json.dumps(x,sort_keys=True) for x in rows if not(x['name'] in names and x['type'] in types)])
original={n:routing(n) for n in names}
assert fingerprint(original[names[1]])=='0882cbb6dd44f286a36a51b7a5a6b90bd4854f410417d63ec2e662fd0c9be455','Apex DNS differs from verified backup; no changes'
assert len(original[names[0]])==1 and len(original[names[1]])==4
assert original[names[0]][0]['type']=='CNAME' and original[names[0]][0]['content'].rstrip('.').lower()==target and original[names[0]][0]['proxied'] is False
before_others=others(records())
p=call(pages)['result']
assert p['name']==project and p['production_branch']=='release' and not p.get('source')
assert set(p.get('domains',[]))=={target,names[0]}
assert call(pages+'/domains/'+names[0])['result'].get('status')=='active'
d=call(pages+'/deployments?per_page=10')['result'][0]
assert d['url']==expected_deployment
def web(host,path='/',origin=None):
    headers={'User-Agent':'APD-static-delivery-audit','Accept-Encoding':'identity','Cache-Control':'no-cache'}
    if origin:headers['Origin']=origin
    req=urllib.request.Request('https://'+host+path,headers=headers)
    try:
        with urllib.request.urlopen(req,timeout=10) as res:return res.status,res.geturl(),{k.lower():v for k,v in res.headers.items()},res.read()
    except urllib.error.HTTPError as e:return e.code,e.geturl(),{},b''
def assert_backend():
    worker='ancient-wildflower-cd37.apdocentepba.workers.dev'
    for path,status in [('/api/version',200),('/api/planes',200),('/api/mis-alertas?user_id=00000000-0000-4000-8000-000000000000',401)]:
        assert web(worker,path,'https://alertasapd.com.ar')[0]==status
assets=['/app_v2.js','/auth_session_patch.js','/styles.css','/scripts/apd-account-schedule-client.mjs','/scripts/apd-application-diary-client.mjs']
known={}
for path in assets:
    status,url,h,b=web(target,path);assert status==200
    known[path]=hashlib.sha256(b).digest()
for host in [target,expected_deployment.removeprefix('https://')]:
    status,url,h,b=web(host)
    assert status==200 and 'noindex' in h.get('x-robots-tag','') and "form-action 'none'" in h.get('content-security-policy','') and "connect-src 'self'" in h.get('content-security-policy','')
assert web('alertasapd.com.ar')[0]==200
assert_backend()
log('Final preflight: PASS; backup, candidate and backend verified')
def desired(name):return {'name':name,'type':'CNAME','content':target,'proxied':True,'ttl':1}
def is_target(r):return r['type']=='CNAME' and r['content'].rstrip('.').lower()==target
def target_records(rows):return len(rows)==1 and is_target(rows[0]) and rows[0].get('proxied') is True
def original_subset(rows,old):return all(any(all(x.get(k)==y.get(k) for k in fields) for y in old) or is_target(x) for x in rows)
def set_route(name):
    old=original[name]
    rows=routing(name)
    if target_records(rows):return
    assert original_subset(rows,old),'Unexpected DNS change; abort'
    payload={'deletes':[{'id':x['id']} for x in rows],'posts':[desired(name)]}
    call(dns+'/batch','POST',payload)
    assert target_records(routing(name)),'DNS write not verified'
def payload_record(x):
    return {k:x[k] for k in ('name','type','content','proxied','ttl','comment','tags','settings') if k in x and x[k] is not None}
def restore(name):
    # Only remove candidate association and web routing records introduced by this transaction.
    old=original[name]
    current=routing(name)
    assert original_subset(current,old),'Unexpected concurrent record; manual rollback needed'
    assoc=call(pages+'/domains/'+name,allow=(404,))
    if assoc is not None:call(pages+'/domains/'+name,'DELETE',allow=(404,))
    current=routing(name)
    assert original_subset(current,old),'Unexpected concurrent record after detach'
    if canon(current)==canon(old):return
    keep=[];remove=[]
    for row in current:
        if any(all(row.get(k)==x.get(k) for k in fields) for x in old):keep.append(row)
        else:remove.append({'id':row['id']})
    add=[payload_record(x) for x in old if not any(all(x.get(k)==y.get(k) for k in fields) for y in keep)]
    call(dns+'/batch','POST',{'deletes':remove,'posts':add})
    assert canon(routing(name))==canon(old),'Rollback DNS mismatch'
def verify(name):
    # Keep production release unblocked; CDN analytics injection is acceptable.
    status,url,h,b=web(name)
    assert status==200 and urllib.parse.urlsplit(url).hostname==name
    assert b'APDocentePBA' in b and b'form-login' in b
    assert 'noindex' not in h.get('x-robots-tag','').lower()
    assert "form-action 'none'" not in h.get('content-security-policy','')
    assert "connect-src 'self'" not in h.get('content-security-policy','')
    for path,sha in known.items():
        status,url,h,b=web(name,path)
        assert status==200 and hashlib.sha256(b).digest()==sha
    # Confirm an internal file is not served by the new public host.
    assert web(name,'/worker_cloudflare.js')[0] in (403,404,410),'Excluded file still accessible or stale cached response'
def stop(signum,frame):raise RuntimeError('Interrupted; attempting rollback')
signal.signal(signal.SIGTERM,stop)
touched=False
name=names[1]; www=names[0]
def verify_unchanged():
    assert canon(routing(www))==canon(original[www]),'WWW DNS changed'
    assert call(pages+'/domains/'+www)['result'].get('status')=='active'
    verify(www)
    assert others(records())==before_others,'Non-web DNS changed'
    assert_backend()
try:
    verify_unchanged()
    assert canon(routing(name))==canon(original[name])
    touched=True
    call(pages+'/domains','POST',{'name':name})
    log('APEX association created')
    set_route(name)
    log('APEX proxied routing verified')
    deadline=time.monotonic()+900
    previous=None
    while True:
        d=call(pages+'/domains/'+name)['result']
        v=d.get('validation_data') or {}; w=d.get('verification_data') or {}
        state=(d.get('status'),v.get('status'),v.get('method'),w.get('status'))
        if state!=previous:
            log('APEX status: '+json.dumps({'domain':state[0],'certificate_validation':state[1],'method':state[2],'verification':state[3],'certificate_authority':d.get('certificate_authority'),'validation_error_present':bool(v.get('error_message')),'verification_error_present':bool(w.get('error_message'))}))
            previous=state
        if any(x in ('blocked','error','deactivated') for x in (state[0],state[1],state[3])):
            raise RuntimeError('Cloudflare returned terminal validation status')
        if state[0]=='active':
            try:
                assert target_records(routing(name))
                verify(name)
                log('APEX HTTPS and assets: PASS')
                break
            except Exception as e:
                log('APEX HTTPS check pending: '+type(e).__name__+' '+str(e)[:120])
        if time.monotonic()>=deadline:raise RuntimeError('APEX did not pass validation within bounded window')
        time.sleep(15)
    verify_unchanged()
    assert target_records(routing(name))
    log('WWW and non-web DNS unchanged: PASS')
    log('Backend read-only checks: PASS')
    log('APEX_STAGE_PASS: both custom domains active; repository visibility untouched')
except BaseException as e:
    log('APEX_STAGE_FAILED: '+str(e)[:140])
    if touched:
        try:
            restore(name)
            assert fingerprint(routing(name))=='0882cbb6dd44f286a36a51b7a5a6b90bd4854f410417d63ec2e662fd0c9be455'
            assert web(name)[0]==200
            verify_unchanged()
            log('APEX_ROLLBACK_PASS: original apex DNS and HTTPS verified; WWW preserved')
        except Exception as ex:
            log('APEX_ROLLBACK_MANUAL_REQUIRED: '+str(ex)[:140])
    sys.exit(1)
