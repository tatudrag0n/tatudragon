// スタートメニュー: カルーセル選択とリモコン操作。
(function () {
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  function applyMotionPreference() {
    document.documentElement.classList.toggle('reduced', reduced.matches);
  }
  if (reduced.addEventListener) reduced.addEventListener('change', applyMotionPreference);
  applyMotionPreference();
  document.documentElement.classList.add('js');

  // 音: WebAudioで合成する（外部ファイルなし）。ブラウザの自動再生
  // 制限のため、AudioContextは最初のクリック/キーで有効化する。
  // それ以前に鳴らそうとしても黙って何もしない（エラーにしない）。
  // 自動再生が許可されている環境では、起動ムービーの音も頭から鳴る。
  var audioCtx = null, masterGain = null, bootNodes = [], bootCuesDone = false, bootActive = false;
  function ensureAudio() {
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        audioCtx = new AC();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.55;
        masterGain.connect(audioCtx.destination);
      } catch (e) { audioCtx = null; return null; }
    }
    if (audioCtx.state === 'suspended') {
      var p = audioCtx.resume();
      if (p && p.catch) p.catch(function () {});
    }
    return audioCtx;
  }
  function audioReady() { return audioCtx && audioCtx.state === 'running'; }
  // 短い電子音。delay秒後に鳴らし、boot=trueならスキップ時に止める。
  function tone(freq, opt) {
    opt = opt || {};
    if (!audioReady()) {
      // 有効化直後でまだ suspended なら、解除を待ってから鳴らす。
      if (audioCtx && audioCtx.state === 'suspended' && !opt.boot && !opt.retried) {
        opt.retried = true;
        var p = audioCtx.resume();
        if (p && p.then) p.then(function () { tone(freq, opt); }, function () {});
      }
      return;
    }
    var t = audioCtx.currentTime + (opt.delay || 0);
    var osc = audioCtx.createOscillator(), g = audioCtx.createGain();
    var vol = opt.vol || 0.05, dur = opt.dur || 0.08;
    osc.type = opt.type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (opt.slideTo) osc.frequency.exponentialRampToValueAtTime(opt.slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(masterGain);
    osc.start(t); osc.stop(t + dur + 0.05);
    if (opt.boot) bootNodes.push(osc);
  }
  // POSTの行が出るタイミングの小さなクリック音（短いノイズ）。
  function tickSound(delay) {
    if (!audioReady()) return;
    var t = audioCtx.currentTime + delay;
    var len = Math.floor(audioCtx.sampleRate * 0.025);
    var buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = audioCtx.createBufferSource(), g = audioCtx.createGain(), f = audioCtx.createBiquadFilter();
    src.buffer = buf;
    f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 1.2;
    g.gain.value = 0.035;
    src.connect(f); f.connect(g); g.connect(masterGain);
    src.start(t);
    bootNodes.push(src);
  }
  function stopBootSounds() {
    bootNodes.forEach(function (n) { try { n.stop(); } catch (e) {} });
    bootNodes = [];
  }
  // 起動ムービーの音をCSSアニメーションの時刻に合わせて予約する。
  // 既に過ぎた時刻の音は飛ばす（途中で有効化された場合も残りだけ鳴る）。
  function scheduleBootSounds() {
    if (bootCuesDone || !bootActive || !audioReady()) return;
    bootCuesDone = true;
    var elapsed = performance.now() / 1000;
    function at(sec, fn) { if (sec > elapsed) fn(sec - elapsed); }
    at(0.32, function (d) { tone(1046, { type: 'square', dur: 0.14, vol: 0.045, delay: d, boot: true }); });
    [0.9, 1.1, 1.3, 1.75, 1.9, 2.05, 2.2, 2.35, 2.55].forEach(function (sec) {
      at(sec, function (d) { tickSound(d); });
    });
    [523, 659, 784].forEach(function (freq, i) {
      at(3.2 + i * 0.18, function (d) { tone(freq, { dur: 0.35, vol: 0.022, delay: d, boot: true }); });
    });
    at(4.62, function (d) {
      tone(784, { dur: 0.16, vol: 0.04, delay: d, boot: true });
      tone(1175, { dur: 0.28, vol: 0.04, delay: d + 0.1, boot: true });
    });
  }
  function soundMove(dir) { tone(dir < 0 ? 620 : 740, { type: 'triangle', dur: 0.07, vol: 0.045 }); }
  function soundDecide() {
    tone(880, { dur: 0.1, vol: 0.05 });
    tone(1318, { dur: 0.2, vol: 0.05, delay: 0.07 });
  }
  function soundPower() { tone(1046, { type: 'square', dur: 0.14, vol: 0.04 }); }
  function soundError() { tone(196, { type: 'square', dur: 0.09, vol: 0.025 }); }
  // 最初の操作で有効化する。起動中なら残りの起動音も予約する
  // （スキップ操作の場合は直後に止められ、代わりに決定音が鳴る）。
  function unlockAudio() {
    var ctx = ensureAudio();
    if (ctx && ctx.resume) {
      var p = ctx.resume();
      if (p && p.then) p.then(scheduleBootSounds, function () {});
    }
    scheduleBootSounds();
  }
  document.addEventListener('pointerdown', unlockAudio, true);
  document.addEventListener('keydown', unlockAudio, true);

  // 起動ムービー: CSSアニメーション（約5.2秒）が本体。ここでは
  // クリック/キー/タップでの即スキップ、メモリカウント、
  // 終了後の後片付けだけを行う。毎回再生し、再生しないのは
  // reduced-motion のときだけ（boot.js が描画前に決めている）。
  var boot = document.getElementById('boot');
  if (boot && !document.documentElement.classList.contains('boot-off')) {
    bootActive = true;
    // 自動再生が許可されていれば起動音も頭から鳴らす。制限されて
    // いれば suspended のまま何も鳴らず、最初の操作で有効化される。
    ensureAudio();
    if (audioCtx && audioCtx.resume) {
      var rp = audioCtx.resume();
      if (rp && rp.then) rp.then(scheduleBootSounds, function () {});
    }
    scheduleBootSounds();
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
      bootActive = false;
      document.removeEventListener('pointerdown', skipBoot, true);
      document.removeEventListener('keydown', skipBoot, true);
      if (bootTimer) clearTimeout(bootTimer);
      if (memDelay) clearTimeout(memDelay);
      if (memTimer) clearInterval(memTimer);
      if (skip) { stopBootSounds(); soundDecide(); boot.classList.add('boot-skip'); }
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
    var delta = wrapRel(next - selected);
    targetPos += delta;
    if (delta !== 0) soundMove(delta);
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
    if (item) { soundDecide(); window.open(item.href, '_blank', 'noopener'); }
  }
  numBtns.forEach(function (btn) {
    btn.addEventListener('click', function () { select(parseInt(btn.getAttribute('data-select'), 10)); });
  });
  // 矢印ボタン: 選択を1つずつ回す。数字7〜0は対応項目なしで
  // 選択は変えず、小さなエラー音だけ鳴らす
  Array.prototype.forEach.call(document.querySelectorAll('[data-step]'), function (btn) {
    btn.addEventListener('click', function () { select(selected + parseInt(btn.getAttribute('data-step'), 10)); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('.num:not([data-select])'), function (btn) {
    btn.addEventListener('click', soundError);
  });
  var power = document.getElementById('power');
  if (power) power.addEventListener('click', soundPower);
  if (decide) decide.addEventListener('click', go);
  items.forEach(function (item, i) {
    item.addEventListener('click', function (e) {
      if (i !== selected) { e.preventDefault(); select(i); }
      else soundDecide();
    });
    item.addEventListener('focus', function () { select(i); });
  });
  var start = document.querySelector('.start');
  if (start) {
    start.addEventListener('keydown', function (e) {
      if (/^[1-6]$/.test(e.key)) { select(parseInt(e.key, 10) - 1); }
      else if (/^[7-90]$/.test(e.key)) { soundError(); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); select(selected + 1); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); select(selected - 1); }
      else if (e.key === 'Enter' && !(e.target.closest && e.target.closest('a,button'))) {
        e.preventDefault(); go();
      }
    });
  }
  render();
})();
