// 字幕を動画のカットに同期させる。字幕そのものが作品リンク。
// 切替はクロスフェード（CSS側）。非表示側はクリックも読み上げも
// フォーカスも受けないよう、aria-hidden と tabindex を同期する。
// reduced-motion では動画を止め、字幕を全件の静的な行として出す。
(function () {
  var video = document.getElementById('heroVideo');
  var items = Array.prototype.slice.call(document.querySelectorAll('#captions li'));
  var pauseBtn = document.getElementById('pauseBtn');
  if (!video || items.length === 0) return;

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  // .js は初回active確定後に付ける。先に付けると静的表示（全件opacity:1）
  // から非activeが遷移で消えていき、字幕が半透明に重なって見える。

  // カットの進行バー（字幕チップ内）。currentTimeから決定的に決める。
  var bars = items.map(function (li) {
    var a = li.querySelector('a');
    if (!a) return null;
    var bar = document.createElement('span');
    bar.className = 'cap-progress';
    bar.setAttribute('aria-hidden', 'true');
    a.appendChild(bar);
    return bar;
  });
  function setProgress(t) {
    items.forEach(function (li, i) {
      if (!bars[i]) return;
      var start = parseFloat(li.getAttribute('data-start'));
      var end = parseFloat(li.getAttribute('data-end'));
      var p = end > start ? (t - start) / (end - start) : 0;
      p = Math.max(0, Math.min(1, p));
      bars[i].style.transform = 'scaleX(' + p + ')';
    });
  }

  var rbtns = Array.prototype.slice.call(document.querySelectorAll('.rbtn[data-seek]'));
  var flash = document.getElementById('tvFlash');
  var current = -1;
  function setActive(t) {
    var next = -1;
    items.forEach(function (li, i) {
      var start = parseFloat(li.getAttribute('data-start'));
      var end = parseFloat(li.getAttribute('data-end'));
      if (t >= start && t < end) next = i;
    });
    setProgress(t);
    rbtns.forEach(function (b, i) {
      b.classList.toggle('on', i === next);
      b.setAttribute('aria-pressed', i === next ? 'true' : 'false');
    });
    if (next === current) return;
    var prev = current;
    current = next;
    items.forEach(function (li, i) {
      var on = i === next;
      li.classList.toggle('active', on);
      // 去る側は上へ抜ける（入る側は下からバネでせり上がる）
      if (i === prev && !on) {
        li.classList.add('leaving');
        setTimeout(function () { li.classList.remove('leaving'); }, 400);
      } else if (on) {
        li.classList.remove('leaving');
      }
      var a = li.querySelector('a');
      if (reduced.matches) {
        li.removeAttribute('aria-hidden');
        if (a) a.removeAttribute('tabindex');
      } else {
        li.setAttribute('aria-hidden', on ? 'false' : 'true');
        if (a) a.tabIndex = on ? 0 : -1;
      }
    });
  }

  // timeupdate は約4Hzで開始時刻が不定になるため、再生中は
  // requestAnimationFrame で currentTime を読んで字幕を合わせる。
  var rafId = null;
  function tick() {
    setActive(video.currentTime);
    rafId = video.paused ? null : requestAnimationFrame(tick);
  }
  function startTick() {
    if (rafId === null && !video.paused) rafId = requestAnimationFrame(tick);
  }

  var userPaused = false;
  var autoPaused = false;

  function applyMotionPreference() {
    if (reduced.matches) {
      document.documentElement.classList.add('reduced');
      video.removeAttribute('autoplay');
      video.pause();
      pauseBtn.hidden = true;
      current = -2; // 全件表示の属性へ付け替える
      setActive(video.currentTime || 0);
    } else {
      document.documentElement.classList.remove('reduced');
      pauseBtn.hidden = false;
      current = -2;
      setActive(video.currentTime || 0);
      if (!userPaused) {
        var p = video.play();
        if (p && p.catch) p.catch(function () { /* 自動再生不可時はポスターのまま */ });
      }
    }
  }

  function setPowerBtn() {
    var label = video.paused ? '動画を再生する' : '動画を止める';
    pauseBtn.setAttribute('aria-label', label);
    pauseBtn.querySelector('span').textContent = video.paused ? '▶' : '❚❚';
  }
  video.addEventListener('play', function () { setPowerBtn(); startTick(); });
  video.addEventListener('pause', function () { setPowerBtn(); setActive(video.currentTime); });
  video.addEventListener('seeked', function () { setActive(video.currentTime); });
  pauseBtn.addEventListener('click', function () {
    if (video.paused) {
      userPaused = false;
      autoPaused = false;
      video.play();
    } else {
      userPaused = true;
      video.pause();
    }
  });

  rbtns.forEach(function (b) {
    b.addEventListener('click', function () {
      video.currentTime = parseFloat(b.getAttribute('data-seek')) + 0.01;
      userPaused = false; autoPaused = false;
      if (!reduced.matches) {
        var p = video.play();
        if (p && p.catch) p.catch(function () {});
        if (flash) { flash.classList.remove('on'); void flash.offsetWidth; flash.classList.add('on'); }
      }
      setActive(video.currentTime);
    });
  });

  // ヒーローが画面外に出たら止め、戻ったら再開する
  // （本人が止めた場合は再開しない）。
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting && !video.paused) {
          autoPaused = true;
          video.pause();
        } else if (entry.isIntersecting && autoPaused && !userPaused && !reduced.matches) {
          autoPaused = false;
          var p = video.play();
          if (p && p.catch) p.catch(function () {});
        }
      });
    }, { threshold: 0 });
    io.observe(video);
  }

  // スクロールスクラブ視差: スクロール量から決定的に位置を決めるので
  // 逆スクロールでもそのまま戻る（漂うキーフレームは使わない）。
  var parImgs = Array.prototype.slice.call(document.querySelectorAll('.work-img img'));
  var heroMedia = video.parentNode;
  var parQueued = false;
  function updateParallax() {
    parQueued = false;
    if (reduced.matches) return;
    var vh = window.innerHeight || 1;
    parImgs.forEach(function (img) {
      var r = img.getBoundingClientRect();
      if (r.bottom < -80 || r.top > vh + 80) return;
      // 画面中央を基準に -1..1。フレーム内で ±4.5% 動く（拡大分が余白）
      var p = (r.top + r.height / 2 - vh / 2) / vh;
      p = Math.max(-1, Math.min(1, p));
      img.style.setProperty('--par', (p * -4.5).toFixed(3));
    });
    var hr = heroMedia.getBoundingClientRect();
    if (hr.bottom > 0) {
      var hp = Math.max(0, Math.min(1, -hr.top / (hr.height || 1)));
      video.style.setProperty('--hero-par', (hp * 56).toFixed(1) + 'px');
    }
  }
  function queueParallax() {
    if (!parQueued) {
      parQueued = true;
      requestAnimationFrame(updateParallax);
    }
  }
  window.addEventListener('scroll', queueParallax, { passive: true });
  window.addEventListener('resize', queueParallax);
  queueParallax();

  // 作品カードのスクロールイン（一回だけ）
  var works = Array.prototype.slice.call(document.querySelectorAll('.work'));
  if ('IntersectionObserver' in window && !reduced.matches) {
    var wio = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          wio.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    works.forEach(function (w) { wio.observe(w); });
  } else {
    works.forEach(function (w) { w.classList.add('in'); });
  }

  if (reduced.addEventListener) reduced.addEventListener('change', applyMotionPreference);
  applyMotionPreference();
  document.documentElement.classList.add('js');
  // 初期状態が描画されてから遷移を有効化する
  requestAnimationFrame(function () {
    requestAnimationFrame(function () {
      document.documentElement.classList.add('ready');
    });
  });
})();
