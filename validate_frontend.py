import pathlib, sys, re, json, shutil, subprocess, hashlib, posixpath
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote

src=pathlib.Path(sys.argv[1]); dst=pathlib.Path(sys.argv[2])
tracked=set(subprocess.check_output(['git','-C',str(src),'ls-files','-z']).decode().strip('\0').split('\0'))
allowed_suffix={'.html','.css','.js','.mjs','.png','.jpg','.jpeg','.webp','.svg','.ico','.json','.webmanifest','.xml','.woff','.woff2','.ttf','.pdf'}
allowed_dirs={'assets','data','herramientas','carro-tecnologico'}
reviewed_paths=set(["scripts/apd-home-georef.mjs","scripts/apd-application-diary-ui.mjs","scripts/apd-career-profile-core.mjs","scripts/apd-comparador-criterios.mjs","scripts/apd-comparador-datos-evaluacion.mjs","scripts/apd-favorite-offers.mjs","scripts/apd-insigne-planner-entitlement.mjs","scripts/apd-mi-jornada-comparador.mjs","scripts/apd-mi-jornada-ui.mjs","scripts/apd-mobility-ui.mjs","scripts/apd-offer-decision-signals.mjs","scripts/apd-offer-economics-ui.mjs","scripts/apd-offer-recommendations.mjs","scripts/apd-personal-history-ui.mjs","scripts/apd-school-geodistance.mjs","scripts/apd-week-optimizer-ui.mjs","scripts/apd-week-simulator.mjs","scripts/apd-official-school-identity.mjs","scripts/apd-account-favorites-client.mjs","scripts/apd-account-schedule-client.mjs","scripts/apd-application-diary-client.mjs","scripts/apd-application-diary.mjs","scripts/apd-account-schedule-core.mjs","scripts/apd-account-home-write-policy.mjs","scripts/apd-multimodal-transport.mjs","scripts/apd-amba-bus-routes.mjs","scripts/apd-personal-history.mjs","scripts/apd-historical-vacancy-ui.mjs","scripts/apd-offer-economics.mjs","scripts/apd-offer-economics-calendar.mjs","scripts/apd-week-optimizer.mjs","scripts/apd-account-favorites-core.mjs","scripts/apd-vacancy-snapshot-20261124.mjs","scripts/apd-historical-vacancy.mjs","carro-tecnologico/intermec/Iniciar-Intermec.cmd","carro-tecnologico/intermec/IntermecBridge.ps1"])
def allowed(p):
    if p in reviewed_paths: return True
    a=pathlib.PurePosixPath(p)
    if any(x.startswith('.') for x in a.parts) or a.name.startswith(('worker','qa-')): return False
    if p in {'package.json','package-lock.json'}: return False
    if p in {'robots.txt','candidates/radar_provincia_live_20261102.js'}: return True
    return a.suffix.lower() in allowed_suffix and (len(a.parts)==1 or a.parts[0] in allowed_dirs)
class HTML(HTMLParser):
    def __init__(self): super().__init__(); self.refs=[]
    def handle_starttag(self,tag,attrs):
        d=dict(attrs)
        for key in ('src','href','poster','data-src'):
            if d.get(key): self.refs.append(d[key])
        if d.get('srcset'):
            self.refs.extend(x.strip().split()[0] for x in d['srcset'].split(',') if x.strip())
def resolve(p,ref):
    ref=ref.strip()
    if not ref or ref.startswith(('#','//')): return None
    try: u=urlsplit(ref)
    except ValueError: return None
    if u.scheme or u.netloc: return None
    v=unquote(u.path)
    if not v: return None
    if v.startswith('/'): q=posixpath.normpath(v.lstrip('/'))
    else: q=posixpath.normpath(posixpath.join(posixpath.dirname(p),v))
    if q in ('','.'): q='index.html'
    if q.startswith('../') or q=='..': return None
    if q in tracked: return q
    for x in (q.rstrip('/')+'/index.html',q+'.html'):
        if x in tracked: return x
    return q
roots={p for p in tracked if allowed(p) and '/' not in p and pathlib.PurePosixPath(p).suffix=='.html'}
roots|={p for p in ('robots.txt','sitemap.xml','site.webmanifest','logo.png','herramientas/index.html','carro-tecnologico/index.html') if p in tracked}
roots |= {'carro-tecnologico/intermec/IntermecBridge.ps1'} & tracked
queue=sorted(roots); selected=set(); missing=set(); blocked=set(); externals=set()
byname={}
for p in tracked:
    byname.setdefault(pathlib.PurePosixPath(p).name,[]).append(p)
quoted=re.compile(r"""["'\x60]((?:\.{0,2}/)?[A-Za-z0-9_./-]+\.(?:mjs|js|css|html|json|webmanifest|svg|png|jpg|jpeg|webp|ico|pdf|woff2?|ps1|cmd|zip)(?:\?[^"'\x60\s]*)?)["'\x60]""",re.I)
cssurl=re.compile(r"""url\(\s*['"]?([^)'"]+)""",re.I)
while queue:
    p=queue.pop()
    if p in selected: continue
    if not allowed(p): blocked.add(('entry',p)); continue
    f=src/p
    if f.is_symlink() or not f.is_file(): blocked.add(('not regular',p)); continue
    selected.add(p)
    if f.suffix.lower() not in {'.html','.css','.js','.mjs','.json','.webmanifest','.xml'}: continue
    s=f.read_text(encoding='utf-8',errors='replace')
    refs=[]
    if f.suffix=='.html':
        parser=HTML(); parser.feed(s); refs.extend((v,True) for v in parser.refs)
    if f.suffix in {'.html','.css'}: refs.extend((v,True) for v in cssurl.findall(s))
    refs.extend((v,False) for v in quoted.findall(s))
    for v,strict in refs:
        q=resolve(p,v)
        if q is None: continue
        if q not in tracked and not strict:
            # Heuristic strings can be names, API routes or examples, not links.
            candidates=byname.get(pathlib.PurePosixPath(q).name,[])
            if len(candidates)==1 and candidates[0]==v.lstrip('./'): q=candidates[0]
            else: continue
        if q not in tracked:
            if strict and (pathlib.PurePosixPath(q).suffix.lower() in allowed_suffix or q.endswith(('.ps1','.cmd','.zip'))): missing.add((p,q))
            continue
        if not allowed(q): blocked.add((p,q)); continue
        if q not in selected: queue.append(q)
assert 'index.html' in selected
for p in selected:
    target=dst/p; target.parent.mkdir(parents=True,exist_ok=True); shutil.copyfile(src/p,target)
actual={str(p.relative_to(dst)) for p in dst.rglob('*') if p.is_file()}
assert actual==selected and all(allowed(p) for p in actual)
assert all(hashlib.sha256((src/p).read_bytes()).digest()==hashlib.sha256((dst/p).read_bytes()).digest() for p in selected)
print('Tracked files:',len(tracked))
print('Selected static files:',len(selected))
print('Excluded files:',len(tracked-selected))
print('Byte integrity: PASS')
print('Scope policy: PASS')
print('Local references missing:',len(missing))
print('References blocked:',len(blocked))
for p,q in sorted(missing)[:50]: print('MISSING:',p,'->',q)
for p,q in sorted(blocked)[:50]: print('BLOCKED:',p,'->',q)
print('Manifest SHA256:',hashlib.sha256('\n'.join(sorted(selected)).encode()).hexdigest())
if missing or blocked: sys.exit('Dependency review required; no deployment')
print('Static dependency closure: PASS')
