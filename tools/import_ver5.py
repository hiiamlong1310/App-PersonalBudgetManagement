#!/usr/bin/env python3
"""Đọc Personal_Budget_Management_Ver5.xlsx (chỉ các ô nhập, theo Phụ lục C) và ghi CSV/JSON vào bản clone `finance-data`.

Dùng:  python tools/import_ver5.py <Ver5.xlsx> <thư-mục-finance-data>
Script KHÔNG chứa số liệu cá nhân. Không chạy trên repo `finance-app` (public).
"""
import csv, datetime as dt, io, json, os, re, sys, warnings
from collections import defaultdict

warnings.filterwarnings('ignore')
import openpyxl  # noqa: E402

BOM = '﻿'


def iso(d):
    if isinstance(d, dt.datetime):
        return d.date().isoformat()
    if isinstance(d, dt.date):
        return d.isoformat()
    raise ValueError(f'ngày không hợp lệ: {d!r}')


def period_label_to_key(s):
    m = re.match(r'Kỳ\s+(\d{1,2})/(\d{4})', str(s))
    if not m:
        raise ValueError(f'nhãn kỳ không hợp lệ: {s!r}')
    return f'{m.group(2)}-{int(m.group(1)):02d}'


def period_of(d):
    x = dt.date.fromisoformat(d) - dt.timedelta(days=24)
    return f'{x.year}-{x.month:02d}'


def write_csv(path, header, rows):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator='\n')
    w.writerow(header)
    w.writerows(rows)
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write(BOM + buf.getvalue())


def write_json(path, obj):
    os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write(json.dumps(obj, ensure_ascii=False, indent=2) + '\n')


def num(v):
    if v is None or v == '':
        return 0
    return int(v) if float(v) == int(float(v)) else float(v)


