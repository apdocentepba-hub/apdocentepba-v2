import pathlib,sys,urllib.request,urllib.parse,urllib.error,hashlib,concurrent.futures,json,socket
root=pathlib.Path(sys.argv[1]); production='https://alertasapd.com.ar'; lab='https://apd-static-lab-20261205.pages.dev'
paths=['index.html','app_v2.js','auth_session_patch.js','styles.css','herramientas.html','calculadora-haberes-docentes.html','apd_comparador_panel.mjs','scripts/apd-account-schedule-client.mjs','scripts/apd-application-diary-client.mjs','site.webmanifest','logo.png','robots.txt']
def fetch(url):
    req=urllib.request.Request(url,headers={'User-Agent':'APD-static-delivery-audit','Accept-Encoding':'identity'})
    with urllib.request.urlopen(req,timeout=15) as r:
        return r.status,r.geturl(),dict(r.headers),r.read()
def check(rel):
    if not (root/rel).is_file():return (rel,'NOT_IN_PACKAGE','NOT_IN_PACKAGE')
    path='/' if rel=='index.html' else '/'+urllib.parse.quote(rel)
    expected=hashlib.sha256((root/rel).read_bytes()).digest()
    statuses=[]
    for host in (production,lab):
        try:
            code,url,h,b=fetch(host+path)
            statuses.append('MATCH' if code==200 and hashlib.sha256(b).digest()==expected else 'DIFFERENT')
        except urllib.error.HTTPError as e:statuses.append('HTTP_'+str(e.code))
        except Exception as e:statuses.append(type(e).__name__)
    return rel,*statuses
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool: results=list(pool.map(check,paths))
for rel,p,l in results: print('PARITY:',rel,p,l)
print('Production exact sample matches:',sum(p=='MATCH' for _,p,l in results),'/',len(results))
print('Laboratory exact sample matches:',sum(l=='MATCH' for _,p,l in results),'/',len(results))
for host in (production,'https://www.alertasapd.com.ar',lab):
    try:
        code,url,h,b=fetch(host+'/')
        print('HTTPS:',host,code,'final host',urllib.parse.urlsplit(url).netloc,'server',h.get('Server',h.get('server','unknown')))
    except Exception as e:print('HTTPS:',host,type(e).__name__)
for host in ('alertasapd.com.ar','www.alertasapd.com.ar'):
    for kind in ('A','AAAA','CNAME','NS'):
        try:
            req=urllib.request.Request('https://cloudflare-dns.com/dns-query?'+urllib.parse.urlencode({'name':host,'type':kind}),headers={'Accept':'application/dns-json'})
            with urllib.request.urlopen(req,timeout=10) as res:d=json.load(res)
            answers=[a.get('data','') for a in d.get('Answer',[]) if a.get('type') in (1,28,5,2)]
            print('PUBLIC DNS:',host,kind,','.join(answers) if answers else 'none')
        except Exception as e:print('PUBLIC DNS:',host,kind,type(e).__name__)
if any(l!='MATCH' for _,p,l in results):sys.exit('Laboratory parity not established')
print('Private-compatible checkout and lab sample verification: PASS')
