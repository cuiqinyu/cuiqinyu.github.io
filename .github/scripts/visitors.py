"""Read the public summary pages, never the counting image. Publish only aggregate counts."""
import json
import re
import sys
import time
from html import unescape
from pathlib import Path
from urllib.request import Request, urlopen

def read(page):
    url = f'https://s01.flagcounter.com/{page}/nw1j/'
    request = Request(url, headers={'User-Agent': 'cuiqinyu.github.io visitor statistics/1.0'})
    with urlopen(request, timeout=20) as response:
        return response.read().decode('utf-8', errors='replace')

def collect():
    html = read('countries')
    total = int(re.search(r'Countries\s+1\s*-\s*\d+\s+of\s+(\d+)', html, re.I)[1])
    origins = {}
    for row in re.split(r'<tr\b', html, flags=re.I):
        code = re.search(r'/detail30/([a-z]{2})/nw1j', row, re.I)
        if not code:
            continue
        cells = re.split(r'<td\b[^>]*>', row[:code.start()], flags=re.I)
        count = re.sub('<[^>]+>', '', cells[-2]).strip()
        origins[code[1].upper()] = int(count.replace(',', ''))
    summary = unescape(re.sub('<[^>]+>', ' ', read('more30')))
    totals = re.search(r'viewed\s+([\d,]+)\s+times by\s+([\d,]+)\s+visitors', summary, re.I)
    views, visitors = (int(value.replace(',', '')) for value in totals.groups())
    if not (len(origins) == total and 0 < sum(origins.values()) == visitors <= views):
        raise ValueError('Incomplete country data or inconsistent totals')
    return dict(views=views, visitors=visitors, origins=origins)

if __name__ == '__main__':
    target = Path(sys.argv[1])
    for attempt in range(3):
        try:
            stats = collect()
            if target.exists() and stats['views'] < json.loads(target.read_text())['views']:
                raise ValueError('Outdated response')
            break
        except Exception:
            if attempt == 2:
                raise
            time.sleep(8)
    target.write_text(json.dumps(stats, sort_keys=True) + '\n', encoding='utf-8')
    print(stats['views'], 'views;', stats['visitors'], 'visitors;', len(stats['origins']), 'origins')
