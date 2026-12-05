import pathlib,re,sys,collections,subprocess,math
root=pathlib.Path(sys.argv[1]); wf=sorted((root/'.github/workflows').glob('*'))
wf=[p for p in wf if p.suffix in ('.yaml','.yml')]
rules={
 'pages-deploy':r'actions/(?:deploy-pages|upload-pages-artifact|configure-pages)@|peaceiris/actions-gh-pages|github-pages-deploy-action',
 'anonymous-raw-own-repo':r'raw\.githubusercontent\.com/apdocentepba-hub/apdocentepba-v2/',
 'github-pages-host':r'apdocentepba-hub\.github\.io',
 'anonymous-git-own-repo':r'(?:git\s+clone|git\s+fetch).*https://github\.com/apdocentepba-hub/apdocentepba-v2(?:\.git)?',
 'own-repo-api':r'api\.github\.com/repos/apdocentepba-hub/apdocentepba-v2',
 'checkout-action':r'actions/checkout@',
 'schedule-definition':r'(?m)^\s+schedule\s*:',
 'worker-deploy-indicator':r'\bwrangler\s+deploy\b|/workers/scripts/[^ \n]+/(?:versions|deployments)',
 'external-caller-indicator':r'\bworkflow_dispatch\b|\brepository_dispatch\b',
}
hits=collections.defaultdict(list)
for p in wf:
 s=p.read_text(errors='replace')
 for key,pat in rules.items():
  if re.search(pat,s,re.I): hits[key].append(p.name)
print('Workflow definitions:',len(wf))
for key in rules:
 print('WORKFLOW CATEGORY:',key,len(hits[key]))
 if key in ('pages-deploy','anonymous-raw-own-repo','github-pages-host','anonymous-git-own-repo','schedule-definition','own-repo-api'):
  for name in hits[key]: print('REVIEW WORKFLOW:',key,name)
# Inspect static source dependencies and hardcoded legacy origin without outputting credentials.
paths=['worker-live/worker_hotfix.js','app_v2.js','auth_session_patch.js','index.html']
for path in paths:
 s=(root/path).read_text(errors='replace')
 print('SOURCE REVIEW:',path,'legacy-host references',len(re.findall(r'apdocentepba-hub\.github\.io',s,re.I)),'wildcard-CORS',len(re.findall(r'Access-Control-Allow-Origin["\x27]?\s*:\s*["\x27]\*',s,re.I)))
print('Inventory complete; static review only, no backend calls or writes')
