// スタートメニュー: カルーセル選択とリモコン操作。
(function () {
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  function applyMotionPreference() {
    document.documentElement.classList.toggle('reduced', reduced.matches);
  }
  if (reduced.addEventListener) reduced.addEventListener('change', applyMotionPreference);
  applyMotionPreference();
  document.documentElement.classList.add('js');

  // 起動ムービー: CSSアニメーション（約5.2秒）が本体。ここでは
  // クリック/キー/タップでの即スキップ、メモリカウント、
  // 同一セッション内省略の記録、終了後の後片付けだけを行う。
  // 再生しない条件（同一セッション・reduced-motion）は boot.js が
  // 描画前に html.boot-off を付けて決めている。
  var boot = document.getElementById('boot');
  if (boot && !document.documentElement.classList.contains('boot-off')) {
    var bootDone = false, bootTimer = null, memTimer = null, memDelay = null;
    var mem = boot.querySelector('.boot-mem');
    if (mem) {
      mem.textContent = '0';
      memDelay = setTimeout(function () {
        var t0 = performance.now();
        memTimer = setInterval(function () {
          var p = Math.min((performance.now() - t0) / 800, 1);
          mem.textContent = String(Math.round(32768 * p));
          if (p >= 1) { clearInterval(memTimer); memTimer = null; }
        }, 30);
      }, 1150);
    }
    function finishBoot(skip) {
      if (bootDone) return;
      bootDone = true;
      try { sessionStorage.setItem('tatudragon-booted', '1'); } catch (e) {}
      document.removeEventListener('pointerdown', skipBoot, true);
      document.removeEventListener('keydown', skipBoot, true);
      if (bootTimer) clearTimeout(bootTimer);
      if (memDelay) clearTimeout(memDelay);
      if (memTimer) clearInterval(memTimer);
      if (skip) boot.classList.add('boot-skip');
      setTimeout(function () { boot.remove(); }, skip ? 350 : 50);
    }
    function skipBoot(e) {
      if (e.type === 'keydown' &&
          (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta')) return;
      e.preventDefault();
      e.stopPropagation();
      finishBoot(true);
    }
    document.addEventListener('pointerdown', skipBoot, true);
    document.addEventListener('keydown', skipBoot, true);
    bootTimer = setTimeout(function () { finishBoot(false); }, 5350);
  } else if (boot) {
    boot.remove();
  }

  // カルーセル: 一点透視の3Dシーン。パネルは円弧上に
  // rotateY(θ) translateZ(R) で並び（θ=40deg刻み、R=60u）、向きは
  // 追加の rotateY(+0.25θ) で正味 +1.25θ にする。左右パネルは
  // 中央側の辺が手前に来て高く、外側の辺が奥へ逃げて低くなる
  // （スケッチの左右の形。以前の正味 -1.75θ とは向きが逆で、
  // 名前が読める幅になるよう角度の大きさは50degに抑えた）。
  // 上下辺は中央の消失点へ収束する。
  // リング全体が rotateX(4deg) で上奥へ傾く。消失点は .start の
  // perspective-origin（中央パネルの中心）で、リモコン面と共有する。
  // 選択切替は角度 pos をバネで動かし、各パネルの位置は角度から
  // 決定的に計算する（個別の拡大縮小・台形変形はしない）。
  var items = Array.prototype.slice.call(document.querySelectorAll('.panel'));
  var numBtns = Array.prototype.slice.call(document.querySelectorAll('[data-select]'));
  var decide = document.getElementById('decide');
  var STEP = 40, RADIUS = 60, TILT = 4;
  var selected = 0;
  var pos = 0, targetPos = 0, velocity = 0, animating = false, lastTime = 0;
  function wrapRel(d) {
    var n = items.length;
    d = ((d % n) + n) % n;
    if (d > n / 2) d -= n;
    return d;
  }
  function render() {
    items.forEach(function (item, i) {
      var rel = wrapRel(i - pos), a = Math.abs(rel);
      item.style.transform = 'translate(-50%,-50%) rotateY(' + (rel * STEP).toFixed(3) + 'deg) translateZ(calc(var(--u) * ' + RADIUS + ')) rotateY(' + (rel * STEP * 0.25).toFixed(3) + 'deg)';
      item.style.opacity = a >= 2.6 ? '0' : a > 2 ? String(1 - (a - 2) / 0.6 * 0.5) : a > 1 ? String(1 - (a - 1) * 0.45) : '1';
      item.style.filter = a > 0.02 ? 'brightness(' + (1 - Math.min(a, 2) * 0.16).toFixed(3) + ')' : '';
      item.style.pointerEvents = a < 1.6 ? 'auto' : 'none';
      var isSel = i === selected;
      item.classList.toggle('is-selected', isSel);
      item.setAttribute('aria-selected', isSel ? 'true' : 'false');
    });
    numBtns.forEach(function (btn, i) {
      btn.classList.toggle('is-current', i === selected);
    });
  }
  function tick(now) {
    var dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    // バネ積分: stiffness/damping で行き過ぎて収まる
    var stiffness = 90, damping = 16;
    var accel = (targetPos - pos) * stiffness - velocity * damping;
    velocity += accel * dt;
    pos += velocity * dt;
    if (Math.abs(targetPos - pos) < 0.0005 && Math.abs(velocity) < 0.0005) {
      pos = targetPos; velocity = 0; animating = false;
      render();
      return;
    }
    render();
    requestAnimationFrame(tick);
  }
  function select(i) {
    var n = items.length;
    if (!n) return;
    var next = ((i % n) + n) % n;
    targetPos += wrapRel(next - selected);
    selected = next;
    if (reduced.matches) {
      pos = targetPos; velocity = 0; render();
      return;
    }
    render();
    if (!animating) {
      animating = true;
      lastTime = performance.now();
      requestAnimationFrame(tick);
    }
  }
  function go() {
    var item = items[selected];
    if (item) window.open(item.href, '_blank', 'noopener');
  }
  numBtns.forEach(function (btn) {
    btn.addEventListener('click', function () { select(parseInt(btn.getAttribute('data-select'), 10)); });
  });
  // 矢印ボタン: 選択を1つずつ回す。数字7〜0は対応項目なしで何もしない
  Array.prototype.forEach.call(document.querySelectorAll('[data-step]'), function (btn) {
    btn.addEventListener('click', function () { select(selected + parseInt(btn.getAttribute('data-step'), 10)); });
  });
  if (decide) decide.addEventListener('click', go);
  items.forEach(function (item, i) {
    item.addEventListener('click', function (e) {
      if (i !== selected) { e.preventDefault(); select(i); }
    });
    item.addEventListener('focus', function () { select(i); });
  });
  var start = document.querySelector('.start');
  if (start) {
    start.addEventListener('keydown', function (e) {
      if (/^[1-6]$/.test(e.key)) { select(parseInt(e.key, 10) - 1); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); select(selected + 1); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); select(selected - 1); }
      else if (e.key === 'Enter' && !(e.target.closest && e.target.closest('a,button'))) {
        e.preventDefault(); go();
      }
    });
  }
  render();
})();
