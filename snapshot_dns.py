import os,sys,json,urllib.request,urllib.parse,subprocess,base64,hashlib,datetime,tempfile,pathlib
token=os.environ['CF_TOKEN']; account=os.environ['CF_ACCOUNT']
def get(route):
    req=urllib.request.Request('https://api.cloudflare.com/client/v4/'+route,headers={'Authorization':'Bearer '+token,'Accept':'application/json'})
    with urllib.request.urlopen(req,timeout=20) as res: d=json.load(res)
    assert d.get('success')
    return d
zones=get('zones?name=alertasapd.com.ar&per_page=10')['result']
zones=[z for z in zones if z['name']=='alertasapd.com.ar' and z['account']['id']==account]
assert len(zones)==1
zone=zones[0]
records=[]
for name in ['alertasapd.com.ar','www.alertasapd.com.ar']:
    d=get('zones/'+zone['id']+'/dns_records?'+urllib.parse.urlencode({'name':name,'per_page':100}))
    assert d.get('result_info',{}).get('total_pages',1)<=1
    records.extend(r for r in d['result'] if r['name']==name and r['type'] in ('A','AAAA','CNAME'))
assert len(records)>=2
assert any(r['name']=='alertasapd.com.ar' for r in records) and any(r['name']=='www.alertasapd.com.ar' for r in records)
payload={'schema':1,'captured_at_utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'zone':zone['name'],'zone_id':zone['id'],'scope':'apex and www A AAAA CNAME records only','records':records}
raw=json.dumps(payload,sort_keys=True,separators=(',',':')).encode()
with tempfile.TemporaryDirectory() as tmp:
    f=pathlib.Path(tmp)/'snapshot.json'; f.write_bytes(raw); out=pathlib.Path(tmp)/'snapshot.cms'
    subprocess.run(['openssl','cms','-encrypt','-binary','-aes256','-in',str(f),'-out',str(out),'-outform','DER','snapshot_recipient.pem'],check=True,capture_output=True)
    print('ENCRYPTED_SNAPSHOT:'+base64.b64encode(out.read_bytes()).decode())
print('SNAPSHOT_SHA256:'+hashlib.sha256(raw).hexdigest())
print('SNAPSHOT_RECORDS:'+str(len(records)))
