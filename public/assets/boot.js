// 起動ムービーの再生可否を描画前に決める（headで同期読み込み）。
// 同一セッション内の再訪と reduced-motion では再生しない。
// JS無効時はこのファイルが動かず、CSSアニメーションが最後まで
// 再生されてオーバーレイが消えるので、ページは見える。
(function () {
  try {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        sessionStorage.getItem('tatudragon-booted')) {
      document.documentElement.classList.add('boot-off');
    }
  } catch (e) { /* sessionStorage不可なら毎回再生する */ }
})();
