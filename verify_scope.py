import os,json,urllib.request,urllib.error,urllib.parse
token=os.environ['CLOUDFLARE_API_TOKEN'].strip()
migration=os.environ['MIGRATION_TOKEN'].strip()
account=os.environ['CLOUDFLARE_ACCOUNT_ID'].strip()
assert token and migration and account
base='https://api.cloudflare.com/client/v4/'
def read(path,key=token):
    req=urllib.request.Request(base+path,headers={'Authorization':'Bearer '+key})
    try:
        with urllib.request.urlopen(req,timeout=15) as res:return res.status,json.load(res)
    except urllib.error.HTTPError as e:return e.code,{}
status,d=read('user/tokens/verify')
assert status==200 and d.get('success') and d['result']['status']=='active'
print('DEDICATED_TOKEN_ACTIVE: PASS',flush=True)
status,d=read('zones?name=alertasapd.com.ar',migration)
assert status==200 and d.get('success')
zones=[z for z in d['result'] if z['name']=='alertasapd.com.ar' and z['account']['id']==account]
assert len(zones)==1
zone=zones[0]['id']
def require_denied(path,label,allow_empty=False):
    status,d=read(path)
    if status in (401,403,404):
        print('READ_DENIED:',label,status,flush=True)
        return
    if allow_empty and status==200 and d.get('success') and d.get('result')==[]:
        print('READ_EMPTY:',label,flush=True)
        return
    raise AssertionError('Unexpected read access or response: '+label+' '+str(status))
require_denied('zones?name=alertasapd.com.ar','zone inventory',True)
require_denied('zones/'+zone,'specific zone')
require_denied('zones/'+zone+'/dns_records?per_page=5','DNS record inventory',True)
require_denied('accounts/'+account+'/workers/scripts','Workers inventory',True)
require_denied('accounts/'+account+'/workers/scripts/ancient-wildflower-cd37','known Worker')
print('Scope negative read checks: PASS (no write-permission probe)',flush=True)
