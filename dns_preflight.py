import os,json,urllib.request,urllib.error,sys,re
token=os.environ['CF_TOKEN'].strip(); account=os.environ['CF_ACCOUNT'].strip()
assert token and re.fullmatch(r'[a-fA-F0-9]{32}',account)
base='https://api.cloudflare.com/client/v4/'
def get(route):
    req=urllib.request.Request(base+route,headers={'Authorization':'Bearer '+token,'Accept':'application/json'})
    try:
        with urllib.request.urlopen(req,timeout=20) as res:return res.status,json.load(res)
    except urllib.error.HTTPError as e:return e.code,{}
project='apd-static-lab-20261205'
code,p=get('accounts/'+account+'/pages/projects/'+project)
assert code==200 and p.get('success')
d=p['result'];assert d['name']==project and d['production_branch']=='lab'
assert not d.get('source') and all(x==project+'.pages.dev' for x in d.get('domains',[]))
print('Existing lab isolation: PASS')
code,p=get('accounts/'+account+'/pages/projects/'+project+'/deployments?per_page=10')
assert code==200 and p.get('success')
print('Lab deployments visible:',len(p.get('result',[])))
print('Lab deployment rollback inventory: PASS')
code,p=get('zones?name=alertasapd.com.ar&per_page=10')
print('Zone lookup HTTP:',code)
if code!=200 or not p.get('success'):
    print('DNS rollback snapshot: NOT AVAILABLE with current token')
    sys.exit(1)
matches=[z for z in p.get('result',[]) if z.get('name')=='alertasapd.com.ar']
if len(matches)!=1:
    print('DNS rollback snapshot: zone inaccessible or ambiguous')
    sys.exit(1)
zone=matches[0]['id']; assert re.fullmatch(r'[a-fA-F0-9]{32}',zone)
# Read only the web routing records needed for a cutover; no other records or values printed.
for name in ['alertasapd.com.ar','www.alertasapd.com.ar']:
    code,p=get('zones/'+zone+'/dns_records?name='+name+'&per_page=100')
    print('Web DNS lookup HTTP:',code)
    if code!=200 or not p.get('success'):
        print('DNS rollback snapshot: NOT AVAILABLE with current token');sys.exit(1)
    rows=[x for x in p.get('result',[]) if x.get('type') in ('A','AAAA','CNAME')]
    print('Web routing record count:',len(rows))
print('DNS rollback read capability: PASS (full snapshot not yet saved)')
