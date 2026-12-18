// スタートメニュー: カルーセル選択とデンモク操作。
(function () {
  // モーションは常時有効。prefers-reduced-motion でも止めない
  // （本人の環境では有効になっており、切替・浮遊・影が全部止まって
  // いた。本人が明示的に動きを求めているため、起動ムービーと同様に
  // 省略条件を全廃した）。
  document.documentElement.classList.add('js');

  // 音: WebAudioで合成する（外部ファイルなし）。ブラウザの自動再生
  // 制限のため、AudioContextは最初のクリック/キーで有効化する。
  // それ以前に鳴らそうとしても黙って何もしない（エラーにしない）。
  // 自動再生が許可されている環境では、起動ムービーの音も頭から鳴る。
  var audioCtx = null, masterGain = null, bootNodes = [], bootCuesDone = false, bootActive = false;
  var bootStart = 0, powerOn = false;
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
    var elapsed = (performance.now() - bootStart) / 1000;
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
  // 電源OFF: 下がる電子音＋小さなクリック（画面が消える音）
  function soundPowerOff() {
    tone(880, { type: 'triangle', dur: 0.28, vol: 0.045, slideTo: 220 });
    tone(1568, { type: 'square', dur: 0.05, vol: 0.02, delay: 0.02 });
  }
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

  // 電源と起動ムービー: 初期状態は電源OFF（モニター消灯＋デンモク）。
  // 電源ボタンを押すと起動ムービー（CSSアニメーション約5.2秒）が
  // 最初から再生されてメニューになる。もう一度押すと電源が落ちて
  // 画面が消える。押下がユーザー操作になるので音も頭から鳴る。
  var boot = document.getElementById('boot');
  var startEl = document.querySelector('.start');
  var powerBtn = document.getElementById('power');
  var bootDone = true, bootTimer = null, memTimer = null, memDelay = null, enterTimer = null;
  var mem = boot ? boot.querySelector('.boot-mem') : null;
  function finishBoot(skip) {
    if (bootDone) return;
    bootDone = true;
    bootActive = false;
    document.removeEventListener('pointerdown', skipBoot, true);
    document.removeEventListener('keydown', skipBoot, true);
    if (bootTimer) clearTimeout(bootTimer);
    if (memDelay) clearTimeout(memDelay);
    if (memTimer) clearInterval(memTimer);
    if (skip) { stopBootSounds(); soundDecide(); boot.classList.add('boot-skip'); beginEntrance(); }
    setTimeout(function () { boot.classList.add('boot-done'); }, skip ? 350 : 50);
  }
  function skipBoot(e) {
    if (e.type === 'keydown' &&
        (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta')) return;
    e.preventDefault();
    e.stopPropagation();
    finishBoot(true);
  }
  function startBoot() {
    if (!boot) return;
    bootDone = false;
    bootActive = true;
    bootCuesDone = false;
    // display:none→block でCSSアニメーションを頭から再生する
    boot.classList.add('boot-done');
    boot.classList.remove('boot-skip');
    void boot.offsetWidth;
    boot.classList.remove('boot-done');
    bootStart = performance.now();
    ensureAudio();
    if (audioCtx && audioCtx.resume) {
      var rp = audioCtx.resume();
      if (rp && rp.then) rp.then(scheduleBootSounds, function () {});
    }
    scheduleBootSounds();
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
    document.addEventListener('pointerdown', skipBoot, true);
    document.addEventListener('keydown', skipBoot, true);
    bootTimer = setTimeout(function () { finishBoot(false); }, 5350);
    // パネル入場はブートのフェードアウト（4.6s）と重ねて始める
    if (enterTimer) clearTimeout(enterTimer);
    enterTimer = setTimeout(beginEntrance, 4550);
  }
  function setPower(on) {
    powerOn = on;
    if (startEl) startEl.classList.toggle('power-off', !on);
    if (powerBtn) powerBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (on) {
      startBoot();
      ensureLoop();
    } else {
      if (enterTimer) clearTimeout(enterTimer);
      enterStart = -1e9;
      soundPowerOff();
    }
  }
  // 初期状態: 電源OFF。起動ムービーは隠し、消灯画面＋デンモクから始める
  if (boot) boot.classList.add('boot-done');
  if (startEl) startEl.classList.add('power-off');
  if (powerBtn) {
    powerBtn.setAttribute('aria-pressed', 'false');
    powerBtn.addEventListener('click', function () { setPower(!powerOn); });
  }

  // カルーセル: 一点透視の3Dシーン。7枚のパネルが真円リングに
  // rotateY(θ) translateZ(R) で並び（θ=約51.4deg刻み、R=50u）、
  // パネルは外向き（向き=θ）。後ろ側（±約103deg・±約154deg）に回った
  // パネルは背面レイヤーが見える（表裏2レイヤー＋
  // backface-visibility）。重なりは preserve-3d の奥行きで決まり、
  // 手前のパネルが奥の背面を隠す。上下辺は中央の消失点へ収束する。
  // リング全体が rotateX(4deg) で上奥へ傾く。消失点は .start の
  // perspective-origin（中央パネルの中心）で、デンモク面と共有する。
  // 選択切替は角度 pos をバネで動かし、各パネルの位置は角度から
  // 決定的に計算する（個別の拡大縮小・台形変形はしない）。
  var items = Array.prototype.slice.call(document.querySelectorAll('.panel'));
  var numBtns = Array.prototype.slice.call(document.querySelectorAll('[data-select]'));
  var decide = document.getElementById('decide');
  var STEP = 360 / items.length, RADIUS = 50, TILT = 4;
  var selected = 0;
  var pos = 0, targetPos = 0, velocity = 0, animating = false, lastTime = 0;
  var standEl = document.querySelector('.stand');
  // 浮遊モーション: 静かに滑らかに。振幅0.7u・周期6.2秒
  // （最大速度0.71u/秒。旧: 1.7u・3.8秒で2.81u/秒あり、7枚が
  // 位相差0.85radで波打ってやかましかった）。影は中央パネルの
  // 高さに遅れなく同期する（高いほど小さく薄くぼける）。
  // 回転バネとは独立した縦方向のオフセットなので競合しない。
  var FLOAT_AMP = 0.7, FLOAT_PERIOD = 6.2, FLOAT_PHASE = 0.5;
  function floatH(i, now) {
    if (!powerOn) return 0;
    return Math.sin(now / 1000 * (Math.PI * 2 / FLOAT_PERIOD) + i * FLOAT_PHASE);
  }
  // 入場モーション: メニュー表示時にパネルが下から立ち上がる。
  // 中央（主役）が先、左右は非一様な遅れで追う
  // （choreograph: 一様stagger禁止、遅れは重要度順に非線形）。
  // easeOutBackの行き過ぎは3.7%まで抑える（旧c1=1.9は12.1%で跳ねた）。
  // 汎用ease-in-outフェードは使わない。
  var enterStart = -1e9, enterCenter = 0;
  function beginEntrance() {
    enterStart = performance.now();
    enterCenter = selected; // 入場中に選択が変わっても遅れが跳ばない
    ensureLoop();
  }
  function easeOutBack(p) {
    var c1 = 1.0, c3 = c1 + 1, q = p - 1;
    return 1 + c3 * q * q * q + c1 * q * q;
  }
  var ENTER_DELAY = [0, 90, 175, 245]; // |rel| 0..3 の遅れ(ms)
  function enterF(i, now) {
    var d = Math.abs(wrapRel(i - enterCenter));
    var p = (now - enterStart - ENTER_DELAY[Math.min(d, 3)]) / 680;
    if (p >= 1) return 1;
    if (p <= 0) return 0;
    return easeOutBack(p);
  }
  // ホバー反応: 対象パネルだけ浮いて手前に傾く。量はフレームごとに
  // 滑らかに追従させる（中断しても速度が途切れない）。
  var hoverIndex = -1, hoverAmt = items.map(function () { return 0; });
  function wrapRel(d) {
    var n = items.length;
    d = ((d % n) + n) % n;
    if (d > n / 2) d -= n;
    return d;
  }
  // dt秒ぶんの指数追従係数（フレームレートに依存しない滑らかさ）
  function followK(dt, rate) { return dt > 0 ? 1 - Math.exp(-dt * rate) : 0; }
  var liftAmt = 0; // 切替時の浮き上がり量（滑らかに追従させる）
  // 軽量化: --bright/--pop のCSS変数を毎フレーム書くと、表裏14
  // レイヤーの filter:brightness() と opacity が無効化されて
  // 全パネルが毎フレーム再描画される（スマホで重かった主因）。
  // 値が実際に変わったときだけ書く。浮遊中は明るさも不透明度も
  // 不変なので、定常時は transform だけの更新になる。
  var lastBright = items.map(function () { return null; });
  var lastPop = items.map(function () { return null; });
  var lastPointer = items.map(function () { return null; });
  var lastSelectedRendered = -1;
  function render(now, dt) {
    if (now === undefined) now = performance.now();
    if (dt === undefined) dt = 0;
    // 影用: 中央に近いパネルの浮遊高さを重み付きで混ぜる。
    // 選択が変わっても値が跳ばず、静止時は中央パネルと完全一致する
    var shadowFH = 0, shadowW = 0, centerLift = 0;
    // 浮き上がりは目標値へ指数追従（回転速度の立ち上がりで跳ばない）
    liftAmt += (Math.min(Math.abs(velocity) * 0.12, 0.4) - liftAmt) * followK(dt, 14);
    items.forEach(function (item, i) {
      var rel = wrapRel(i - pos), a = Math.abs(rel);
      var fh = floatH(i, now);
      // 切替中は回転速度に応じて少しだけ浮き上がる（影も連動する）。
      // 重みは a の連続関数にする（旧: a<0.6 の閾値で係数が
      // 1→0.45 に跳び、1フレームで位置が飛んでいた）
      var liftW = Math.max(0.3, 1 - a * 0.45);
      var lift = liftAmt * liftW;
      var bob = -fh * FLOAT_AMP - lift; // --u 単位
      var w = Math.max(0, 1 - a);
      shadowFH += fh * w; shadowW += w;
      if (w > 0) centerLift = Math.max(centerLift, lift * w);
      // 揺れ(rotateZ)も振幅を a の連続関数にする
      // （旧: a<0.5 の閾値で1.5deg↔0.8degが跳んでいた）
      var sway = !powerOn ? 0 :
        Math.sin(now / 1000 * (Math.PI * 2 / 8.5) + i * FLOAT_PHASE) *
        (0.4 / (1 + a * 0.7));
      var ef = enterF(i, now);
      var enterY = (1 - ef) * 11; // 下から立ち上がる（行き過ぎは控えめ）
      var enterScale = 0.86 + 0.14 * ef;
      var hTarget = (powerOn && i === hoverIndex) ? 1 : 0;
      hoverAmt[i] += (hTarget - hoverAmt[i]) * followK(dt, 9);
      var hov = hoverAmt[i];
      item.style.transform = 'translate(-50%,-50%)' +
        ' translateY(calc(var(--u) * ' + (bob + enterY - hov * 1.2).toFixed(3) + '))' +
        ' rotateZ(' + sway.toFixed(3) + 'deg)' +
        ' rotateY(' + (rel * STEP).toFixed(3) + 'deg)' +
        ' translateZ(calc(var(--u) * ' + (RADIUS + hov * 2.5).toFixed(3) + '))' +
        ' rotateY(' + (-rel * STEP * 0.25 * hov).toFixed(3) + 'deg)' +
        ' rotateX(' + (-2.5 * hov + (1 - ef) * -8).toFixed(3) + 'deg)' +
        ' scale(' + (enterScale * (1 + hov * 0.025)).toFixed(4) + ')';
      // 全7枚を常時描画する（後ろ側は背面が見える）。明るさと
      // 入場の不透明度はレイヤー側のCSS変数へ渡す。.panel 自体に
      // opacity/filter を付けると preserve-3d が潰れて裏面が壊れる
      // 明るさは0.02刻みに量子化し、変わったときだけ書く
      // （回転中もfilter無効化は約半分。浮遊中は書かない）
      var pop = Math.round(Math.min(1, Math.max(0, ef * 1.5)) * 100) / 100;
      if (pop !== lastPop[i]) {
        lastPop[i] = pop;
        item.style.setProperty('--pop', String(pop));
      }
      var bright = Math.round((1 - Math.min(a, 3) * 0.15) * 50) / 50;
      if (bright !== lastBright[i]) {
        lastBright[i] = bright;
        item.style.setProperty('--bright', String(bright));
      }
      var pe = a < 1.6 ? 'auto' : 'none';
      if (pe !== lastPointer[i]) {
        lastPointer[i] = pe;
        item.style.pointerEvents = pe;
      }
    });
    // 選択表示の付け替えは選択が変わったときだけ
    if (selected !== lastSelectedRendered) {
      lastSelectedRendered = selected;
      items.forEach(function (item, i) {
        var isSel = i === selected;
        item.classList.toggle('is-selected', isSel);
        item.setAttribute('aria-selected', isSel ? 'true' : 'false');
      });
      numBtns.forEach(function (btn, i) {
        btn.classList.toggle('is-current', i === selected);
      });
    }
    if (standEl) {
      // 影は中央パネルの高さに遅れなく同期する（旧: 0.14/フレームの
      // 追従で遅れ、濃さ0.58〜1.0・ぼけ0.05〜1.75uと振れ幅も大きかった）
      var h = (shadowW > 0 ? shadowFH / shadowW : 0) + centerLift;
      // ぼけ(filter:blur)はCSSの固定値のまま。毎フレーム書き換えると
      // 大きな楕円が毎フレーム再描画されるため、transform/opacity
      // だけで表現する（ぼけ量の変化は見た目にほぼ出ない）
      standEl.style.transform = 'scale(' + (1 - h * 0.05).toFixed(4) + ')';
      standEl.style.opacity = Math.min(1, Math.max(0.6, 0.9 - h * 0.15)).toFixed(3);
    }
  }
  // 浮遊中（電源ON）は常時ループ、電源OFFではバネが収まったら止める
  function ensureLoop() {
    if (animating || !items) return;
    animating = true;
    lastTime = performance.now();
    requestAnimationFrame(tick);
  }
  function tick(now) {
    var dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    // バネ積分: stiffness150/damping21.0（減衰比0.86）。
    // 滑らか化（72/14.0）は90%到達363msで立ち上がりが鈍く
    // 「動きが重たい」と指摘されたため、減衰比を保ったまま強くした。
    // 1ステップ切替で90%到達262ms・収束（0.5deg以内）約0.44秒・
    // 行き過ぎ約0.3deg・最高速度約256deg/秒。やかましかった旧
    // 105/10.5（減衰比0.51、行き過ぎ約8deg）には戻していない。
    // フレーム落ちでも跳ばないよう、積分は最大1/240秒刻みに割る
    var stiffness = 150, damping = 21.0;
    var steps = Math.max(1, Math.ceil(dt / (1 / 240)));
    var sdt = dt / steps;
    for (var s = 0; s < steps; s++) {
      var accel = (targetPos - pos) * stiffness - velocity * damping;
      velocity += accel * sdt;
      pos += velocity * sdt;
    }
    // 起動ムービー中（入場が始まるまで）はパネルがモニター画面に
    // 隠れて見えないので描画を省く。入場開始（4.55秒）直前から再開
    var bootCovered = bootActive && (now - bootStart < 4400);
    if (Math.abs(targetPos - pos) < 0.0005 && Math.abs(velocity) < 0.0005) {
      pos = targetPos; velocity = 0;
      if (!bootCovered) render(now, dt);
      if (!powerOn) { animating = false; return; }
    } else if (!bootCovered) {
      render(now, dt);
    }
    requestAnimationFrame(tick);
  }
  function select(i) {
    var n = items.length;
    if (!n || !powerOn) return;
    var next = ((i % n) + n) % n;
    var delta = wrapRel(next - selected);
    targetPos += delta;
    selected = next;
    // 初速キックは付けない（速度が不連続に跳ぶため。バネだけで滑らかに加速する）
    // 同期render()もしない: 電源ON中はrAFループが常時回っており、
    // 次フレームで積分＋描画される。入力直後の二重描画を避ける
    ensureLoop();
    if (delta !== 0) soundMove(delta);
  }
  function go() {
    if (!powerOn || bootActive) return;
    var item = items[selected];
    if (item) { soundDecide(); window.open(item.href, '_blank', 'noopener'); }
  }
  // 選択操作はclick（指を離した時）ではなくpointerdown（触れた瞬間）で
  // 始める。タップの押下時間ぶん（数十〜百数十ms）回転開始が遅れ、
  // 動きが重たく感じられるため。直後のclickは二重発火として捨てる。
  // キーボード操作のclick（detail=0）はそのまま通す
  function onPress(el, fn) {
    var suppress = false;
    el.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      suppress = true;
      fn();
    });
    el.addEventListener('click', function (e) {
      if (suppress && e.detail > 0) { suppress = false; e.preventDefault(); return; }
      suppress = false;
      fn();
    });
  }
  numBtns.forEach(function (btn) {
    onPress(btn, function () { select(parseInt(btn.getAttribute('data-select'), 10)); });
  });
  // デンモクの前後ボタン: 選択を1つずつ回す
  Array.prototype.forEach.call(document.querySelectorAll('[data-step]'), function (btn) {
    onPress(btn, function () { select(selected + parseInt(btn.getAttribute('data-step'), 10)); });
  });
  if (decide) decide.addEventListener('click', go);
  items.forEach(function (item, i) {
    // 非選択パネルも触れた瞬間に回し始める（選択中パネルの遷移は
    // 通常どおりclickで。pointerdownで選択した直後のclickは捨てる）
    var suppressClick = false;
    item.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      if (!powerOn || bootActive || i === selected) return;
      suppressClick = true;
      select(i);
    });
    item.addEventListener('click', function (e) {
      if (suppressClick && e.detail > 0) { suppressClick = false; e.preventDefault(); return; }
      suppressClick = false;
      if (!powerOn || bootActive) { e.preventDefault(); return; }
      if (i !== selected) { e.preventDefault(); select(i); }
      else soundDecide();
    });
    item.addEventListener('focus', function () { select(i); });
    item.addEventListener('pointerenter', function () { hoverIndex = i; ensureLoop(); });
    item.addEventListener('pointerleave', function () { if (hoverIndex === i) hoverIndex = -1; });
  });
  var start = document.querySelector('.start');
  if (start) {
    start.addEventListener('keydown', function (e) {
      if (!powerOn) return;
      if (/^[1-7]$/.test(e.key)) { select(parseInt(e.key, 10) - 1); }
      else if (/^[890]$/.test(e.key)) { soundError(); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); select(selected + 1); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); select(selected - 1); }
      else if (e.key === 'Enter' && !(e.target.closest && e.target.closest('a,button'))) {
        e.preventDefault(); go();
      }
    });
  }
  render();
})();
