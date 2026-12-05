import pathlib,sys,urllib.request,urllib.parse,urllib.error,hashlib,concurrent.futures,time
root=pathlib.Path(sys.argv[1]); host=sys.argv[2]; assert host=='https://ci-smoke.apd-static-lab-20261205.pages.dev'
paths=[p for p in root.rglob('*') if p.is_file() and p.name!='_headers']
def check(p):
    rel=str(p.relative_to(root)); url=host+('/' if rel=='index.html' else '/'+urllib.parse.quote(rel))
    for _ in range(3):
        try:
            req=urllib.request.Request(url,headers={'User-Agent':'APD-static-delivery-audit','Accept-Encoding':'identity'})
            with urllib.request.urlopen(req,timeout=15) as res:
                assert res.status==200 and urllib.parse.urlsplit(res.geturl()).netloc==urllib.parse.urlsplit(host).netloc
                assert hashlib.sha256(res.read()).digest()==hashlib.sha256(p.read_bytes()).digest()
                return rel,True
        except Exception:time.sleep(1)
    return rel,False
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool: results=list(pool.map(check,paths))
failed=[p for p,ok in results if not ok]
print('CI preview HTTPS byte parity:',len(results)-len(failed),'/',len(results))
for p in failed:print('DELIVERY REVIEW:',p)
req=urllib.request.Request(host+'/',headers={'User-Agent':'APD-static-delivery-audit','Accept-Encoding':'identity'})
with urllib.request.urlopen(req,timeout=15) as res:
    assert 'noindex' in res.headers.get('X-Robots-Tag','')
    assert "connect-src 'self'" in res.headers.get('Content-Security-Policy','') and "form-action 'none'" in res.headers.get('Content-Security-Policy','')
    assert res.headers.get('X-Content-Type-Options')=='nosniff'
print('Candidate temporary host isolation: PASS')
if failed:sys.exit('Candidate parity failed; do not promote')
print('Candidate delivery: PASS')
