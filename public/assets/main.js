// 字幕を動画のカットに同期させる。字幕そのものが作品リンク。
// reduced-motion では動画を止め、字幕を全件の静的な行として出す。
(function () {
  var video = document.getElementById('heroVideo');
  var items = Array.prototype.slice.call(document.querySelectorAll('#captions li'));
  var pauseBtn = document.getElementById('pauseBtn');
  if (!video || items.length === 0) return;

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  document.documentElement.classList.add('js');

  function setActive(t) {
    items.forEach(function (li) {
      var start = parseFloat(li.getAttribute('data-start'));
      var end = parseFloat(li.getAttribute('data-end'));
      li.classList.toggle('active', t >= start && t < end);
    });
  }

  function applyMotionPreference() {
    if (reduced.matches) {
      document.documentElement.classList.add('reduced');
      video.removeAttribute('autoplay');
      video.pause();
      pauseBtn.hidden = true;
    } else {
      document.documentElement.classList.remove('reduced');
      pauseBtn.hidden = false;
      setActive(video.currentTime || 0);
      var p = video.play();
      if (p && p.catch) p.catch(function () { /* 自動再生不可時はポスターのまま */ });
    }
  }

  video.addEventListener('timeupdate', function () { setActive(video.currentTime); });
  video.addEventListener('play', function () { pauseBtn.textContent = '動画を止める'; });
  video.addEventListener('pause', function () { pauseBtn.textContent = '動画を再生する'; });
  pauseBtn.addEventListener('click', function () {
    if (video.paused) { video.play(); } else { video.pause(); }
  });
  if (reduced.addEventListener) reduced.addEventListener('change', applyMotionPreference);
  applyMotionPreference();
})();
