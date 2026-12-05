import pathlib,subprocess,re,sys,collections
root=pathlib.Path(sys.argv[1]); paths=subprocess.check_output(['git','-C',str(root),'ls-files','-z']).decode().split('\0')
rules={'legacy_pages':re.compile(r'apdocentepba-hub\.github\.io',re.I),'repo_raw':re.compile(r'(?:raw\.githubusercontent\.com|cdn\.jsdelivr\.net/gh)/apdocentepba-hub/apdocentepba-v2',re.I),'pages_deploy':re.compile(r'actions/(?:deploy-pages|configure-pages|upload-pages-artifact)|peaceiris/actions-gh-pages|gh-pages',re.I)}
counts=collections.Counter()
for rel in paths:
    if not rel:continue
    p=root/rel
    if not p.is_file() or p.stat().st_size>10_000_000:continue
    try:s=p.read_text(encoding='utf-8')
    except UnicodeError:continue
    scope='workflow' if rel.startswith('.github/workflows/') else 'documentation' if p.suffix.lower() in ('.md','.txt') or rel.startswith(('docs/','reports/','audit/')) else 'runtime_or_other'
    for name,rx in rules.items():
        hits=[i for i,line in enumerate(s.splitlines(),1) if rx.search(line)]
        if hits:
            counts[(scope,name)]+=1
            if scope!='documentation':
                print('REFERENCE',scope,name,rel,'lines',','.join(map(str,hits[:20])))
print('SUMMARY',sorted(counts.items()))
print('Tracked paths scanned:',len(paths)-1)
print('LEGACY_DEPENDENCY_SCAN_COMPLETE (classification required)')
