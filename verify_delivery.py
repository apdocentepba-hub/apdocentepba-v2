import pathlib,sys,urllib.request,urllib.parse,urllib.error,hashlib,concurrent.futures,time
root=pathlib.Path(sys.argv[1]); host='https://apd-static-lab-20261205.pages.dev'
paths=[p for p in root.rglob('*') if p.is_file() and p.name!='_headers']
def check(p):
    rel=str(p.relative_to(root))
    path='/' if rel=='index.html' else '/'+urllib.parse.quote(rel)
    for attempt in range(3):
        try:
            req=urllib.request.Request(host+path,headers={'User-Agent':'APD-static-delivery-audit','Accept-Encoding':'identity'})
            with urllib.request.urlopen(req,timeout=20) as resp:
                data=resp.read()
                assert urllib.parse.urlsplit(resp.geturl()).netloc==urllib.parse.urlsplit(host).netloc
                assert resp.status==200
                assert hashlib.sha256(data).digest()==hashlib.sha256(p.read_bytes()).digest(), 'body mismatch'
                return rel,True
        except Exception: time.sleep(1)
    return rel,False
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool: results=list(pool.map(check,paths))
failed=[p for p,ok in results if not ok]
print('Static HTTPS byte-parity:',len(results)-len(failed),'/',len(results))
for p in failed: print('DELIVERY REVIEW:',p)
req=urllib.request.Request(host+'/',headers={'User-Agent':'APD-static-delivery-audit','Accept-Encoding':'identity'})
with urllib.request.urlopen(req,timeout=15) as resp:
    assert 'noindex' in resp.headers.get('X-Robots-Tag','')
    assert "connect-src 'self'" in resp.headers.get('Content-Security-Policy','')
    assert "form-action 'none'" in resp.headers.get('Content-Security-Policy','')
print('Laboratory noindex and network/form restriction: PASS')
if failed: sys.exit('Static delivery mismatch; no production promotion')
print('Static laboratory delivery: PASS')
