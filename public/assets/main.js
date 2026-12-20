/* =========================================================
   TEXROOT / tatudragon LINK SYSTEM
   Astra新版土台・Vanilla JavaScript
========================================================= */

(() => {
  "use strict";

  /* -------------------------------------------------------
     DOM
  ------------------------------------------------------- */

  const $ = (selector) => document.querySelector(selector);

  const app = $("#app");
  const screen = $("#screen");
  const menu = $("#menu");
  const ring = $("#ring");

  const powerButton = $("#powerButton");
  const reserveButton = $("#reserveButton");

  const prevButton = $("#prevButton");
  const nextButton = $("#nextButton");

  const itemGrid = $("#itemGrid");
  const dots = $("#dots");

  const statusText = $("#statusText");
  const currentIndex = $("#currentIndex");
  const confirmToast = $("#confirmToast");

  const bootLines = $("#bootLines");
  const bootFill = $("#bootFill");
  const bootPercent = $("#bootPercent");
  const powerFlash = $("#powerFlash");

  const announcement = $("#announcement");

  /* 本人のPCはreduced-motion環境のため、動きは常時有効にする */
  const reducedMotion = false;

  /* -------------------------------------------------------
     ITEM DATA

     title / color / icon / url を変更すれば、
     実際のサイトのナビゲーションとして使用可能。
  ------------------------------------------------------- */

  const items = [
    {
      title: "YouTube",
      color: "#c48aff",
      detail: "歌ってみた",
      url: "https://www.youtube.com/@tatudragon-crewmate",
      icon: "icon-1"
    },
    {
      title: "Instagram",
      color: "#ff7dce",
      detail: "写真",
      url: "https://www.instagram.com/tatudrag0n/",
      icon: "icon-2"
    },
    {
      title: "X",
      color: "#72e9ff",
      detail: "投稿",
      url: "https://x.com/tatudrag0n",
      icon: "icon-3"
    },
    {
      title: "Github",
      color: "#ffbc72",
      detail: "コード",
      url: "https://github.com/tatudrag0n",
      icon: "icon-4"
    },
    {
      title: "Mifron",
      color: "#83ffd2",
      detail: "Minecraft",
      url: "https://mifron.mct-official.com/",
      image: "assets/mifron-logo.webp?v=20261221bd"
    },
    {
      title: "Crewmate",
      color: "#ff829c",
      detail: "コミュニティ",
      url: "https://crewmate.mct-official.com/",
      image: "assets/crewmate-logo.webp?v=20261221bd",
      plate: true
    },
    {
      title: "マシュマロ",
      color: "#91a4ff",
      detail: "質問箱",
      url: "https://marshmallow-qa.com/imi7x2dop3qdpsz",
      icon: "icon-7"
    }
  ];

  const count = items.length;
  const angleStep = 360 / count;

  function iconSVG(item) {
    if (item.image) {
      const img = `<img src="${item.image}" alt="" aria-hidden="true">`;
      return item.plate ? `<span class="logo-plate">${img}</span>` : img;
    }
    return `
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <use href="#${item.icon}"></use>
      </svg>
    `;
  }

  function formatIndex(index) {
    return String(index + 1).padStart(2, "0");
  }

  function normalize(index) {
    return ((index % count) + count) % count;
  }

  /* -------------------------------------------------------
     STATE
  ------------------------------------------------------- */

  let state = "off";

  let selected = 0;

  /*
    0〜6で回転値をリセットしない。
    累積値を持つことで、7→1や1→7も自然に回転する。
  */
  let rotationIndex = 0;

  let bootToken = 0;
  let bootTimer = null;
  let confirmTimer = null;
  let statusTimer = null;
  let confirming = false;
  let suppressClickUntil = 0;

  let cards = [];
  let itemButtons = [];
  let indicators = [];

  /* -------------------------------------------------------
     BUILD 3D CARDS
  ------------------------------------------------------- */

  const backLogo = `
    <svg class="back-symbol" viewBox="0 0 64 64" aria-hidden="true">
      <use href="#icon-logo"></use>
    </svg>
  `;

  function buildInterface() {

    items.forEach((item, index) => {

      /* 3Dカード */

      const card = document.createElement("div");

      card.className = "card-slot";
      card.style.setProperty("--angle", `${index * angleStep}deg`);
      card.style.setProperty("--accent", item.color);

      card.innerHTML = `
        <div class="card-body">

          <div class="card-face card-front">

            <div class="card-no">
              ${formatIndex(index)}
            </div>

            <div class="card-icon${item.plate ? " wide" : ""}">
              ${iconSVG(item)}
            </div>

            <div class="card-name">
              ${item.title}
            </div>

            <div class="card-detail">
              ${item.detail}
            </div>

            <span class="card-corner"></span>

          </div>

          <div class="card-face card-back">

            ${backLogo}

            <div class="back-label">
              TEXROOT
            </div>

          </div>

          <div class="card-edge left"></div>
          <div class="card-edge right"></div>

        </div>
      `;

      ring.appendChild(card);
      cards.push(card);

      /* タブレットの項目ボタン */

      const button = document.createElement("button");

      button.type = "button";
      button.className = "item-button";
      button.disabled = true;
      button.style.setProperty("--accent", item.color);

      button.dataset.index = String(index);
      button.setAttribute("aria-label", `${item.title} を選択`);
      button.setAttribute("aria-pressed", "false");

      button.innerHTML = `
        <span class="item-key">${index + 1}</span>

        <span class="item-icon${item.plate ? " wide" : ""}">
          ${iconSVG(item)}
        </span>

        <span class="item-label">
          ${item.title}
        </span>
      `;

      bindPress(button, (event) => {
        if (state !== "on") return;

        createRipple(button, event);

        selectItem(index);
      });

      itemGrid.appendChild(button);
      itemButtons.push(button);

      /* モニター下部のインジケーター */

      const dot = document.createElement("div");

      dot.className = "dot";
      dots.appendChild(dot);
      indicators.push(dot);

    });

    /* 端末の8枠目 */

    const visualizer = document.createElement("div");

    visualizer.className = "visualizer";
    visualizer.setAttribute("aria-hidden", "true");

    visualizer.innerHTML = `
      <div class="eq">
        <i></i>
        <i></i>
        <i></i>
        <i></i>
        <i></i>
        <i></i>
        <i></i>
      </div>
      <div class="eq-label">TEXROOT OS</div>
    `;

    visualizer.querySelectorAll(".eq i").forEach((bar, i) => {
      bar.style.setProperty(
        "--delay",
        ["-.12s", "-.42s", "-.85s", "-.22s", "-.61s", "-.31s", "-.73s"][i]
      );
    });

    itemGrid.appendChild(visualizer);

    updateSelection(false);
  }

  /* -------------------------------------------------------
     WEB AUDIO / 音源をすべてリアルタイム合成
  ------------------------------------------------------- */

  let audioContext = null;
  let masterGain = null;

  const activeSounds = new Set();

  function initAudio() {
    try {

      const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

      if (!AudioContextClass) return;

      if (!audioContext) {

        audioContext = new AudioContextClass();

        masterGain = audioContext.createGain();
        masterGain.gain.value = .29;

        const compressor = audioContext.createDynamicsCompressor();

        compressor.threshold.value = -18;
        compressor.knee.value = 14;
        compressor.ratio.value = 5;
        compressor.attack.value = .005;
        compressor.release.value = .25;

        masterGain.connect(compressor);
        compressor.connect(audioContext.destination);
      }

      if (audioContext.state === "suspended") {
        audioContext.resume().catch(() => {});
      }

    } catch (error) {
      /* WebAudio非対応環境では無音で動作 */
    }
  }

  function tone({
    frequency = 440,
    endFrequency,
    duration = .15,
    delay = 0,
    volume = .25,
    type = "sine",
    attack = .008
  } = {}) {

    if (!audioContext || !masterGain) return;

    const now = audioContext.currentTime + delay;

    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();

    oscillator.type = type;

    oscillator.frequency.setValueAtTime(frequency, now);

    if (endFrequency) {
      oscillator.frequency.exponentialRampToValueAtTime(
        Math.max(1, endFrequency),
        now + duration
      );
    }

    gain.gain.setValueAtTime(.0001, now);

    gain.gain.exponentialRampToValueAtTime(
      Math.max(.0001, volume),
      now + attack
    );

    gain.gain.exponentialRampToValueAtTime(
      .0001,
      now + duration
    );

    oscillator.connect(gain);
    gain.connect(masterGain);

    oscillator.start(now);
    oscillator.stop(now + duration + .04);

    activeSounds.add(oscillator);

    oscillator.onended = () => {
      activeSounds.delete(oscillator);
      oscillator.disconnect();
      gain.disconnect();
    };
  }

  function stopAllSounds() {
    activeSounds.forEach((oscillator) => {
      try {
        oscillator.stop();
      } catch (error) {}
    });

    activeSounds.clear();
  }

  function soundPowerOn() {

    initAudio();

    /* 物理ボタンのクリック */
    tone({
      frequency: 130,
      endFrequency: 55,
      duration: .09,
      type: "triangle",
      volume: .45
    });

    /* 電源の立ち上がり */
    tone({
      frequency: 70,
      endFrequency: 330,
      duration: .82,
      volume: .19,
      attack: .08
    });

    [329.63, 493.88, 659.25, 987.77].forEach((frequency, index) => {
      tone({
        frequency,
        delay: .09 + index * .085,
        duration: .48,
        volume: .18
      });
    });

  }

  function soundBootTick() {

    tone({
      frequency: 1150 + Math.random() * 180,
      endFrequency: 850,
      duration: .04,
      volume: .055,
      type: "triangle"
    });

  }

  function soundReady() {

    [392, 493.88, 587.33, 783.99].forEach((frequency, index) => {

      tone({
        frequency,
        duration: .85,
        delay: index * .115,
        volume: .17,
        attack: .018
      });

      tone({
        frequency: frequency * 2,
        duration: .46,
        delay: index * .115 + .03,
        volume: .035
      });

    });

    tone({
      frequency: 98,
      endFrequency: 196,
      duration: 1.1,
      volume: .14,
      attack: .15
    });

  }

  function soundPowerOff() {

    initAudio();
    stopAllSounds();

    tone({
      frequency: 640,
      endFrequency: 95,
      duration: .43,
      volume: .24,
      type: "triangle"
    });

    tone({
      frequency: 320,
      endFrequency: 45,
      duration: .54,
      delay: .035,
      volume: .17
    });

  }

  function soundSelect(index) {

    initAudio();

    const notes = [
      523.25,
      587.33,
      659.25,
      783.99,
      880,
      987.77,
      1046.5
    ];

    const frequency = notes[index];

    tone({
      frequency: frequency * .8,
      endFrequency: frequency,
      duration: .11,
      volume: .22
    });

    tone({
      frequency: frequency * 1.5,
      delay: .055,
      duration: .22,
      volume: .09
    });

    tone({
      frequency: 145,
      endFrequency: 65,
      duration: .09,
      volume: .15,
      type: "triangle"
    });

  }

  function soundConfirm() {

    initAudio();

    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach(
      (frequency, index) => {

        tone({
          frequency,
          duration: .65,
          delay: .045 + index * .07,
          volume: .2
        });

      }
    );

    tone({
      frequency: 100,
      endFrequency: 52,
      duration: .54,
      volume: .5,
      type: "triangle"
    });

    tone({
      frequency: 2093,
      duration: .66,
      delay: .38,
      volume: .075
    });

  }

  /* -------------------------------------------------------
     POWER / 電源の状態管理
  ------------------------------------------------------- */

  function changeState(nextState) {

    state = nextState;
    app.dataset.state = nextState;

    const isOn = nextState === "on";

    powerButton.setAttribute(
      "aria-pressed",
      String(nextState !== "off")
    );

    powerButton.setAttribute(
      "aria-label",
      nextState === "off"
        ? "電源を入れる"
        : "電源を切る"
    );

    itemButtons.forEach((button) => {
      button.disabled = !isOn;
    });

    reserveButton.setAttribute(
      "aria-disabled",
      String(!isOn)
    );

    reserveButton.tabIndex = isOn ? 0 : -1;

    prevButton.disabled = !isOn;
    nextButton.disabled = !isOn;

    if (nextState === "off") {
      setStatus("電源を押してスタート");
    }

    if (nextState === "boot") {
      setStatus("起動しています…");
    }

    if (nextState === "on") {
      setStatus(`${items[selected].title} を選択中`);
    }

  }

  function setStatus(text) {
    statusText.textContent = text;
  }

  function announce(text) {
    announcement.textContent = text;
  }

  function pressEffect(element, duration = 160) {

    element.classList.remove("pressed");

    void element.offsetWidth;

    element.classList.add("pressed");

    setTimeout(() => {
      element.classList.remove("pressed");
    }, duration);

  }

  function togglePower() {

    pressEffect(powerButton);

    if (state === "off") {
      powerOn();
    } else {
      powerOff();
    }

  }

  function powerOn() {

    if (state !== "off") return;

    powerFlash.classList.remove("shutdown");

    clearTimeout(bootTimer);
    clearTimeout(statusTimer);

    selected = 0;
    rotationIndex = 0;

    updateSelection(false);

    changeState("boot");

    soundPowerOn();

    announce("電源を入れました。システムを起動します。");

    startBoot();

  }

  function powerOff() {

    if (state === "off") return;

    /* 進行中の起動シーケンスを完全に無効化 */
    bootToken++;

    clearTimeout(bootTimer);
    clearTimeout(confirmTimer);
    clearTimeout(statusTimer);

    confirming = false;

    menu.classList.remove("is-confirming");

    stopStars();

    changeState("off");

    soundPowerOff();

    powerFlash.classList.remove("shutdown");

    void powerFlash.offsetWidth;

    powerFlash.classList.add("shutdown");

    announce("電源を切りました。");

  }

  /* -------------------------------------------------------
     POST SEQUENCE
  ------------------------------------------------------- */

  const bootMessages = [
    {
      text: "TEXROOT OS  /  INITIALIZING",
      delay: 230,
      bright: true
    },
    {
      text: "Checking system memory ........ 32768 MB DDR5-5200",
      delay: 220
    },
    {
      text: "CPU : Ryzen 5 8600G ..............",
      delay: 180,
      ok: true
    },
    {
      text: "GPU : RTX 3060 12GB ..............",
      delay: 210,
      ok: true
    },
    {
      text: "Storage : Crucial 1TB ............",
      delay: 250,
      ok: true
    },
    {
      text: "PSU : Antec 80PLUS Gold 750W .....",
      delay: 180,
      ok: true
    },
    {
      text: "Initializing audio processor .....",
      delay: 280,
      ok: true
    },
    {
      text: "Loading 3D menu components .......",
      delay: 240,
      ok: true
    },
    {
      text: "Connecting remote terminal .......",
      delay: 270,
      ok: true
    },
    {
      text: "SYSTEM ONLINE. WELCOME TO TEXROOT.",
      delay: 400,
      bright: true
    }
  ];

  function startBoot() {

    const token = ++bootToken;

    let index = 0;

    bootLines.replaceChildren();

    bootFill.style.width = "0%";
    bootPercent.textContent = "00%";

    const cursor = document.createElement("span");

    cursor.className = "boot-cursor";

    bootLines.appendChild(cursor);

    function nextLine() {

      if (token !== bootToken || state !== "boot") return;

      if (index >= bootMessages.length) {

        bootTimer = setTimeout(() => {

          if (token !== bootToken || state !== "boot") return;

          finishBoot();

        }, 360);

        return;
      }

      const message = bootMessages[index];

      const line = document.createElement("div");

      line.className = "boot-line";

      const text = document.createElement("span");

      text.textContent = message.text;

      if (message.bright) {
        text.className = "bright";
      }

      line.appendChild(text);

      if (message.ok) {

        const ok = document.createElement("span");

        ok.className = "ok";
        ok.textContent = " [OK]";

        line.appendChild(ok);

      }

      bootLines.insertBefore(line, cursor);

      bootLines.scrollTop = bootLines.scrollHeight;

      const percent = Math.round(
        ((index + 1) / bootMessages.length) * 100
      );

      bootFill.style.width = `${percent}%`;

      bootPercent.textContent =
        `${String(percent).padStart(2, "0")}%`;

      soundBootTick();

      index++;

      bootTimer = setTimeout(nextLine, message.delay);

    }

    bootTimer = setTimeout(nextLine, 420);

  }

  function skipBoot() {

    if (state !== "boot") return;

    bootToken++;
    clearTimeout(bootTimer);
    suppressClickUntil = Date.now() + 700;

    finishBoot();

  }

  function finishBoot() {

    changeState("on");

    soundReady();

    startStars();

    /*
      リングが奥から回り込んで定位置に収まる起動演出。
    */

    ring.style.transition = "none";
    ring.style.transform = `rotateY(${angleStep * 1.65}deg)`;

    void ring.offsetWidth;

    requestAnimationFrame(() => {

      if (state !== "on") return;

      ring.style.transition = reducedMotion
        ? "transform .2s ease"
        : "transform 1.45s cubic-bezier(.15,.82,.18,1)";

      ring.style.transform =
        `rotateY(${-rotationIndex * angleStep}deg)`;

    });

    announce(`起動しました。${items[selected].title} を選択中です。`);

  }

  /* -------------------------------------------------------
     3D CAROUSEL CONTROL
  ------------------------------------------------------- */

  function updateSelection(animate = true, distance = 1) {

    const duration = Math.min(
      1.35,
      .78 + Math.abs(distance) * .13
    );

    if (!animate) {

      ring.style.transition = "none";

    } else {

      ring.style.transition = reducedMotion
        ? "transform .2s ease"
        : `transform ${duration}s cubic-bezier(.19,.79,.16,1)`;

    }

    ring.style.transform =
      `rotateY(${-rotationIndex * angleStep}deg)`;

    cards.forEach((card, index) => {

      card.classList.toggle("active", index === selected);

    });

    itemButtons.forEach((button, index) => {

      const isSelected = index === selected;

      button.classList.toggle("selected", isSelected);

      button.setAttribute(
        "aria-pressed",
        String(isSelected)
      );

    });

    indicators.forEach((dot, index) => {

      dot.classList.toggle("active", index === selected);

    });

    currentIndex.textContent = formatIndex(selected);

    reserveButton.href = items[selected].url;

    if (state === "on") {

      setStatus(`${items[selected].title} を選択中`);

    }

  }

  function cancelConfirmation() {

    clearTimeout(confirmTimer);
    clearTimeout(statusTimer);

    confirming = false;

    menu.classList.remove("is-confirming");

  }

  function selectItem(index) {

    if (state !== "on") return;

    cancelConfirmation();

    const target = normalize(index);

    /*
      最短経路を計算。
      例:
      YouTube → マシュマロは6枚分ではなく逆方向へ1枚分。
    */

    let difference = target - selected;

    if (difference > count / 2) {
      difference -= count;
    }

    if (difference < -count / 2) {
      difference += count;
    }

    rotationIndex += difference;

    selected = target;

    updateSelection(true, difference);

    soundSelect(selected);

    announce(`${items[selected].title} を選択しました。`);

  }

  function moveSelection(direction) {

    if (state !== "on") return;

    selectItem(selected + direction);

  }

  /* -------------------------------------------------------
     RESERVE / 決定演出
  ------------------------------------------------------- */

  function confirmSelection() {

    if (state !== "on" || confirming) return;

    confirming = true;

    const item = items[selected];

    pressEffect(reserveButton, 210);

    soundConfirm();

    menu.classList.remove("is-confirming");

    void menu.offsetWidth;

    confirmToast.textContent =
      `✓  ${item.title} を予約しました`;

    menu.classList.add("is-confirming");

    setStatus("予約完了 ✓");

    announce(`${item.title} を予約しました。`);

    confirmTimer = setTimeout(() => {

      menu.classList.remove("is-confirming");

      confirming = false;

      if (state === "on") {
        setStatus(`${items[selected].title} を選択中`);
      }

    }, 1750);

    /* 決定は即・新規タブ。予約演出で遷移を遅らせない */
    window.open(item.url, "_blank", "noopener");

  }

  /* -------------------------------------------------------
     TOUCH RIPPLE
  ------------------------------------------------------- */

  function createRipple(button, event) {

    const bounds = button.getBoundingClientRect();

    const ripple = document.createElement("span");

    ripple.className = "tap-ripple";

    const x = event.clientX
      ? (event.clientX - bounds.left) / bounds.width
      : .5;

    const y = event.clientY
      ? (event.clientY - bounds.top) / bounds.height
      : .5;

    ripple.style.left = `${x * 100}%`;
    ripple.style.top = `${y * 100}%`;

    button.appendChild(ripple);

    setTimeout(() => ripple.remove(), 650);

  }

  /* -------------------------------------------------------
     STARFIELD / モニター内部だけのパーティクル
  ------------------------------------------------------- */

  const canvas = $("#stars");
  const ctx = canvas.getContext("2d");

  let starFrame = null;
  let stars = [];
  let canvasWidth = 0;
  let canvasHeight = 0;
  let lastTime = 0;

  function resizeCanvas() {

    if (!ctx || state !== "on") return;

    const bounds = canvas.getBoundingClientRect();

    const ratio = Math.min(
      2,
      window.devicePixelRatio || 1
    );

    canvasWidth = canvas.clientWidth || bounds.width;
    canvasHeight = canvas.clientHeight || bounds.height;

    canvas.width = Math.max(1, Math.floor(canvasWidth * ratio));
    canvas.height = Math.max(1, Math.floor(canvasHeight * ratio));

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    const starCount = Math.max(
      36,
      Math.min(
        150,
        Math.round(canvasWidth * canvasHeight / 2300)
      )
    );

    stars = Array.from({ length: starCount }, () => ({

      x: Math.random() * canvasWidth,
      y: Math.random() * canvasHeight,

      size: Math.random() * 1.2 + .24,

      speed: Math.random() * .12 + .02,
      phase: Math.random() * Math.PI * 2,
      opacity: Math.random() * .55 + .15,

      hue: Math.random() > .75
        ? "158,225,255"
        : "222,174,255"

    }));

  }

  function renderStars(time = 0) {

    if (state !== "on" || !ctx) return;

    const delta = lastTime
      ? Math.min(2.5, (time - lastTime) / 16.67)
      : 1;

    lastTime = time;

    ctx.clearRect(0, 0, canvasWidth, canvasHeight);

    for (const star of stars) {

      if (!reducedMotion) {

        star.y -= star.speed * delta;

        star.x += Math.sin(
          time * .0003 + star.phase
        ) * .035 * delta;

        if (star.y < -4) {
          star.y = canvasHeight + 4;
          star.x = Math.random() * canvasWidth;
        }

      }

      const twinkle = reducedMotion
        ? .8
        : .62 + Math.sin(time * .0017 + star.phase) * .38;

      const alpha = star.opacity * twinkle;

      ctx.beginPath();

      ctx.fillStyle = `rgba(${star.hue},${alpha})`;

      ctx.arc(
        star.x,
        star.y,
        star.size,
        0,
        Math.PI * 2
      );

      ctx.fill();

      if (star.size > 1.2) {

        ctx.beginPath();

        ctx.fillStyle =
          `rgba(${star.hue},${alpha * .12})`;

        ctx.arc(
          star.x,
          star.y,
          star.size * 3.2,
          0,
          Math.PI * 2
        );

        ctx.fill();

      }

    }

    if (!reducedMotion) {

      starFrame = requestAnimationFrame(renderStars);

    }

  }

  function startStars() {

    stopStars();

    resizeCanvas();

    lastTime = 0;

    renderStars();

  }

  function stopStars() {

    if (starFrame !== null) {

      cancelAnimationFrame(starFrame);
      starFrame = null;

    }

  }

  const screenObserver = "ResizeObserver" in window
    ? new ResizeObserver(() => {

        if (state === "on") {

          resizeCanvas();

          if (reducedMotion) {
            renderStars();
          }

        }

      })
    : null;

  if (screenObserver) {
    screenObserver.observe(screen);
  } else {
    window.addEventListener("resize", resizeCanvas);
  }

  /* -------------------------------------------------------
     INPUT / ボタン操作
  ------------------------------------------------------- */

  /*
    タップはpointerdown即応（click発火待ちにしない）。
    3D変形した端末では押下中の変形でpointerupのhit先がずれ、
    clickがボタンに届かないことがあるため。
    後続clickは二重発火防止で握りつぶす（支援技術の単独clickは通す）。
  */
  function bindPress(element, handler) {

    element.addEventListener("pointerdown", (event) => {
      if (event.button !== undefined && event.button > 0) return;
      element.dataset.pressAt = String(Date.now());
      handler(event);
    });

    element.addEventListener("click", (event) => {
      event.preventDefault();
      if (Date.now() - Number(element.dataset.pressAt || 0) < 700) return;
      handler(event);
    });

  }

  bindPress(powerButton, togglePower);

  bindPress(prevButton, () => {
    moveSelection(-1);
  });

  bindPress(nextButton, () => {
    moveSelection(1);
  });

  bindPress(reserveButton, () => {
    confirmSelection();
  });

  /* 起動スキップ: クリック/タップ（電源ボタン以外）。入力をメニューに漏らさない */
  document.addEventListener("pointerdown", (event) => {

    if (state !== "boot") return;
    if (event.target.closest("#powerButton")) return;

    event.preventDefault();
    event.stopPropagation();
    skipBoot();

  }, true);

  document.addEventListener("click", (event) => {

    if (Date.now() < suppressClickUntil) {
      event.preventDefault();
      event.stopPropagation();
    }

  }, true);

  /* -------------------------------------------------------
     SWIPE / モニターを指で左右に払って回転
  ------------------------------------------------------- */

  let swipeStart = null;

  screen.style.touchAction = "none";

  screen.addEventListener("pointerdown", (event) => {

    if (state !== "on") return;

    if (event.target.closest("button")) return;

    if (!event.isPrimary) return;

    swipeStart = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      time: performance.now()
    };

    try {
      screen.setPointerCapture(event.pointerId);
    } catch (error) {}

  });

  screen.addEventListener("pointerup", (event) => {

    if (!swipeStart) return;

    if (event.pointerId !== swipeStart.id) return;

    const dx = event.clientX - swipeStart.x;
    const dy = event.clientY - swipeStart.y;
    const duration = performance.now() - swipeStart.time;

    swipeStart = null;

    if (state !== "on") return;

    const threshold = Math.min(
      58,
      screen.clientWidth * .09
    );

    if (
      Math.abs(dx) > threshold &&
      Math.abs(dx) > Math.abs(dy) * 1.3 &&
      duration < 1000
    ) {

      moveSelection(dx < 0 ? 1 : -1);

    }

  });

  screen.addEventListener("pointercancel", () => {
    swipeStart = null;
  });

  /* -------------------------------------------------------
     KEYBOARD

     P / Space : 電源
     1〜7      : 項目の直接選択
     ← ↑      : 前
     → ↓      : 次
     Enter     : 予約
     Escape    : 電源OFF
  ------------------------------------------------------- */

  let lastArrowTime = 0;

  window.addEventListener("keydown", (event) => {

    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    const key = event.key;

    /* Tab移動でフォーカスされた操作部の標準操作 */

    if (
      (key === "Enter" || key === " ") &&
      event.target.matches("button:focus-visible, a:focus-visible")
    ) {

      event.preventDefault();

      if (!event.repeat) {

        if (event.target === powerButton) {
          togglePower();
        } else if (event.target === reserveButton) {
          confirmSelection();
        } else if (event.target === prevButton) {
          moveSelection(-1);
        } else if (event.target === nextButton) {
          moveSelection(1);
        } else if (event.target.dataset.index !== undefined) {
          selectItem(Number(event.target.dataset.index));
        }

      }

      return;
    }

    /* 起動スキップ: キー（P / Escape は電源OFFを優先）。入力をメニューに漏らさない */
    if (state === "boot") {

      if (key.toLowerCase() === "p" || key === "Escape") {
        event.preventDefault();
        if (!event.repeat) powerOff();
        return;
      }

      event.preventDefault();
      if (!event.repeat) skipBoot();
      return;

    }

    if (
      key.toLowerCase() === "p" ||
      key === " "
    ) {

      event.preventDefault();

      if (!event.repeat) {
        togglePower();
      }

      return;
    }

    if (key === "Escape") {

      if (state !== "off") {

        event.preventDefault();

        powerOff();

      }

      return;
    }

    /*
      電源OFFのときはEnterで起動可能。
      電源ONのときはEnterで予約。
    */

    if (key === "Enter") {

      event.preventDefault();

      if (event.repeat) return;

      if (state === "off") {
        powerOn();
      } else if (state === "on") {
        confirmSelection();
      }

      return;
    }

    if (state !== "on") return;

    if (/^[1-7]$/.test(key)) {

      event.preventDefault();

      if (!event.repeat) {
        selectItem(Number(key) - 1);
      }

      return;
    }

    if (
      key === "ArrowLeft" ||
      key === "ArrowRight" ||
      key === "ArrowUp" ||
      key === "ArrowDown"
    ) {

      event.preventDefault();

      const now = performance.now();

      if (event.repeat && now - lastArrowTime < 160) {
        return;
      }

      lastArrowTime = now;

      if (key === "ArrowLeft" || key === "ArrowUp") {
        moveSelection(-1);
      } else {
        moveSelection(1);
      }

    }

  });

  /* -------------------------------------------------------
     PAGE VISIBILITY
  ------------------------------------------------------- */

  document.addEventListener("visibilitychange", () => {

    if (document.hidden) {

      stopStars();

    } else if (state === "on") {

      startStars();

    }

  });

  /* -------------------------------------------------------
     INITIALIZE
  ------------------------------------------------------- */

  buildInterface();

  changeState("off");

})();
