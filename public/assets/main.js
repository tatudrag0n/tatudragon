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

  var current = -1;
  function setActive(t) {
    var next = -1;
    items.forEach(function (li, i) {
      var start = parseFloat(li.getAttribute('data-start'));
      var end = parseFloat(li.getAttribute('data-end'));
      if (t >= start && t < end) next = i;
    });
    if (next === current) return;
    current = next;
    items.forEach(function (li, i) {
      var on = i === next;
      li.classList.toggle('active', on);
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

  video.addEventListener('play', function () {
    pauseBtn.textContent = '動画を止める';
    startTick();
  });
  video.addEventListener('pause', function () {
    pauseBtn.textContent = '動画を再生する';
    setActive(video.currentTime);
  });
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
