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
    screen.addEventListener('click', function () {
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
