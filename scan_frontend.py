import pathlib,re,sys,json,base64,hashlib
root=pathlib.Path(sys.argv[1])
files=sorted(p for p in root.rglob('*') if p.is_file())
assert len(files)==150, 'Unexpected static package count'
manifest='\n'.join(sorted(str(p.relative_to(root)) for p in files))
assert hashlib.sha256(manifest.encode()).hexdigest()=='0d6acf8f7929098083c368a5b1527f7b6d18f62f41dfa52de6fa3dab0cfec5eb', 'Manifest differs'
# High-signal rules, never output matched values.
patterns={
 'private-key':r'-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----',
 'github-token':r'\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{50,})\b',
 'supabase-secret':r'\bsb_secret_[A-Za-z0-9_-]{16,}\b',
 'stripe-secret':r'\b(?:sk_live|rk_live)_[A-Za-z0-9]{16,}\b',
 'telegram-token':r'\b[0-9]{8,12}:[A-Za-z0-9_-]{32,50}\b',
 'aws-access-key':r'\b(?:AKIA|ASIA)[A-Z0-9]{16}\b',
 'database-password-url':r'postgres(?:ql)?://[^/\s:@]+:[^/\s@]{5,}@[^/\s]+',
 'secret-assignment':r'''(?ix)(?:service[_-]?role[_-]?key|cloudflare[_-]?api[_-]?token|whatsapp[_-]?access[_-]?token|mercadopago[_-]?access[_-]?token|telegram[_-]?bot[_-]?token|client[_-]?secret|api[_-]?secret|resend[_-]?api[_-]?key)\s*["']?\s*[:=]\s*["'][A-Za-z0-9_./+=-]{20,}["']''',
 'meta-access-token':r'\bEAA[A-Za-z0-9]{70,}\b',
}
findings=set(); public_jwts=0; text_files=0; binary_files=0
for p in files:
    rel=str(p.relative_to(root))
    if any(x.startswith('.') for x in p.relative_to(root).parts) or p.suffix.lower() in {'.sql','.toml','.yml','.yaml','.env','.map','.pem','.key','.sqlite','.db','.zip'} or p.name.startswith('worker'):
        findings.add((rel,'forbidden-path'))
    try: s=p.read_text(encoding='utf-8')
    except UnicodeDecodeError: binary_files+=1; continue
    text_files+=1
    for rule,pattern in patterns.items():
        if re.search(pattern,s): findings.add((rel,rule))
    for m in re.finditer(r'\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b',s):
        try:
            payload=m.group().split('.')[1]
            data=json.loads(base64.urlsafe_b64decode(payload+'='*(-len(payload)%4)))
            if data.get('role')=='anon': public_jwts+=1
            else: findings.add((rel,'non-anon-or-unknown-jwt'))
        except Exception: findings.add((rel,'unclassified-jwt'))
print('Scanned static files:',len(files))
print('Text files:',text_files,'Binary files (path check only):',binary_files)
print('Public anon JWT matches:',public_jwts)
print('Credential or path rule findings:',len(findings))
for p,rule in sorted(findings): print('REVIEW:',p,rule)
if findings: sys.exit('Security gate blocked deployment')
print('Heuristic credential and path gate: PASS')
