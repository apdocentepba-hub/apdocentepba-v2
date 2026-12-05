import urllib.request,urllib.error,urllib.parse,difflib,re,hashlib,sys,pathlib,concurrent.futures
root=pathlib.Path(sys.argv[1])
hosts=['alertasapd.com.ar','www.alertasapd.com.ar','alertasapd-web-candidate.pages.dev']
def fetch(host,path):
    req=urllib.request.Request('https://'+host+path,headers={'User-Agent':'APD-static-delivery-audit','Accept-Encoding':'identity','Cache-Control':'no-cache'})
    with urllib.request.urlopen(req,timeout=15) as res:return res.geturl(),dict(res.headers),res.read()
for rel in ['privacidad.html','soporte-beta.html','soporte.html','terminos.html']:
    path='/' if rel=='index.html' else '/'+rel
    expected=(root/rel).read_bytes()
    for host in hosts:
        try:
            url,h,actual=fetch(host,path)
            print('SAMPLE',rel,host,'URL',url,'SIZE',len(expected),len(actual),'EQUAL',expected==actual)
            if actual!=expected:
                a=expected.decode('utf-8','replace'); b=actual.decode('utf-8','replace')
                # report bounded changed excerpts, never entire source or request headers
                for op,i,j,k,l in difflib.SequenceMatcher(None,a,b,autojunk=True).get_opcodes():
                    if op=='equal':continue
                    def redact(s):
                        s=re.sub(r'(?i)(token|secret|password|authorization|api[_-]?key)(["\x27:\s=]+)[^"\x27\s,}]+',r'\1\2[redacted]',s)
                        return repr(s[:400])
                    print('DIFF',op,'source',j-i,'live',l-k,'old',redact(a[i:j]),'new',redact(b[k:l]))
        except Exception as e:print('SAMPLE_ERROR',rel,host,type(e).__name__,str(e)[:80])
