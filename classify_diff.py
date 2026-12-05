import pathlib,sys,urllib.request,urllib.error,re,hashlib,difflib
from html.parser import HTMLParser
root=pathlib.Path(sys.argv[1]);host='https://alertasapd.com.ar'
class Parse(HTMLParser):
    def __init__(self):super().__init__();self.script=False;self.scripts=[];self.links=[];self.ids=[];self.inline=[];self.title=False;self.titles=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if a.get('id'):self.ids.append(a['id'])
        if tag=='script':
            if a.get('src'):self.scripts.append(a['src'])
            else:self.script=True
        if tag=='link' and a.get('href'):self.links.append(a['href'])
        if tag=='title':self.title=True
    def handle_endtag(self,tag):
        if tag=='script':self.script=False
        if tag=='title':self.title=False
    def handle_data(self,d):
        if self.script:self.inline.append(d)
        if self.title:self.titles.append(d)
for path in ['index.html','herramientas.html','calculadora-haberes-docentes.html','robots.txt']:
    local=(root/path).read_text(encoding='utf-8')
    url=host+('/' if path=='index.html' else '/'+path)
    req=urllib.request.Request(url,headers={'User-Agent':'APD-static-delivery-audit','Accept-Encoding':'identity'})
    with urllib.request.urlopen(req,timeout=20) as r:
        live=r.read().decode('utf-8',errors='replace')
        h={k.lower():v for k,v in r.headers.items()}
    print('DIFF:',path,'local bytes',len(local.encode()),'live bytes',len(live.encode()),'cache',h.get('cf-cache-status','n/a'))
    if path.endswith('.html'):
        a,b=Parse(),Parse();a.feed(local);b.feed(live)
        print('HTML CONTRACT:',path,'title same',a.titles==b.titles,'script refs same',a.scripts==b.scripts,'styles/links same',a.links==b.links,'element IDs same',a.ids==b.ids,'inline scripts same',a.inline==b.inline)
        print('HTML CHANGE COUNTS:',path,'added IDs',len(set(b.ids)-set(a.ids)),'removed IDs',len(set(a.ids)-set(b.ids)),'new external script refs',len(set(b.scripts)-set(a.scripts)))
    # Report categories only, no raw source or private data.
    patterns={'cloudflare-email-decode':r'email-decode\.min\.js|__cf_email__|data-cfemail','cloudflare-beacon':r'cloudflareinsights\.com|cf-beacon','cloudflare-rocket-loader':r'rocket-loader|data-cf-settings','cloudflare-managed-robots':r'Cloudflare managed|Content-Signal|AI Crawl Control','cloudflare-challenge':r'challenge-platform|cf-chl-'}
    for key,pat in patterns.items():
        if re.search(pat,live,re.I) and not re.search(pat,local,re.I):print('CDN INDICATOR:',path,key)
    print('NORMALIZED:',path,'line endings/whitespace only',re.sub(r'\s+','',live)==re.sub(r'\s+','',local))
    aa,bb=local.splitlines(),live.splitlines();changes=[x for x in difflib.SequenceMatcher(None,aa,bb,autojunk=False).get_opcodes() if x[0]!='equal']
    print('LINE DIFF:',path,'blocks',len(changes),'old lines changed',sum(i2-i1 for _,i1,i2,j1,j2 in changes),'new lines changed',sum(j2-j1 for _,i1,i2,j1,j2 in changes))
    if path=='robots.txt':
        print('ROBOTS:', 'source lines',len(aa),'live lines',len(bb),'contains all original lines',all(x in bb for x in aa))
print('Difference classification complete; no production modification')
