(() => {
  const panel = document.querySelector('.visitors');
  const {points, snapshot} = JSON.parse(document.getElementById('visitor-data').textContent);
  const map = panel.querySelector('.visitor-map svg');
  const tip = panel.querySelector('.map-tip');
  const list = panel.querySelector('ol');
  const notice = panel.querySelector('.visitor-notice');
  let stats = snapshot;

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let inView = false;
  let rippleTimer;

  function rippleRound() {
    const dots = Array.from(map.querySelectorAll('.top-ten'));
    const count = Math.min(dots.length, Math.random() < .5 ? 2 : 3);
    for (let i = 0; i < count; i++) {
      const [dot] = dots.splice(Math.floor(Math.random() * dots.length), 1);
      const ring = dot.cloneNode(false);
      ring.setAttribute('class', 'visitor-ripple');
      ring.style.setProperty('--spread', 1 + 20 / dot.r.baseVal.value);
      ring.style.animationDelay = i * (260 + Math.random() * 100) + 'ms';
      ring.addEventListener('animationend', () => ring.remove(), {once:true});
      map.prepend(ring);
    }
    rippleTimer = setTimeout(rippleRound, 2850 + Math.random() * 650);
  }

  function syncRipples() {
    clearTimeout(rippleTimer);
    map.querySelectorAll('.visitor-ripple').forEach(ring => ring.remove());
    if (inView && !document.hidden && !reducedMotion.matches) rippleRound();
  }

  function render() {
    const zh = document.documentElement.lang === 'zh';
    const names = new Intl.DisplayNames(zh ? 'zh-Hans' : 'en', {type:'region', style:zh ? 'short' : 'long'});
    const regionNames = zh
      ? {TW:'中国台湾', HK:'中国香港', MO:'中国澳门'}
      : {TW:'Taiwan, China', HK:'Hong Kong, China', MO:'Macao, China'};
    const origins = Object.entries(stats.origins).sort((a,b) => b[1] - a[1]);
    const total = stats.visitors.toLocaleString('en');
    panel.querySelector('.visitor-total').textContent = zh
      ? total + ' 位访客 · ' + origins.length + ' 个国家和地区'
      : total + ' visitors · ' + origins.length + ' countries and regions';
    map.replaceChildren();
    list.replaceChildren();
    tip.hidden = true;

    for (const [index, [code, count]] of origins.entries()) {
      const place = regionNames[code] ?? names.of(code);
      const n = count.toLocaleString('en');
      const pct = 100 * count / stats.visitors;
      const share = pct < .05 ? '<0.1%' : pct.toFixed(1) + '%';
      const row = document.createElement('li');
      const topTen = index < 10;
      if (topTen) row.classList.add('top-ten');
      for (const [cls, value] of [['place',place],['count',n],['share',share],['bar','']]) {
        const cell = document.createElement('span');
        cell.className = 'source-' + cls;
        cell.textContent = value;
        row.append(cell);
      }
      row.lastChild.style.width = 'calc((100% - 20px) * ' + pct/100 + ')';
      list.append(row);
      if (!points[code]) continue;
      const [x,y] = points[code];
      const dot = document.createElementNS('http://www.w3.org/2000/svg','circle');
      dot.setAttribute('cx',x);
      dot.setAttribute('cy',y);
      dot.setAttribute('r',3 + Math.log2(count+1) * 1.08);
      // SVG paints later siblings on top. Keep the ranked list in its original order.
      if (topTen) {
        dot.classList.add('top-ten');
        map.append(dot);
      } else {
        map.prepend(dot);
      }

      function highlight() {
        row.classList.add('active');
        dot.classList.add('active');
        tip.textContent = place + ' · ' + n + ' (' + share + ')';
        tip.hidden = false;
        const pad = tip.offsetWidth/2;
        tip.style.left = Math.max(pad,Math.min(map.clientWidth-pad,x/680*map.clientWidth)) + 'px';
        tip.style.top = (y/346*map.clientHeight - 12) + 'px';
      }
      function clear() {
        row.classList.remove('active');
        dot.classList.remove('active');
        tip.hidden = true;
      }
      for (const item of [row,dot]) {
        item.addEventListener('pointerenter',highlight);
        item.addEventListener('pointerleave',clear);
      }
    }
    syncRipples();
  }

  const interval = 5 * 60 * 1000;
  let lastCheck = 0;
  async function refresh() {
    if (document.hidden || Date.now() - lastCheck < interval) return;
    lastCheck = Date.now();
    const urls = [
      'https://raw.githubusercontent.com/cuiqinyu/cuiqinyu.github.io/visitor-stats/visitors.json?t=' + Math.floor(lastCheck/interval),
      'https://api.github.com/repos/cuiqinyu/cuiqinyu.github.io/contents/visitors.json?ref=visitor-stats'
    ];
    for (const url of urls) {
      try {
        const res = await fetch(url,{signal:AbortSignal.timeout(9000),referrerPolicy:'no-referrer'});
        if (!res.ok) continue;
        const body = await res.json();
        const data = body.encoding === 'base64' ? JSON.parse(atob(body.content)) : body;
        const rows = Object.entries(data.origins);
        if (!Number.isSafeInteger(data.views) || data.views < data.visitors) continue;
        if (!rows.length || !rows.every(([code,n]) => /^[A-Z]{2}$/.test(code) && Number.isSafeInteger(n) && n>0)
          || rows.reduce((sum,[,n]) => sum+n,0) !== data.visitors || data.views < stats.views) continue;
        const changed = data.visitors !== stats.visitors || rows.some(([key,n]) => stats.origins[key] !== n);
        stats = data;
        if (changed) render();
        notice.hidden = true;
        return;
      } catch { /* Keep the last complete snapshot if a data host is unavailable. */ }
    }
    notice.hidden = false;
  }
  render();
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    syncRipples();
  }).observe(map);
  reducedMotion.addEventListener('change', syncRipples);
  document.addEventListener('visibilitychange', syncRipples);
  new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  refresh();
  setInterval(refresh,interval);
  document.addEventListener('visibilitychange',refresh);
})();
