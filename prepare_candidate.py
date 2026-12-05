import pathlib,sys
root=pathlib.Path(sys.argv[1])
assert len([p for p in root.rglob('*') if p.is_file()])==150
assert not (root/'_headers').exists()
headers="""/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
https://:project.pages.dev/*
  X-Robots-Tag: noindex, nofollow, noarchive
  Content-Security-Policy: connect-src 'self'; form-action 'none'; frame-ancestors 'none'
https://:version.:project.pages.dev/*
  X-Robots-Tag: noindex, nofollow, noarchive
  Content-Security-Policy: connect-src 'self'; form-action 'none'; frame-ancestors 'none'
"""
(root/'_headers').write_text(headers)
print('Candidate configuration: PASS (temporary hosts isolated)')
