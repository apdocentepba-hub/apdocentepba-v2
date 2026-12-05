import os,json,urllib.request,urllib.error
token=os.environ['CLOUDFLARE_API_TOKEN'].strip()
account=os.environ['CLOUDFLARE_ACCOUNT_ID'].strip()
assert token and account,'Missing dedicated Pages secret or account'
base='https://api.cloudflare.com/client/v4/'
def read(path):
    req=urllib.request.Request(base+path,headers={'Authorization':'Bearer '+token})
    try:
        with urllib.request.urlopen(req,timeout=15) as res:return res.status,json.load(res)
    except urllib.error.HTTPError as e:return e.code,{}
status,d=read('user/tokens/verify')
assert status==200 and d.get('success') and d['result']['status']=='active'
print('DEDICATED_TOKEN_ACTIVE: PASS')
for path,label in [('zones?name=alertasapd.com.ar','zone inventory'),('accounts/'+account+'/workers/scripts','Workers inventory')]:
    status,d=read(path)
    assert status in (401,403), 'Unexpected permission or response: '+label+' '+str(status)
    print('READ_DENIED: '+label+' '+str(status))
print('Scope negative read checks: PASS (not a write-permission probe)')
