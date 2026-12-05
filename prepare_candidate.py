import pathlib,hashlib,json,sys
root=pathlib.Path(sys.argv[1]); files=sorted(p for p in root.rglob('*') if p.is_file())
assert len(files)==150
# Keep application bytes unchanged. Production candidate deliberately has no
# laboratory-only noindex, form or connect-src restriction.
assert not (root/'_headers').exists()
headers='/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n'
(root/'_headers').write_text(headers,encoding='utf-8')
manifest={str(p.relative_to(root)):hashlib.sha256(p.read_bytes()).hexdigest() for p in root.rglob('*') if p.is_file()}
assert len(manifest)==151
assert all(not x.startswith(('.github/','worker','docs/')) for x in manifest)
print('Production candidate files:',len(manifest))
print('Candidate manifest SHA256:',hashlib.sha256(json.dumps(manifest,sort_keys=True).encode()).hexdigest())
print('Production header policy: PASS')
print('Candidate built locally only; not published')
