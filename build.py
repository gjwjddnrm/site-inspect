#!/usr/bin/env python3
"""index.html의 <script integrity="..."> 지문(SHA-384)을 다시 계산합니다.
sec.js·app.js·ai.js·ai-core.js 를 고친 뒤에는 꼭 실행하세요:  python build.py
지문이 맞지 않는 스크립트는 브라우저가 실행하지 않습니다(바꿔치기 방지)."""
import base64, hashlib, pathlib, re, sys
root = pathlib.Path(__file__).resolve().parent
PAGES = ['index.html']
def sri(m):
    src = m.group(1).split('?')[0]
    f = (html.parent / src).resolve()
    if root not in f.parents: sys.exit(f'잘못된 경로: {src}')
    d = base64.b64encode(hashlib.sha384(f.read_bytes()).digest()).decode()
    print(f'{src}: sha384-{d[:16]}…')
    v = hashlib.sha256(f.read_bytes()).hexdigest()[:10]  # 내용이 바뀌면 주소도 바뀜 → 예전 캐시와 섞이지 않음
    return f'<script src="{src}?v={v}" integrity="sha384-{d}" crossorigin="anonymous"></script>'
# 화면과 AI 중계 서버를 다른 주소에 둘 때만:  python build.py --ai-origin https://서버주소
AI_ORIGIN = None
if '--ai-origin' in sys.argv:
    i = sys.argv.index('--ai-origin')
    AI_ORIGIN = sys.argv[i + 1] if i + 1 < len(sys.argv) else ''
    if AI_ORIGIN != 'none' and not re.fullmatch(r'https://[a-z0-9.-]+(:\d{1,5})?', AI_ORIGIN, re.I):
        sys.exit('--ai-origin 은 https://주소 모양이어야 합니다 (되돌리려면 --ai-origin none)')
for page in PAGES:
    html = root / page
    s = html.read_text(encoding='utf-8')
    if AI_ORIGIN is not None:
        s = re.sub(r"connect-src [^;]*;", "connect-src 'self';" if AI_ORIGIN == 'none' else f"connect-src 'self' {AI_ORIGIN};", s, count=1)
        print('CSP connect-src:', 'self' if AI_ORIGIN == 'none' else f'self + {AI_ORIGIN}')
    s2, n = re.subn(r'<script src="([^"]+)" integrity="[^"]*" crossorigin="anonymous"></script>', sri, s)
    if re.search(r'<script(?![^>]*\bsrc=)', s2): sys.exit(f'{page}: 인라인 스크립트가 있습니다 (CSP 위반)')
    if re.search(r'\son[a-z]+\s*=\s*["\']', s2): sys.exit(f'{page}: 인라인 이벤트 속성이 있습니다 (CSP 위반)')
    for js in ['sec.js', 'app.js', 'ai.js', 'ai-core.js']:
        if re.search(r'innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function', (root / js).read_text(encoding='utf-8')):
            sys.exit(f'{js}: HTML 문자열 삽입·eval 사용 금지 (글자는 textContent로만)')
    html.write_text(s2, encoding='utf-8')
    print(f'{page}: {n}개 스크립트 지문 갱신')
