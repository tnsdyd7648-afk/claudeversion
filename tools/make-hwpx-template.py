#!/usr/bin/env python3
"""hwpx-template.js 만들기 (v3.29.0 상담일지 hwpx 내려받기).

한글(Hancom Office Hangul)로 저장한 빈 문서 Skeleton.hwpx의 XML 파일을 그대로 꺼내
hwpx-template.js에 문자열로 넣는다. Skeleton.hwpx는 python-hwpx 7.2.1
(Apache-2.0, Copyright 2025-2026 airmang, https://github.com/airmang/python-hwpx)의
hwpx/data/Skeleton.hwpx다.

  pip download python-hwpx==7.2.1 --no-deps
  python3 -I tools/make-hwpx-template.py <whl 또는 Skeleton.hwpx 경로>
"""
import io, json, sys, zipfile

src = sys.argv[1]
z = zipfile.ZipFile(src)
if src.endswith('.whl'):
    z = zipfile.ZipFile(io.BytesIO(z.read('hwpx/data/Skeleton.hwpx')))
names = ['version.xml', 'settings.xml', 'META-INF/container.xml', 'META-INF/container.rdf',
         'META-INF/manifest.xml', 'Contents/content.hpf', 'Contents/header.xml', 'Contents/section0.xml']
parts = {n: z.read(n).decode('utf-8') for n in names}
out = ['// 자동 생성 파일: tools/make-hwpx-template.py가 만듦. 손으로 고치지 말 것.',
       '// 한글로 저장한 빈 문서(Skeleton.hwpx)의 XML. 출처: python-hwpx 7.2.1 hwpx/data/Skeleton.hwpx',
       '// (Apache License 2.0, Copyright 2025-2026 airmang, https://github.com/airmang/python-hwpx)',
       '(function(g){',
       "'use strict';",
       'const T=' + json.dumps(parts, ensure_ascii=False, indent=0) + ';',
       "if(typeof module!=='undefined'&&module.exports)module.exports=T;else g.HwpxTemplate=T;",
       "})(typeof window!=='undefined'?window:globalThis);", '']
open('hwpx-template.js', 'w', encoding='utf-8').write('\n'.join(out))
print('hwpx-template.js', sum(len(v) for v in parts.values()), 'chars')
