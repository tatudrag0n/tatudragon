// スタートメニューの画面内動画: クリックで再生/停止。
// reduced-motion では止め、画面外でも止める（本人が止めたら再開しない）。
(function () {
  var video = document.getElementById('heroVideo');
  var screen = document.getElementById('screen');
  if (!video) return;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  var userPaused = false, autoPaused = false;

  function play() {
    var p = video.play();
    if (p && p.catch) p.catch(function () { /* 自動再生不可時はポスターのまま */ });
  }
  function applyMotionPreference() {
    if (reduced.matches) {
      document.documentElement.classList.add('reduced');
      video.removeAttribute('autoplay');
      video.pause();
    } else {
      document.documentElement.classList.remove('reduced');
      if (!userPaused) play();
    }
  }
  if (screen) {
    screen.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('a')) return;
      if (video.paused) { userPaused = false; autoPaused = false; play(); }
      else { userPaused = true; video.pause(); }
    });
  }
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting && !video.paused) { autoPaused = true; video.pause(); }
        else if (entry.isIntersecting && autoPaused && !userPaused && !reduced.matches) { autoPaused = false; play(); }
      });
    }, { threshold: 0 });
    io.observe(video);
  }
  if (reduced.addEventListener) reduced.addEventListener('change', applyMotionPreference);
  applyMotionPreference();
  document.documentElement.classList.add('js');

  // カルーセル: 中央が選択中、左右は前後の項目。リモコンの数字ボタン
  // （1〜6）で選択が回り、決定ボタンで遷移。矢印キー・数字キー・Enter対応。
  var items = Array.prototype.slice.call(document.querySelectorAll('.panel'));
  var numBtns = Array.prototype.slice.call(document.querySelectorAll('[data-select]'));
  var decide = document.getElementById('decide');
  var selected = 0;
  function offsetOf(i) {
    var n = items.length, d = (i - selected) % n;
    if (d > n / 2) d -= n;
    if (d < -n / 2) d += n;
    return d;
  }
  function render() {
    items.forEach(function (item, i) {
      var d = offsetOf(i), a = Math.abs(d);
      item.classList.toggle('is-selected', d === 0);
      item.setAttribute('aria-selected', d === 0 ? 'true' : 'false');
      if (a > 2) {
        item.style.transform = 'translateX(' + (d > 0 ? 150 : -150) + '%) rotateY(' + (d > 0 ? -80 : 80) + 'deg) scale(.7)';
        item.style.opacity = '0';
        item.style.pointerEvents = 'none';
      } else {
        // 左右は縦長・細幅で強く横を向く（スケッチの向き）。高さはほぼ保つ
        var pos = [null, { x: 86, ry: 64, sc: 0.92 }, { x: 118, ry: 76, sc: 0.8 }][a];
        var x = pos ? d * pos.x : 0, ry = pos ? d * -pos.ry : 0, sc = pos ? pos.sc : 1;
        item.style.transform = 'translateX(' + x + '%) rotateY(' + ry + 'deg) scale(' + sc + ')';
        item.style.opacity = a === 2 ? '.55' : '1';
        item.style.pointerEvents = 'auto';
        item.style.filter = a ? 'brightness(' + (1 - a * 0.18) + ')' : '';
      }
      item.style.zIndex = String(5 - a);
    });
    numBtns.forEach(function (btn, i) {
      btn.classList.toggle('is-current', i === selected);
    });
  }
  function select(i) {
    var n = items.length;
    if (!n) return;
    selected = ((i % n) + n) % n;
    render();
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

  // スクロールスクラブ視差（作品画像）: スクロール量から決定的に決める
  var parImgs = Array.prototype.slice.call(document.querySelectorAll('.work-img img'));
  var parQueued = false;
  function updateParallax() {
    parQueued = false;
    if (reduced.matches) return;
    var vh = window.innerHeight || 1;
    parImgs.forEach(function (img) {
      var r = img.getBoundingClientRect();
      if (r.bottom < -80 || r.top > vh + 80) return;
      var p = (r.top + r.height / 2 - vh / 2) / vh;
      p = Math.max(-1, Math.min(1, p));
      img.style.setProperty('--par', (p * -4.5).toFixed(3));
    });
  }
  function queueParallax() {
    if (!parQueued) { parQueued = true; requestAnimationFrame(updateParallax); }
  }
  window.addEventListener('scroll', queueParallax, { passive: true });
  window.addEventListener('resize', queueParallax);
  queueParallax();

  // 作品カードのスクロールイン（一回だけ）
  var works = Array.prototype.slice.call(document.querySelectorAll('.work'));
  if ('IntersectionObserver' in window && !reduced.matches) {
    var wio = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { entry.target.classList.add('in'); wio.unobserve(entry.target); }
      });
    }, { threshold: 0.12 });
    works.forEach(function (w) { wio.observe(w); });
  } else {
    works.forEach(function (w) { w.classList.add('in'); });
  }
})();
