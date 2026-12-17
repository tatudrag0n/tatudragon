// 起動ムービーの再生可否を描画前に決める（headで同期読み込み）。
// 毎回再生する。省略するのは reduced-motion のときだけ。
// JS無効時はこのファイルが動かず、CSSアニメーションが最後まで
// 再生されてオーバーレイが消えるので、ページは見える。
(function () {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.documentElement.classList.add('boot-off');
  }
})();
