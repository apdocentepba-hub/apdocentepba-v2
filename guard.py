import os,json,urllib.request,sys
account=os.environ['CLOUDFLARE_ACCOUNT_ID'];token=os.environ['CLOUDFLARE_API_TOKEN']
def get(p):
    req=urllib.request.Request('https://api.cloudflare.com/client/v4/accounts/'+account+'/pages/projects/'+p,headers={'Authorization':'Bearer '+token})
    with urllib.request.urlopen(req,timeout=15) as res:d=json.load(res)
    assert d['success'];return d['result']
lab=get('apd-static-lab-20261205')
assert lab['production_branch']=='lab' and set(lab['domains'])=={'apd-static-lab-20261205.pages.dev'} and not lab.get('source')
prod=get('alertasapd-web-candidate')
assert prod['production_branch']=='release' and set(prod['domains'])=={'alertasapd-web-candidate.pages.dev','alertasapd.com.ar','www.alertasapd.com.ar'}
canonical=prod.get('canonical_deployment') or {}
assert canonical.get('id') and canonical.get('url')
if sys.argv[1]=='before':
    with open(sys.argv[2],'w') as f:json.dump({'production_id':canonical['id'],'lab_id':(lab.get('canonical_deployment') or {}).get('id')},f)
    print('Lab isolated; production baseline recorded: PASS')
else:
    with open(sys.argv[2]) as f:before=json.load(f)
    assert canonical['id']==before['production_id']
    assert (lab.get('canonical_deployment') or {}).get('id')==before['lab_id']
    deployments=get('apd-static-lab-20261205/deployments?per_page=10')
    assert any(d.get('environment')=='preview' and 'https://ci-smoke.apd-static-lab-20261205.pages.dev' in d.get('aliases',[]) for d in deployments)
    print('Preview deployment confirmed; both production deployments unchanged: PASS')
