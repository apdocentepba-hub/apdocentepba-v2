import urllib.request,urllib.error,json,os,sys,urllib.parse
from release import verify,project_guard,backend
from pathlib import Path
repo='https://api.github.com/repos/apdocentepba-hub/apdocentepba-v2'
req=urllib.request.Request(repo,headers={'Authorization':'Bearer '+os.environ['GH_TOKEN'],'User-Agent':'APD-release-audit'})
with urllib.request.urlopen(req,timeout=15) as r:d=json.load(r)
assert d['has_pages']==False and d['private']==False
print('GITHUB_PAGES_DISABLED: PASS')
p=project_guard()
print('Cloudflare active canonical deployment: PASS')
verify(Path(sys.argv[1]),('alertasapd.com.ar','www.alertasapd.com.ar'),False)
backend()
print('INDEPENDENT_HOSTING_VERIFIED')
