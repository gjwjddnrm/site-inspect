"""무료 호스팅(Cloudflare Pages 등)에 올릴 폴더 만들기: python3 make_web.py → web/ 폴더와 site-inspect-web.zip
올라가는 것은 프로그램 파일 5개 + 보안 헤더(_headers)뿐. 현장 자료는 휴대폰/PC 안에만 있고 여기 들어가지 않음."""
import pathlib, re, shutil, zipfile

ROOT = pathlib.Path(__file__).resolve().parent
FILES = ["index.html", "app.js", "sec.js", "ai-core.js", "ai.js"]
out = ROOT / "web"
shutil.rmtree(out, ignore_errors=True)
out.mkdir()
for f in FILES:
    shutil.copy2(ROOT / f, out / f)
csp = re.search(r'Content-Security-Policy" content="([^"]*)"', (ROOT / "index.html").read_text(encoding="utf-8")).group(1)
csp += "; frame-ancestors 'none'"          # 메타 태그로는 못 거는 항목은 헤더로
(out / "_headers").write_text(
    "/*\n"
    f"  Content-Security-Policy: {csp}\n"
    "  X-Content-Type-Options: nosniff\n"
    "  X-Frame-Options: DENY\n"
    "  Referrer-Policy: no-referrer\n"
    "  Permissions-Policy: geolocation=(), microphone=(), camera=(self)\n"
    "  Cache-Control: no-cache\n", encoding="utf-8")
z = ROOT / "site-inspect-web.zip"
with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED) as zf:
    for p in sorted(out.iterdir()):
        zf.write(p, p.name)
print(f"web/ 폴더와 {z.name} 를 만들었습니다: {', '.join(p.name for p in sorted(out.iterdir()))}")
