"""엑셀 그림이 모두 네모칸(합친 칸) 안에 있는지 검사:  python3 tests/check_pics.py 파일.xlsx [증빙 예시 그림 저장 경로]"""
import io, sys, openpyxl
from PIL import Image
wb = openpyxl.load_workbook(sys.argv[1]); n = 0; screen = None
for ws in wb:
    for im in ws._images:
        a = im.anchor; f, t = a._from, a.to       # to가 없으면(oneCellAnchor) 여기서 실패
        box = [m for m in ws.merged_cells.ranges if m.min_col <= f.col + 1 <= m.max_col and m.min_row <= f.row + 1 <= m.max_row]
        assert box, (ws.title, "칸 밖에서 시작")
        m = box[0]
        inside = lambda i, off, last: i + 1 <= last or (i == last and off == 0)
        assert inside(t.col, t.colOff, m.max_col) and inside(t.row, t.rowOff, m.max_row), (ws.title, str(m), t.col, t.row)
        # 엑셀(맑은 고딕 10, 숫자 너비 7px) 기준 가로세로 비율이 원본과 5% 안
        cw = lambda c: int((256 * ws.column_dimensions[openpyxl.utils.get_column_letter(c + 1)].width + 18) / 256 * 7)
        rh = lambda r: round(ws.row_dimensions[r + 1].height * 96 / 72)
        w = sum(cw(c) for c in range(f.col, t.col)) + (t.colOff - f.colOff) / 9525
        h = sum(rh(r) for r in range(f.row, t.row)) + (t.rowOff - f.rowOff) / 9525
        data = im._data(); pic = Image.open(io.BytesIO(data))
        assert abs(w / h / (pic.width / pic.height) - 1) < .05, (ws.title, w, h, pic.size)
        n += 1
        if ws.title.startswith("1.") and m.min_row == 25:
            screen = pic.size
            if len(sys.argv) > 2: open(sys.argv[2], "wb").write(data)
print("OK", n, "screen=" + ("%dx%d" % screen if screen else "-"))
