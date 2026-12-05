import os,json,urllib.request,urllib.error,urllib.parse,hashlib
token=os.environ['CF_TOKEN'].strip();account=os.environ['CF_ACCOUNT'].strip()
def get(route):
    req=urllib.request.Request('https://api.cloudflare.com/client/v4/'+route,headers={'Authorization':'Bearer '+token,'Accept':'application/json'})
    with urllib.request.urlopen(req,timeout=15) as res:d=json.load(res)
    assert d.get('success');return d
zones=get('zones?name=alertasapd.com.ar&per_page=10')['result']
zones=[z for z in zones if z['name']=='alertasapd.com.ar' and z['account']['id']==account];assert len(zones)==1
zone=zones[0]['id']; dns='zones/'+zone+'/dns_records'
rows=[]
for name in ['alertasapd.com.ar','www.alertasapd.com.ar']:
    result=get(dns+'?'+urllib.parse.urlencode({'name':name,'per_page':100}))
    assert result.get('result_info',{}).get('total_pages',1)<=1
    rows.extend({k:x.get(k) for k in ('name','type','content','proxied','ttl')} for x in result['result'] if x['name']==name and x['type'] in ('A','AAAA','CNAME'))
    print('CAA at '+name+':',sum(x['type']=='CAA' and x['name']==name for x in result['result']))
assert hashlib.sha256(json.dumps(sorted(rows,key=lambda x:(x['name'],x['type'],x['content'])),sort_keys=True,separators=(',',':')).encode()).hexdigest()=='6d2f3259787a47d9a9afb2cb3930afcc49ac8a11c9abd0478389493b3a60f8dc'
print('Independent rollback fingerprint: PASS')
p=get('accounts/'+account+'/pages/projects/alertasapd-web-candidate')['result']
assert all(x=='alertasapd-web-candidate.pages.dev' for x in p.get('domains',[]))
print('Candidate production domains removed: PASS')
print('Zone status:',zones[0].get('status','unknown'))
for host in ['alertasapd.com.ar','www.alertasapd.com.ar','alertasapd-web-candidate.pages.dev']:
    try:
        req=urllib.request.Request('https://'+host+'/',headers={'User-Agent':'APD-static-delivery-audit'})
        with urllib.request.urlopen(req,timeout=10) as res:print('HTTPS:',host,res.status,'final host',urllib.parse.urlsplit(res.geturl()).netloc)
    except urllib.error.HTTPError as e:print('HTTPS:',host,e.code)
    except Exception as e:print('HTTPS:',host,type(e).__name__)
print('Read-only rollback attestation complete')
