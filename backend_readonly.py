import urllib.request,urllib.error,json,sys
base='https://ancient-wildflower-cd37.apdocentepba.workers.dev'
origins=['https://alertasapd.com.ar','https://apd-static-lab-20261205.pages.dev']
fail=0
def req(path,origin,method='GET',extra=None):
    headers={'User-Agent':'APD-privacy-migration-read-only-audit','Origin':origin,'Accept':'application/json'}
    headers.update(extra or {})
    r=urllib.request.Request(base+path,headers=headers,method=method)
    try:
        with urllib.request.urlopen(r,timeout=15) as res:
            return res.status,dict(res.headers)
    except urllib.error.HTTPError as e:
        return e.code,dict(e.headers)
def check(label,ok):
    global fail
    print(label+': '+('PASS' if ok else 'FAIL'))
    if not ok: fail+=1
for origin in origins:
    label='production-origin' if origin==origins[0] else 'lab-origin'
    for path in ['/api/version','/api/planes']:
        status,h=req(path,origin)
        check(label+' GET '+path+' HTTP '+str(status),status==200)
        check(label+' CORS '+path,h.get('Access-Control-Allow-Origin',h.get('access-control-allow-origin')) in ('*',origin))
    for path in ['/api/mis-alertas','/api/mi-plan','/api/historico-resumen']:
        status,h=req(path+'?user_id=00000000-0000-4000-8000-000000000000',origin)
        check(label+' anonymous '+path+' HTTP '+str(status),status in (401,403))
    status,h=req('/api/mis-alertas',origin,'OPTIONS',{'Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'authorization,content-type'})
    h={k.lower():v for k,v in h.items()}
    check(label+' preflight status '+str(status),status in (200,204))
    check(label+' preflight origin',h.get('access-control-allow-origin') in ('*',origin))
    check(label+' preflight headers',all(x in h.get('access-control-allow-headers','').lower() for x in ('authorization','content-type')))
print('Read-only HTTP checks failures:',fail)
if fail:sys.exit(1)
