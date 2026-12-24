(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const body = document.body;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

  // Fade in on arrival, fade out again when scrolled back below the screen
  const fades = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) e.target.classList.add('in');
    else if (e.boundingClientRect.top > innerHeight * .9) e.target.classList.remove('in');
  }), { rootMargin: '0px 0px -8%', threshold: 0 });
  $$('[data-in]').forEach(el => fades.observe(el));

  // Background tone and current link follow the section on the middle of the screen
  const links = $$('.nav a[href^="#"]');
  const middle = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    body.dataset.tone = e.target.dataset.tone;
    links.forEach(a => a.hash === '#' + e.target.id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
  }), { rootMargin: '-50% 0px -49.9%' });
  $$('[data-tone]:not(body)').forEach(s => middle.observe(s));

  // The faint ring of videos behind the name. It is copied from the video list below, so new uploads join by themselves.
  // Seen from inside the ring: covers near the edge of the screen are closer, so they are taller.
  const hello = $('.hello'), arc = $('.arc');
  const ring = $$('.rail img').map(i => { const c = i.cloneNode(); c.loading = 'eager'; c.fetchPriority = 'low'; arc.append(c); return c; });
  let R = 0, gapAngle = 1, turned = 0, seen = true, last = 0, frame = 0;
  const draw = () => {
    // Slowly one way, then slowly back: there and back takes 80 seconds
    const turnBy = -.62 * Math.sin(turned * Math.PI / 40), span = ring.length * gapAngle;
    ring.forEach((c, i) => {
      const t = ((i * gapAngle + turnBy) % span + span * 1.5) % span - span / 2, show = t > -1.2 && t < .5;
      c.style.visibility = show ? '' : 'hidden';
      if (show) c.style.transform = `translate3d(${(R * Math.sin(t)).toFixed(2)}px,0,${(R * (1 - Math.cos(t))).toFixed(2)}px) rotateY(${(-t).toFixed(4)}rad)`;
    });
  };
  const lay3d = () => {
    const w = hello.clientWidth, h = hello.clientHeight, tall = w < h, card = tall ? Math.min(w * .3, h * .17) : h * .27;
    R = tall ? w * .72 : w * .47;
    arc.style.perspective = (tall ? w * 1.5 : w * .85) + 'px';
    arc.style.setProperty('--w', card + 'px');
    gapAngle = card * 1.09 / R;
    draw();
  };
  const spin = now => { turned += Math.min(.05, (now - last) / 1000 || 0); last = now; draw(); frame = seen ? requestAnimationFrame(spin) : 0; };
  lay3d(); addEventListener('resize', lay3d);
  arc.classList.add('on');
  // The videos and the light behind the portrait rest while the first screen is out of view
  new IntersectionObserver(es => {
    seen = es[0].isIntersecting;
    hello.classList.toggle('away', !seen);
    if (seen && !frame && !still) { last = performance.now(); frame = requestAnimationFrame(spin); }
  }).observe(hello);

  // The title beside the big video: try every way to break it into lines and keep the one that fills the space best
  const headline = $('.hit-text h2'), words2 = headline.textContent.trim().split(/\s+/);
  const fit = () => {
    headline.textContent = words2.join(' '); headline.style.fontSize = '';
    const box = headline.parentNode, frameBox = $('.hit-frame');
    if (box.offsetTop > frameBox.offsetTop + frameBox.offsetHeight - 1) return; // phones: it sits under the video
    const W = box.clientWidth, go = $('.hit-go'), H = frameBox.offsetHeight - go.offsetHeight - parseFloat(getComputedStyle(go).marginTop);
    const probe = document.createElement('span'); probe.style.cssText = 'position:absolute;visibility:hidden;font-size:100px'; headline.append(probe);
    const wide = {}, width = (a, b) => wide[a + '-' + b] ??= (probe.textContent = words2.slice(a, b).join(' '), probe.offsetWidth);
    let best = null;
    const tryLines = (from, lines, widest) => {
      if (from === words2.length) {
        const size = Math.min(W / widest * 99, H / lines.length / .98, 190), fill = Math.min(1, size * widest / 100 / W);
        const short = Math.min(...lines.map(l => width(...l))) / widest; // a tiny word alone on a line looks lost
        const score = size * (fill > .9 ? 1 : fill * .5) * (.55 + .45 * short);
        if (!best || score > best.score) best = { score, size, lines };
        return;
      }
      if (lines.length < 5) for (let to = from + 1; to <= words2.length; to++) tryLines(to, [...lines, [from, to]], Math.max(widest, width(from, to)));
    };
    tryLines(0, [], 1);
    headline.style.fontSize = best.size.toFixed(1) + 'px';
    headline.replaceChildren(...best.lines.flatMap(([a, b]) => { const s = document.createElement('span'); s.textContent = words2.slice(a, b).join(' '); return [s, ' ']; }));
  };
  fit(); addEventListener('resize', fit); document.fonts?.ready.then(fit);

  // Photo wall: the slice under the pointer, or reached with the keyboard, opens
  const slices = $$('.works li');
  slices.forEach(li => ['pointerenter', 'focusin'].forEach(t => li.addEventListener(t, () => slices.forEach(s => s.classList.toggle('open', s === li)))));

  // Pointer: the glow drifts after it, glass lights up under it
  if (!still && matchMedia('(pointer: fine)').matches) {
    const glow = $('.glow');
    let tx = innerWidth / 2, ty = innerHeight * .4, x = tx, y = ty, running = false;
    const step = () => {
      x += (tx - x) * .07; y += (ty - y) * .07;
      glow.style.setProperty('--gx', x + 'px'); glow.style.setProperty('--gy', y + 'px');
      running = Math.abs(tx - x) + Math.abs(ty - y) > .5;
      if (running) requestAnimationFrame(step);
    };
    addEventListener('pointermove', e => {
      tx = e.clientX; ty = e.clientY;
      if (!running) { running = true; requestAnimationFrame(step); }
      const g = e.target.closest?.('.glass');
      if (g) {
        const r = g.getBoundingClientRect();
        g.style.setProperty('--x', e.clientX - r.left + 'px'); g.style.setProperty('--y', e.clientY - r.top + 'px');
      }
    }, { passive: true });
  }

  // Video rail
  const rail = $('.rail'), cards = $$('li', rail), tabs = $$('.tabs button').filter(b => { const any = cards.some(c => b.value === 'latest' || c.dataset.kind === b.value); b.hidden = !any; return any; }), pill = $('.tabs i');
  const shown = () => cards.filter(c => !c.hidden);
  const place = () => {
    const mid = rail.scrollLeft + rail.clientWidth / 2;
    shown().map(c => [c, (c.offsetLeft + c.offsetWidth / 2 - mid) / c.offsetWidth]).forEach(([c, n]) => {
      const d = clamp(n / 2, -1, 1);
      c.style.setProperty('--d', d.toFixed(3)); c.style.setProperty('--a', Math.abs(d).toFixed(3));
    });
  };
  const nearest = () => shown().reduce((a, b) => +b.style.getPropertyValue('--a') < +a.style.getPropertyValue('--a') ? b : a);
  const centre = (c, smooth = true) => rail.scrollTo({ left: c.offsetLeft + c.offsetWidth / 2 - rail.clientWidth / 2, behavior: smooth && !still ? 'smooth' : 'instant' });
  const mark = b => { pill.style.setProperty('--w', b.offsetWidth + 'px'); pill.style.setProperty('--l', b.offsetLeft + 'px'); };
  const pick = kind => {
    cards.forEach(c => { c.hidden = kind === 'latest' ? !('latest' in c.dataset) : c.dataset.kind !== kind; });
    const s = shown();
    if (s.length) centre(s[Math.min(2, s.length - 1)], false);
    place();
  };
  let queued = false;
  rail.addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; place(); }); } }, { passive: true });
  tabs.forEach(b => b.addEventListener('click', () => {
    tabs.forEach(t => t.setAttribute('aria-pressed', t === b));
    mark(b);
    b.scrollIntoView({ inline: 'center', block: 'nearest' });
    b.parentNode.classList.add('turning');
    setTimeout(() => b.parentNode.classList.remove('turning'), 600);
    rail.classList.add('swap');
    setTimeout(() => { pick(b.value); rail.classList.remove('swap'); }, still ? 0 : 280);
  }));
  const move = by => { const s = shown(), i = s.indexOf(nearest()); centre(s[(i + by + s.length) % s.length]); };
  $('.arrows .back').addEventListener('click', () => move(-1));
  $('.arrows .on').addEventListener('click', () => move(1));
  $('.tabs').hidden = false;
  $$('.arrows .round').forEach(b => { b.hidden = false; });
  const lay = () => { mark(tabs.find(t => t.getAttribute('aria-pressed') === 'true')); place(); };
  pick('latest'); lay();
  addEventListener('resize', lay);
  document.fonts?.ready.then(lay);
  // Drag with a mouse; touch already scrolls
  let from = null;
  rail.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0) from = [e.clientX, rail.scrollLeft]; });
  addEventListener('pointermove', e => {
    if (!from) return;
    const dx = e.clientX - from[0];
    if (Math.abs(dx) > 6) rail.classList.add('drag');
    if (rail.classList.contains('drag')) rail.scrollTo({ left: from[1] - dx, behavior: 'instant' });
  });
  rail.addEventListener('dragstart', e => e.preventDefault());
  const drop = () => {
    if (!from) return;
    from = null;
    if (rail.classList.contains('drag')) { centre(nearest()); setTimeout(() => rail.classList.remove('drag'), still ? 0 : 420); }
  };
  addEventListener('pointerup', drop);
  addEventListener('pointercancel', drop);

  // Scroll-linked: the closing words light up
  const vow = $('.vow'), words = $$('.vow span');
  const onScroll = () => {
    const v = vow.getBoundingClientRect(), p = clamp((innerHeight * .75 - v.top) / (v.height * .7), 0, 1);
    words.forEach((s, i) => s.classList.toggle('lit', p * words.length > i + .2));
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Dialogs
  $$('dialog').forEach(d => {
    $('.close', d).addEventListener('click', () => d.close());
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
  });
  const player = $('#player'), screen = $('.screen', player);
  document.addEventListener('click', e => {
    const a = e.target.closest('a[data-video]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    const tiktok = 'tiktok' in a.dataset, id = a.dataset.video, f = document.createElement('iframe');
    f.title = a.dataset.title;
    f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.src = tiktok ? `https://www.tiktok.com/player/v1/${id}?autoplay=1` : `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`;
    player.classList.toggle('wide', 'wide' in a.dataset);
    screen.replaceChildren(f);
    $('.bar p', player).textContent = a.dataset.title;
    const out = $('.out', player);
    out.href = a.href;
    out.textContent = `Open on ${tiktok ? 'TikTok' : 'YouTube'}`;
    player.showModal();
  });
  player.addEventListener('close', () => { if (!player.open) screen.replaceChildren(); });

  const viewer = $('#viewer'), big = $('img', viewer);
  let set = [], at = 0, name = '';
  const show = i => {
    at = (i + set.length) % set.length;
    big.classList.remove('new'); void big.offsetWidth; big.classList.add('new');
    big.src = set[at]; big.alt = `${name}, photo ${at + 1}`;
    $('.bar p', viewer).textContent = set.length > 1 ? `${name}, ${at + 1} of ${set.length}` : name;
    $('.turn', viewer).hidden = set.length < 2;
    new Image().src = set[(at + 1) % set.length];
  };
  $$('.shoot').forEach(b => b.addEventListener('click', () => { set = b.dataset.set.split(' '); name = $('b', b).textContent; show(0); viewer.showModal(); }));
  $('.prev', viewer).addEventListener('click', () => show(at - 1));
  $('.next', viewer).addEventListener('click', () => show(at + 1));
  viewer.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') show(at - 1); if (e.key === 'ArrowRight') show(at + 1); });
  // One finger moving sideways turns the photo; pinching or panning a zoomed photo does not
  let swipe = null;
  const zoomed = () => (window.visualViewport?.scale || 1) > 1.01;
  viewer.addEventListener('touchstart', e => { swipe = e.touches.length === 1 && !zoomed() ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  viewer.addEventListener('touchcancel', () => { swipe = null; });
  viewer.addEventListener('touchend', e => {
    if (!swipe) return;
    const dx = e.changedTouches[0].clientX - swipe[0], dy = e.changedTouches[0].clientY - swipe[1];
    swipe = null;
    if (!zoomed() && set.length > 1 && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) show(at + (dx < 0 ? 1 : -1));
  });

  // The logo opens once
  const sos = $('.sos');
  if (!still) {
    sos.classList.add('closed');
    new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { sos.classList.remove('closed'); o.disconnect(); } }, { rootMargin: '0px 0px -30%' }).observe(sos);
    sos.addEventListener('focusin', () => sos.classList.remove('closed'));
  }
  const copy = $('.copy');
  if (navigator.clipboard) {
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(copy.dataset.email); copy.textContent = 'Email copied'; } catch { copy.textContent = copy.dataset.email; }
      setTimeout(() => { copy.textContent = 'Copy email address'; }, 2500);
    });
  }
})();