def main(src, out):
    wb = openpyxl.load_workbook(src, data_only=True)
    now = dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')

    # --- Hướng dẫn: danh mục -------------------------------------------------
    ws = wb['Hướng dẫn']
    cats = []
    for i, r in enumerate(range(14, 30), start=1):
        name, group, flow = ws.cell(r, 2).value, ws.cell(r, 3).value, ws.cell(r, 4).value
        color = '#' + str(ws.cell(r, 5).fill.fgColor.rgb)[-6:]
        note = ws.cell(r, 6).value or ''
        cats.append([i, name, group, 'in' if flow == 'Tiền vào' else 'out', color, note])
    assert len(cats) == 16 and all(c[1] for c in cats), 'Hướng dẫn B14:F29 không đủ 16 danh mục'
    write_csv(f'{out}/categories.csv', ['order', 'name', 'group', 'flow', 'color', 'note'], cats)

    # --- Nhật ký: giao dịch --------------------------------------------------
    ws = wb['Nhật ký']
    txs = []
    for r in range(5, 3005):
        d = ws.cell(r, 1).value
        if d is None:
            break
        txs.append((iso(d), ws.cell(r, 2).value, num(ws.cell(r, 3).value), ws.cell(r, 4).value or ''))
    names = {c[1] for c in cats}
    bad = {t[1] for t in txs if t[1] not in names}
    assert not bad, f'danh mục lạ trong Nhật ký: {bad}'
    byp = defaultdict(list)
    for n, (d, c, a, note) in enumerate(txs, start=1):
        byp[period_of(d)].append([f'imp{n:05d}', d, c, a, note, now, now])
    for p, rows in byp.items():
        write_csv(f'{out}/transactions/{p}.csv', ['id', 'date', 'category', 'amount', 'note', 'created_at', 'updated_at'], rows)

    # --- Tiền đang có ----------------------------------------------------------
    cash = [[ws.cell(r, 8).value, num(ws.cell(r, 9).value), now] for r in (5, 6, 7)]
    write_csv(f'{out}/cash.csv', ['account', 'amount', 'updated_at'], cash)

    # --- Ngân sách -------------------------------------------------------------
    ws = wb['Ngân sách']
    periods = [period_label_to_key(ws.cell(4, c).value) for c in range(2, 14)]
    items = {}  # hàng -> tên khoản
    for r in [7, 8, 9, 12, 13, 16, 17, 18, 19, 20, 21, 22, 25]:
        items[r] = ws.cell(r, 1).value
    items[29] = 'Mục tiêu tiết kiệm'
    cat_names = {c[1] for c in cats}
    for r, n in items.items():
        if r != 29:
            assert n in cat_names, f'hàng {r} "{n}" không khớp danh mục'
    brows = []
    for ci, p in enumerate(periods):
        for r, n in items.items():
            brows.append([p, n, num(ws.cell(r, 2 + ci).value)])
    write_csv(f'{out}/budgets.csv', ['period', 'item', 'amount'], brows)

    notes = []
    for r in range(6, 38):
        n, note = ws.cell(r, 1).value, ws.cell(r, 15).value
        if n and note:
            notes.append([n, note])
    write_csv(f'{out}/budget_notes.csv', ['item', 'note'], notes)

    closings = []
    for ci, p in enumerate(periods):
        v = ws.cell(37, 2 + ci).value
        if v not in (None, ''):
            closings.append([p, num(v)])
    write_csv(f'{out}/closings.csv', ['period', 'actual_balance'], closings)

    opening = num(ws.cell(6, 2).value)
    goal = num(ws.cell(40, 2).value)
    write_json(f'{out}/settings.json', {
        'first_period': periods[0], 'opening_balance': opening, 'yearly_goal': goal, 'pay_day': 25, 'schema_version': 1,
    })

    # --- Lịch ------------------------------------------------------------------
    ws = wb['Lịch']
    cal = []
    for r in range(5, 370):
        d = ws.cell(r, 1).value
        if d is None:
            continue
        hh, xe, bb = (1 if ws.cell(r, c).value == 1 else 0 for c in (4, 5, 6))
        ev = ws.cell(r, 7).value or ''
        if hh or xe or bb or ev:
            cal.append([iso(d), hh, xe, bb, ev])
    write_csv(f'{out}/calendar.csv', ['date', 'hen_ho', 'xe', 'ban_be', 'event'], cal)

    # --- Lưu trữ Kỳ 10 -----------------------------------------------------------
    ws = wb['Lưu trữ Kỳ 10-2026']
    arch = []
    for r in range(5, 400):
        d = ws.cell(r, 1).value
        if d is None:
            break
        arch.append([iso(d), ws.cell(r, 2).value, ws.cell(r, 3).value or '', num(ws.cell(r, 4).value),
                     ws.cell(r, 5).value or '', ws.cell(r, 6).value or '', ws.cell(r, 7).value or ''])
    write_csv(f'{out}/archive/2026-10.csv', ['date', 'category', 'description', 'amount', 'payment', 'note', 'group'], arch)
    summ = [{'label': ws.cell(r, 9).value, 'amount': num(ws.cell(r, 10).value)} for r in range(5, 14)]
    write_json(f'{out}/archive/2026-10-summary.json', {'period': '2026-10', 'items': summ})

    with open(f'{out}/README.md', 'w', encoding='utf-8', newline='') as f:
        f.write(README)

    print('Giao dịch:', len(txs), {p: len(r) for p, r in sorted(byp.items())})
    print('Lưu trữ Kỳ 10:', len(arch), 'dòng | Lịch:', len(cal), 'ngày | Ngân sách:', len(brows), 'dòng | Chốt kỳ:', len(closings))
    tot = defaultdict(int)
    for _, c, a, _ in txs:
        tot[c] += a
    for k, v in tot.items():
        print(f'  {k}: {v:,}')


README = """# finance-data

Dữ liệu sổ tài chính cá nhân (repo PRIVATE). Mở được bằng Excel (UTF-8 có BOM). Mỗi lần lưu trên web = 1 commit.

| File | Cột |
|---|---|
| `transactions/YYYY-MM.csv` | `id,date,category,amount,note,created_at,updated_at` — mỗi kỳ lương (25 → 24) một file |
| `categories.csv` | `order,name,group,flow,color,note` |
| `budgets.csv` | `period,item,amount` (dạng dài) |
| `budget_notes.csv` | `item,note` |
| `calendar.csv` | `date,hen_ho,xe,ban_be,event` |
| `closings.csv` | `period,actual_balance` |
| `cash.csv` | `account,amount,updated_at` |
| `settings.json` | `first_period, opening_balance, yearly_goal, pay_day, schema_version` |
| `archive/` | Kỳ 10/2026 (danh mục cũ của Ver4), chỉ để tra cứu |

Backup: dùng "Download ZIP" của GitHub hoặc `git clone`.
"""

if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
