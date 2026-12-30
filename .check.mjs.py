import re, sys
html = open('index.html').read()
m = re.search(r'<script type="module">(.*?)</script>', html, re.S)
open('/tmp/bibleoteca_check.mjs','w').write(m.group(1))
print('extracted', len(m.group(1)), 'chars')
