"""itch.io・ふりーむ! などに上げるZIPを作る（遊ぶのに必要なファイルだけ）。
使い方：python tools/make_dist_zip.py <出力先のZIP>
ZIPの一番上に index.html が来る（itch.io の「HTMLとして遊ぶ」の条件）。
"""
import pathlib, sys, zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
INCLUDE = ['index.html', 'style.css', 'src', 'vendor', 'assets', 'LICENSES.md', 'PRIVACY.md']
SKIP_SUFFIX = {'.map'}

out = pathlib.Path(sys.argv[1]).resolve()
out.parent.mkdir(parents=True, exist_ok=True)
n = 0
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for name in INCLUDE:
        p = ROOT / name
        files = [p] if p.is_file() else sorted(q for q in p.rglob('*') if q.is_file())
        for f in files:
            if f.suffix in SKIP_SUFFIX or f.name.startswith('.'):
                continue
            z.write(f, f.relative_to(ROOT).as_posix()); n += 1
print(f'{n} files -> {out} ({out.stat().st_size // 1024} KB)')
