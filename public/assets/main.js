"use strict";

/* =========================================================
   1. LINK DATA

   実際のリンク集として使用する場合は、ここを変更する。
========================================================= */

const ITEMS = [
    { name: "YouTube", url: "https://www.youtube.com/@tatudragon-crewmate", icon: "icon-1" },
    { name: "Instagram", url: "https://www.instagram.com/tatudrag0n/", icon: "icon-2" },
    { name: "X", url: "https://x.com/tatudrag0n", icon: "icon-3", dark: true },
    { name: "Github", url: "https://github.com/tatudrag0n", icon: "icon-4", dark: true },
    { name: "Mifron", url: "https://mifron.mct-official.com/", image: "assets/mifron-logo.webp?v=20261219ay" },
    { name: "Crewmate", url: "https://crewmate.mct-official.com/", image: "assets/crewmate-logo.webp?v=20261219ay", plate: true },
    { name: "マシュマロ", url: "https://marshmallow-qa.com/imi7x2dop3qdpsz", icon: "icon-7", dark: true }
];

/* =========================================================
   2. CONFIGURATION
========================================================= */

const CONFIG = {
    // カルーセルの半径（em）
    ringRadius: 27.5,

    // ばね定数
    springStiffness: 150,

    // 減衰係数
    springDamping: 21,

    // 浮遊範囲（em）
    floatingHeight: 0.42,

    // 浮遊速度
    floatingSpeed: 1.0,

    // 選択パネルが手前に迫り出す量（em）
    pushDepth: 1.9,

    // 起動時間（ミリ秒）
    bootDuration: 4200,

    // 決定後の遷移までの時間
    navigationDelay: 0,

    // 効果音の音量
    volume: 0.18
};

const ITEM_COUNT = ITEMS.length;
const ANGLE_STEP = 360 / ITEM_COUNT;

const reducedMotion = { matches: false }; // モーション常時有効（本人のPCで動くことが必須）

/* =========================================================
   3. DOM REFERENCES
========================================================= */

const $ = (id) => document.getElementById(id);

const dom = {
    body: document.body,

    screenContent: $("screenContent"),
    bootScreen: $("bootScreen"),
    bootText: $("bootText"),
    bootFill: $("bootFill"),
    bootPercent: $("bootPercent"),

    menuScreen: $("menuScreen"),
    scene3d: $("scene3d"),
    menuDots: $("menuDots"),
    menuClock: $("menuClock"),
    currentCount: $("currentCount"),

    itemGrid: $("itemGrid"),
    terminalStatus: $("terminalStatus"),
    terminalMessage: $("terminalMessage"),

    powerButton: $("powerButton"),
    reserveButton: $("reserveButton"),

    confirmOverlay: $("confirmOverlay"),
    confirmTitle: $("confirmTitle"),

    accessibilityStatus: $("accessibilityStatus"),

    blackout: $("blackout"),
    speedGlow: $("speedGlow"),
    floorGrid: $("floorGrid"),
    deskGrid: $("deskGrid")
};

/* =========================================================
   4. STATE
========================================================= */

let state = "off";
let selectedIndex = 0;

// 回転角度は360度で切らない。
// これにより 7 → 1 の移動も最短経路で回転できる。
let currentAngle = 0;
let targetAngle = 0;
let angularVelocity = 0;

let lastFrameTime = 0;
let menuOpenedAt = -10; // メニュー登場演出の開始時刻（秒）
let popAt = -10; // 選択パネルの跳ね演出の開始時刻（秒）
let confirmAt = -10; // 予約した瞬間の迫り出し開始時刻（秒）
let completingBoot = false;
let bootTimers = [];
let lastSelectSoundAt = 0;
let roomPulseTimer = null;
let animationFrame = null;
let bootAnimationFrame = null;

let bootStartTime = 0;
let bootLineIndex = 0;

let shutdownTimer = null;
let confirmTimer = null;
let navigationTimer = null;
let confirmLocked = false;

const cards = [];
const itemButtons = [];
const dots = [];

/* =========================================================
   5. HELPERS
========================================================= */

function pad(value) {
    return String(value).padStart(2, "0");
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function modulo(value, size) {
    return ((value % size) + size) % size;
}

function svgIcon(symbolId) {
    return `
        <svg viewBox="0 0 64 64" aria-hidden="true">
            <use href="#${symbolId}"></use>
        </svg>
    `;
}

function itemIcon(item) {
    if (item.image) {
        const img = `<img src="${item.image}" alt="" aria-hidden="true">`;
        return item.plate ? `<span class="logo-plate">${img}</span>` : img;
    }
    return svgIcon(item.icon);
}

function escapeHTML(value) {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function announce(message) {
    dom.accessibilityStatus.textContent = message;
}

/* =========================================================
   6. WEB AUDIO SYNTHESIZER
========================================================= */

let audioContext = null;
let masterGain = null;

function initializeAudio() {
    const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) {
        return;
    }

    try {
        if (!audioContext) {
            audioContext = new AudioContextClass();

            masterGain = audioContext.createGain();
            masterGain.gain.value = CONFIG.volume;

            const compressor =
                audioContext.createDynamicsCompressor();

            compressor.threshold.value = -20;
            compressor.knee.value = 12;
            compressor.ratio.value = 4;
            compressor.attack.value = 0.003;
            compressor.release.value = 0.18;

            masterGain.connect(compressor);
            compressor.connect(audioContext.destination);
        }

        if (audioContext.state === "suspended") {
            audioContext.resume().catch(() => {});
        }
    } catch (error) {
        // 音声が利用できなくても操作自体は継続する
        console.warn("Web Audio is unavailable.", error);
    }
}

/**
 * シンプルなシンセサイザー。
 * 周波数、波形、音量、ピッチ変化を指定する。
 */
function tone({
    frequency = 440,
    endFrequency = frequency,
    duration = 0.1,
    delay = 0,
    volume = 0.4,
    type = "sine",
    attack = 0.005
} = {}) {
    if (!audioContext || !masterGain) {
        return;
    }

    const start = audioContext.currentTime + delay;
    const end = start + duration;

    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();

    oscillator.type = type;

    oscillator.frequency.setValueAtTime(
        frequency,
        start
    );

    oscillator.frequency.exponentialRampToValueAtTime(
        Math.max(1, endFrequency),
        end
    );

    gain.gain.setValueAtTime(0.0001, start);

    gain.gain.exponentialRampToValueAtTime(
        Math.max(0.0001, volume),
        start + Math.min(attack, duration * 0.4)
    );

    gain.gain.exponentialRampToValueAtTime(
        0.0001,
        end
    );

    oscillator.connect(gain);
    gain.connect(masterGain);

    oscillator.start(start);
    oscillator.stop(end + 0.02);

    oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
    };
}

const sound = {

    powerOn() {
        initializeAudio();

        tone({
            frequency: 170,
            endFrequency: 520,
            duration: 0.18,
            volume: 0.46,
            type: "triangle"
        });

        tone({
            frequency: 660,
            endFrequency: 880,
            duration: 0.23,
            delay: 0.11,
            volume: 0.42
        });

        tone({
            frequency: 1320,
            duration: 0.24,
            delay: 0.19,
            volume: 0.18
        });
    },

    powerOff() {
        initializeAudio();

        tone({
            frequency: 830,
            endFrequency: 320,
            duration: 0.19,
            volume: 0.38
        });

        tone({
            frequency: 320,
            endFrequency: 72,
            duration: 0.32,
            delay: 0.09,
            volume: 0.45,
            type: "triangle"
        });
    },

    bootComplete() {
        tone({
            frequency: 523.25,
            duration: 0.13,
            volume: 0.25,
            type: "triangle"
        });

        tone({
            frequency: 783.99,
            duration: 0.2,
            delay: 0.08,
            volume: 0.32
        });

        tone({
            frequency: 1046.5,
            duration: 0.28,
            delay: 0.16,
            volume: 0.24
        });
    },

    select(index) {
        initializeAudio();

        // 連打で音が積み上がらないよう60ms以内の再発火は捨てる
        const nowMs = performance.now();
        if (nowMs - lastSelectSoundAt < 60) return;
        lastSelectSoundAt = nowMs;

        const notes = [
            659.25,
            739.99,
            783.99,
            880.00,
            987.77,
            1046.50,
            1174.66
        ];

        const frequency = notes[index % notes.length];

        tone({
            frequency,
            endFrequency: frequency * 1.075,
            duration: 0.085,
            volume: 0.38,
            type: "sine"
        });

        tone({
            frequency: frequency * 2,
            duration: 0.043,
            volume: 0.095,
            type: "triangle"
        });

        // 動きのアタックと同期する低域の打撃
        tone({
            frequency: 74,
            endFrequency: 46,
            duration: 0.07,
            volume: 0.55,
            type: "triangle",
            attack: 0.003
        });
    },

    confirm() {
        initializeAudio();

        const notes = [
            523.25,
            659.25,
            783.99,
            1046.50
        ];

        notes.forEach((frequency, index) => {
            tone({
                frequency,
                duration: 0.24,
                delay: index * 0.065,
                volume: 0.36,
                type: "sine"
            });
        });

        tone({
            frequency: 1567.98,
            duration: 0.38,
            delay: 0.22,
            volume: 0.11,
            type: "triangle"
        });
    }
};

/* =========================================================
   7. PERSPECTIVE GRID
========================================================= */

function drawLine(svg, x1, y1, x2, y2, stroke, width) {
    const svgNS = "http://www.w3.org/2000/svg";

    const line = document.createElementNS(svgNS, "line");

    line.setAttribute("x1", x1);
    line.setAttribute("y1", y1);
    line.setAttribute("x2", x2);
    line.setAttribute("y2", y2);
    line.setAttribute("stroke", stroke);
    line.setAttribute("stroke-width", width);

    svg.appendChild(line);
}

function createPerspectiveGrids() {

    // モニター内グリッド
    const floor = dom.floorGrid;

    for (let i = -24; i <= 24; i++) {
        drawLine(
            floor,
            500 + i * 14,
            0,
            500 + i * 103,
            320,
            "rgba(150, 192, 126, 0.15)",
            0.8
        );
    }

    for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        const y = Math.pow(t, 2.35) * 320;

        drawLine(
            floor,
            0,
            y,
            1000,
            y,
            `rgba(150, 192, 126, ${0.06 + t * 0.13})`,
            0.8
        );
    }

    // 実空間側の机
    const desk = dom.deskGrid;

    for (let i = -14; i <= 14; i++) {
        const x = i * 102;

        drawLine(
            desk,
            1100 + x,
            0,
            1100 + x * 3.55,
            750,
            "rgba(0, 0, 0, 0.65)",
            2
        );

        drawLine(
            desk,
            1102 + x,
            0,
            1102 + x * 3.55,
            750,
            "rgba(230, 220, 190, 0.09)",
            1
        );
    }

    for (let i = 0; i < 7; i++) {
        const y = Math.pow(i / 7, 1.9) * 750;

        drawLine(
            desk,
            0,
            y,
            2200,
            y,
            "rgba(0, 0, 0, 0.25)",
            2
        );
    }
}

/* =========================================================
   8. CREATE 3D PANELS
========================================================= */

function createCards() {
    ITEMS.forEach((item, index) => {

        const slot = document.createElement("div");
        slot.className = "slot";

        // 各slotの原点がリング上に移動する。
        // パネル、影、背面、厚みは同じ3D座標系を共有。
        slot.innerHTML = `
            <div class="card-shadow"></div>

            <div class="card-floating">

                <div
                    class="card"
                    role="button"
                    aria-label="${escapeHTML(item.name)}を選択"
                    aria-pressed="false"
                    tabindex="-1"
                >

                    <!-- 表面 -->
                    <div class="card-face card-front">

                        <div class="card-top">
                            <span class="card-number">
                                ${pad(index + 1)}
                            </span>

                            <span class="card-ticks">
                                <i></i><i></i><i></i>
                            </span>
                        </div>

                        <div class="card-icon${item.dark ? " icon-dark" : ""}">
                            ${itemIcon(item)}
                        </div>

                        <div class="card-bottom">

                            <div class="card-rule"></div>

                            <div class="card-name">
                                <span>${escapeHTML(item.name)}</span>

                                <span class="card-arrow">
                                    <svg viewBox="0 0 24 24">
                                        <use href="#icon-arrow"></use>
                                    </svg>
                                </span>
                            </div>

                            

                        </div>

                    </div>

                    <!-- 背面 -->
                    <div class="card-face card-back">

                        <div class="card-back-inner">

                            <div class="back-stripe"></div>

                            <div class="back-logo">
                                ${svgIcon("icon-logo")}
                            </div>

                            <div class="back-text">TEXROOT</div>

                            <div class="back-serial">
                                TEXROOT / ${pad(index + 1)}
                            </div>

                        </div>

                    </div>

                    <!-- 厚み -->
                    <div class="card-edge left"></div>
                    <div class="card-edge right"></div>
                    <div class="card-edge top"></div>
                    <div class="card-edge bottom"></div>

                </div>

            </div>
        `;

        const card = slot.querySelector(".card");
        const floating = slot.querySelector(".card-floating");
        const shadow = slot.querySelector(".card-shadow");

        card.addEventListener("pointerdown", () => {
            if (state !== "on") {
                return;
            }

            if (selectedIndex === index) {
                confirmSelection();
            } else {
                selectItem(index);
            }
        });

        dom.scene3d.appendChild(slot);

        cards.push({
            slot,
            card,
            floating,
            shadow,
            phase: index * 1.27,
            selMix: index === 0 ? 1 : 0,
            // 互いに割り切れない周期で待機中の生命感を作る
            period: [7.1, 9.3, 11.7, 8.3, 10.9, 7.9, 12.7][index % 7]
        });
    });
}

/* =========================================================
   9. CREATE TABLET ITEMS
========================================================= */

function createTabletItems() {
    ITEMS.forEach((item, index) => {

        const button = document.createElement("button");

        button.type = "button";
        button.className = "item-button";
        button.disabled = true;

        button.setAttribute(
            "aria-label",
            `${index + 1}番 ${item.name}`
        );

        button.setAttribute("aria-pressed", "false");

        button.innerHTML = `
            <span class="item-button-number">
                ${pad(index + 1)}
            </span>

            <span class="item-button-icon${item.dark ? " icon-dark" : ""}">
                ${itemIcon(item)}
            </span>

            <span class="item-button-title">
                ${escapeHTML(item.name)}
            </span>
        `;

        button.addEventListener("pointerdown", (event) => {
            event.preventDefault();
            selectItem(index);
        });
        button.addEventListener("click", (event) => {
            if (event.detail !== 0) event.preventDefault();
            else selectItem(index);
        });

        dom.itemGrid.appendChild(button);
        itemButtons.push(button);

        const dot = document.createElement("span");
        dot.className = "menu-dot";

        dom.menuDots.appendChild(dot);
        dots.push(dot);
    });

    // 4×2グリッドの空き領域
    const empty = document.createElement("div");
    empty.className = "grid-empty";
    empty.setAttribute("aria-hidden", "true");
    empty.innerHTML = "<span>···</span>";

    dom.itemGrid.appendChild(empty);
}

/* =========================================================
   10. UPDATE UI
========================================================= */

function updateSelectionUI() {
    cards.forEach((entry, index) => {
        const active = index === selectedIndex;

        entry.slot.classList.toggle("selected", active);

        entry.card.setAttribute(
            "aria-pressed",
            String(active)
        );
    });

    itemButtons.forEach((button, index) => {
        const active = index === selectedIndex;

        button.classList.toggle("selected", active);

        button.setAttribute(
            "aria-pressed",
            String(active)
        );
    });

    dots.forEach((dot, index) => {
        dot.classList.toggle(
            "active",
            index === selectedIndex
        );
    });


    if (state === "on" && !confirmLocked) {
        dom.terminalMessage.textContent =
            `${ITEMS[selectedIndex].name}`;
    }
}

function updatePowerUI() {
    dom.body.dataset.state = state;

    const powered = state !== "off";
    const ready = state === "on";

    dom.powerButton.setAttribute(
        "aria-pressed",
        String(powered)
    );

    dom.powerButton.setAttribute(
        "aria-label",
        powered
            ? "モニターの電源を切る"
            : "モニターの電源を入れる"
    );

    dom.reserveButton.disabled = !ready;

    itemButtons.forEach(button => {
        button.disabled = !ready;
    });

    if (state === "off") {
        dom.terminalStatus.textContent = "STANDBY";
        dom.terminalMessage.textContent = "";
    }

    if (state === "boot") {
        dom.terminalStatus.textContent = "BOOTING";
        dom.terminalMessage.textContent =
            "";
    }

    if (state === "on") {
        dom.terminalStatus.textContent = "ONLINE";
        updateSelectionUI();
    }
}

/* =========================================================
   11. SELECTION / SHORTEST ROUTE
========================================================= */

function pulseRoom() {
    dom.body.classList.remove("room-pulse");
    void dom.body.offsetWidth;
    dom.body.classList.add("room-pulse");
    clearTimeout(roomPulseTimer);
    roomPulseTimer = setTimeout(() => {
        dom.body.classList.remove("room-pulse");
    }, 320);
}

function selectItem(index, playSound = true) {
    if (state !== "on" || confirmLocked) {
        return;
    }

    index = modulo(index, ITEM_COUNT);

    let difference = index - selectedIndex;

    // 7番から1番へ移るとき6枚分逆回転しないようにする。
    if (difference > ITEM_COUNT / 2) {
        difference -= ITEM_COUNT;
    }

    if (difference < -ITEM_COUNT / 2) {
        difference += ITEM_COUNT;
    }

    selectedIndex = index;
    popAt = performance.now() / 1000;

    targetAngle -= difference * ANGLE_STEP;

    if (reducedMotion.matches) {
        currentAngle = targetAngle;
        angularVelocity = 0;
    }

    if (playSound) {
        sound.select(index);
    }

    pulseRoom();

    updateSelectionUI();

    announce(`${ITEMS[index].name}を選択`);
}

function selectNext() {
    selectItem(selectedIndex + 1);
}

function selectPrevious() {
    selectItem(selectedIndex - 1);
}

/* =========================================================
   12. SPRING PHYSICS

   x'' = -k(x - target) - c x'

   currentAngle    : 現在の角度
   targetAngle     : 目標角度
   angularVelocity : 角速度
========================================================= */

function updateSpring(deltaTime) {
    if (reducedMotion.matches) {
        currentAngle = targetAngle;
        angularVelocity = 0;
        return;
    }

    // タブ復帰時などに物理演算が発散しないようにする。
    const dt = Math.min(deltaTime, 0.05);

    // 物理演算を細かく分割してフレームレート差を抑える。
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    const stepTime = dt / steps;

    for (let i = 0; i < steps; i++) {

        const displacement = currentAngle - targetAngle;

        const springForce =
            -CONFIG.springStiffness * displacement;

        const dampingForce =
            -CONFIG.springDamping * angularVelocity;

        const acceleration =
            springForce + dampingForce;

        angularVelocity += acceleration * stepTime;
        currentAngle += angularVelocity * stepTime;
    }

    // 十分に停止した場合は誤差を除去
    if (
        Math.abs(targetAngle - currentAngle) < 0.001 &&
        Math.abs(angularVelocity) < 0.005
    ) {
        currentAngle = targetAngle;
        angularVelocity = 0;
    }
}

/* =========================================================
   13. REAL 3D RENDERING

   rotateY(angle) translateZ(radius)

   各パネルをY軸周りに回転し、
   ローカルZ方向にリング半径分移動させる。
========================================================= */

function renderCarousel(timeSeconds, deltaTime = 1 / 60) {
    cards.forEach((entry, index) => {

        const angle = index * ANGLE_STEP + currentAngle;
        const radians = angle * Math.PI / 180;

        /*
            前方向 = 1
            真横   = 0
            背面   = -1

            CSSのperspectiveが実際の奥行き投影を行う。
            depthは浮遊演出や明るさの補助にのみ使う。
        */
        const depth = Math.cos(radians);

        const frontFactor = (depth + 1) * 0.5;

        /*
            7枚のパネルを本当の3Dリングに配置。

            transformの適用は右から左なので、
            1. Z方向に23em移動
            2. ワールド原点を中心にY回転
        */
        // 選択パネルだけが手前に迫り出す（アタックは速く、収束は滑らかに）
        const selTarget = index === selectedIndex ? 1 : 0;
        entry.selMix += (selTarget - entry.selMix) *
            (1 - Math.exp(-deltaTime * 16));
        if (Math.abs(selTarget - entry.selMix) < 0.001) {
            entry.selMix = selTarget;
        }

        const popT0 = (timeSeconds - popAt) / 0.43;
        const pop0 = (index === selectedIndex && popT0 >= 0 && popT0 < 1)
            ? Math.sin(Math.pow(popT0, 0.7) * Math.PI) * (1 - popT0 * 0.35)
            : 0;

        const confirmT = (timeSeconds - confirmAt) / 0.45;
        const confirmBoost = (index === selectedIndex &&
            confirmT >= 0 && confirmT < 1)
            ? Math.sin(confirmT * Math.PI) * 1.1
            : 0;

        const push = CONFIG.pushDepth * entry.selMix * (1 + pop0 * 0.3) +
            confirmBoost;

        entry.slot.style.transform =
            `rotateY(${angle}deg) ` +
            `translateZ(${CONFIG.ringRadius + push}em)`;

        /*
            個別の浮遊周期。
            sin波を合成して単調な上下運動を避ける。
        */
        const phase =
            timeSeconds * CONFIG.floatingSpeed +
            entry.phase;

        const wave =
            Math.sin(phase) * 0.78 +
            Math.sin(phase * 0.61 + index) * 0.22;

        const floatingOffset = reducedMotion.matches
            ? 0
            : wave * CONFIG.floatingHeight;

        const selectedLift = -1.8 * entry.selMix;

        // 回転中は速度に応じて少し浮き上がる（影も連動する）
        const speedLift =
            Math.min(Math.abs(angularVelocity) / 260, 1) *
            0.55 * frontFactor;

        // 登場演出: 役割の違う3階層（中央=強く跳ねる/隣=中/残り=静かに現れる）
        const distFromCenter = Math.min(
            Math.abs(index - selectedIndex),
            ITEM_COUNT - Math.abs(index - selectedIndex)
        );
        let entryDelay, entryDur, backC, entryDrop, entryFrom;
        if (distFromCenter === 0) {
            entryDelay = 0; entryDur = 0.48; backC = 2.6;
            entryDrop = 9; entryFrom = 0.72;
        } else if (distFromCenter === 1) {
            entryDelay = 0.04; entryDur = 0.5; backC = 1.7;
            entryDrop = 6; entryFrom = 0.8;
        } else {
            entryDelay = 0.06 + distFromCenter * 0.04;
            entryDur = 0.42; backC = 0;
            entryDrop = 2.2; entryFrom = 0.86;
        }
        const entryT = clamp(
            (timeSeconds - menuOpenedAt - entryDelay) / entryDur,
            0, 1
        );
        const entryEase = backC > 0
            ? 1 + (backC + 1) * Math.pow(entryT - 1, 3) +
              backC * Math.pow(entryT - 1, 2)
            : 1 - Math.pow(1 - entryT, 3);
        const entryY = (1 - entryEase) * entryDrop;
        const entryScale = entryFrom + (1 - entryFrom) * entryEase;

        // 待機中の微小ノイズ（パネルごとに違う周期）
        const micro = Math.sin(
            timeSeconds * (Math.PI * 2 / entry.period) + entry.phase * 3.1
        ) * 0.07;

        const floatY = floatingOffset + selectedLift -
            speedLift + entryY - pop0 * 0.45 + micro;
        // 選ばれた1枚が大きく、他は少し引く（主役と引き算）
        const panelScale = entryScale *
            (0.97 + 0.06 * entry.selMix) * (1 + pop0 * 0.05);

        /*
            選択時にごく小さく姿勢を変える。
            奥行きはCSSの透視投影に任せる。
        */
        const tiltX = reducedMotion.matches
            ? 0
            : Math.sin(phase * 0.72) * 1.1;

        const tiltZ = reducedMotion.matches
            ? 0
            : Math.cos(phase * 0.63) * 0.7 +
              clamp(angularVelocity * -0.014, -4.5, 4.5) * frontFactor +
              Math.cos(timeSeconds * (Math.PI * 2 / entry.period) +
                  entry.phase * 2.3) * 0.25;

        entry.floating.style.transform =
            `translateY(${floatY}em) ` +
            `rotateX(${tiltX}deg) ` +
            `rotateZ(${tiltZ}deg) ` +
            `scale(${panelScale})`;

        /*
            浮遊するパネルに対して影は床に固定。
            上昇量に応じて影が広がり、薄くなる。
        */
        const elevation = clamp(
            (-floatY + 0.85) / 1.7,
            0,
            1
        );

        const shadowScale =
            0.92 + elevation * 0.3;

        const shadowOpacity =
            (0.68 - elevation * 0.27) *
            (0.65 + frontFactor * 0.35);

        entry.shadow.style.transform =
            `translateY(9.65em) ` +
            `rotateX(90deg) ` +
            `scale(${shadowScale})`;

        const op = (Math.round(shadowOpacity * 50) / 50).toFixed(2);
        if (entry._op !== op) { entry._op = op; entry.shadow.style.opacity = op; }
    });

    // 回転の勢いを床の光で可視化（速く回すほど光る=操作の報酬）
    const omega = clamp(Math.abs(angularVelocity) / 320, 0, 1);
    const glowOp = (Math.round(omega * omega * 0.55 * 25) / 25).toFixed(2);
    if (renderCarousel._glow !== glowOp) {
        renderCarousel._glow = glowOp;
        dom.speedGlow.style.opacity = glowOp;
        dom.speedGlow.style.transform =
            `translateX(-50%) scaleX(${1 + omega * 0.35})`;
    }
}

function animationLoop(timestamp) {
    if (state !== "on") {
        animationFrame = null;
        return;
    }

    if (!lastFrameTime) {
        lastFrameTime = timestamp;
    }

    const deltaTime =
        (timestamp - lastFrameTime) / 1000;

    lastFrameTime = timestamp;

    updateSpring(deltaTime);
    renderCarousel(timestamp / 1000, Math.min(deltaTime, 0.05));

    animationFrame =
        requestAnimationFrame(animationLoop);
}

function startCarouselAnimation() {
    stopCarouselAnimation();

    lastFrameTime = 0;

    renderCarousel(performance.now() / 1000);

    animationFrame =
        requestAnimationFrame(animationLoop);
}

function stopCarouselAnimation() {
    if (animationFrame !== null) {
        cancelAnimationFrame(animationFrame);
        animationFrame = null;
    }
}

/* =========================================================
   14. POST BOOT SEQUENCE
========================================================= */

const BOOT_LINES = [
    { at: 0.02, text: "TEXROOT Firmware 2.4.1" },
    { at: 0.10, text: "" },
    { at: 0.16, text: "CPU : AMD Ryzen 5 8600G" },
    { at: 0.28, text: "Memory Test : 32768 MB DDR5-5200 ............ OK" },
    { at: 0.40, text: "Detecting devices ..." },
    { at: 0.50, text: "  GPU : NVIDIA GeForce RTX 3060 12GB ......... OK" },
    { at: 0.60, text: "  SSD : Crucial 1TB .......................... OK" },
    { at: 0.70, text: "  PSU : Antec 80PLUS Gold 750W ............... OK" },
    { at: 0.79, text: "  USB Keyboard ............................... OK" },
    { at: 0.88, text: "Boot device : Crucial 1TB SSD" },
    { at: 0.95, text: "SYSTEM READY." }
];

function appendBootLine(text) {
    const line = document.createElement("div");

    line.className = "boot-line";

    if (text.endsWith("OK")) {
        line.append(
            document.createTextNode(text.slice(0, -2))
        );

        const status = document.createElement("span");

        status.className = "boot-ok";
        status.textContent = "OK";

        line.appendChild(status);
    } else {
        line.textContent = text;
    }

    const cursor = dom.bootText.querySelector(".boot-cursor");

    if (cursor) {
        cursor.remove();
    }

    dom.bootText.appendChild(line);

    const nextCursor = document.createElement("span");
    nextCursor.className = "boot-cursor";

    dom.bootText.appendChild(nextCursor);

    dom.bootText.scrollTop = dom.bootText.scrollHeight;
}

function bootLoop(timestamp) {
    if (state !== "boot") {
        return;
    }

    const elapsed = timestamp - bootStartTime;

    const progress = clamp(
        elapsed / CONFIG.bootDuration,
        0,
        1
    );

    while (
        bootLineIndex < BOOT_LINES.length &&
        progress >= BOOT_LINES[bootLineIndex].at
    ) {
        appendBootLine(
            BOOT_LINES[bootLineIndex].text
        );

        bootLineIndex++;
    }

    const percentage = Math.floor(progress * 100);

    dom.bootFill.style.width = `${percentage}%`;

    dom.bootPercent.textContent =
        String(percentage).padStart(3, "0") + "%";

    if (progress >= 1) {
        bootAnimationFrame = null;
        completeBoot();
        return;
    }

    bootAnimationFrame =
        requestAnimationFrame(bootLoop);
}

function startBoot() {
    dom.bootScreen.hidden = false;
    dom.menuScreen.hidden = true;

    dom.bootText.replaceChildren();

    dom.bootFill.style.width = "0%";
    dom.bootPercent.textContent = "000%";

    bootLineIndex = 0;
    bootStartTime = performance.now();

    bootAnimationFrame =
        requestAnimationFrame(bootLoop);
}

function skipBoot() {
    if (state !== "boot" || completingBoot) return;
    if (bootAnimationFrame !== null) {
        cancelAnimationFrame(bootAnimationFrame);
        bootAnimationFrame = null;
    }
    completeBoot(true);
}

// ため→白飛び→暗転と無音→登場、の3拍で開く
function completeBoot(skipped = false) {
    if (state !== "boot" || completingBoot) {
        return;
    }
    completingBoot = true;

    const flashMs = skipped ? 0 : 80;
    const darkMs = skipped ? 110 : 190;

    if (!skipped) {
        dom.bootScreen.classList.add("flash");
    }

    bootTimers.push(setTimeout(() => {
        dom.blackout.style.opacity = "1";

        bootTimers.push(setTimeout(() => {
            dom.bootScreen.classList.remove("flash");
            revealMenu();

            bootTimers.push(setTimeout(() => {
                dom.blackout.style.opacity = "0";
                completingBoot = false;
            }, 60));
        }, darkMs));
    }, flashMs));
}

function revealMenu() {
    state = "on";
    menuOpenedAt = performance.now() / 1000;

    dom.bootScreen.hidden = true;

    dom.menuScreen.hidden = false;
    dom.menuScreen.classList.remove("entering");

    // CSSアニメーションを再始動
    void dom.menuScreen.offsetWidth;

    dom.menuScreen.classList.add("entering");

    updatePowerUI();
    updateSelectionUI();

    startCarouselAnimation();

    sound.bootComplete();

    announce("起動完了");
}

/* =========================================================
   15. POWER CONTROL
========================================================= */

function powerOn() {
    if (state !== "off") {
        return;
    }

    initializeAudio();

    clearTimeout(shutdownTimer);

    state = "boot";

    selectedIndex = 0;
    cards.forEach((entry, i) => { entry.selMix = i === 0 ? 1 : 0; });
    currentAngle = 0;
    targetAngle = 0;
    angularVelocity = 0;

    confirmLocked = false;

    dom.screenContent.classList.remove(
        "power-down",
        "power-up"
    );

    dom.confirmOverlay.hidden = true;

    updatePowerUI();
    updateSelectionUI();

    sound.powerOn();

    startBoot();

    void dom.screenContent.offsetWidth;

    dom.screenContent.classList.add("power-up");

    announce("モニターを起動しています");
}

function powerOff() {
    if (state === "off") {
        return;
    }

    initializeAudio();

    state = "off";

    stopCarouselAnimation();

    if (bootAnimationFrame !== null) {
        cancelAnimationFrame(bootAnimationFrame);
        bootAnimationFrame = null;
    }

    clearTimeout(confirmTimer);
    clearTimeout(navigationTimer);
    clearTimeout(shutdownTimer);
    bootTimers.forEach(clearTimeout);
    bootTimers = [];
    completingBoot = false;
    dom.blackout.style.opacity = "0";
    dom.bootScreen.classList.remove("flash");

    confirmLocked = false;

    dom.reserveButton.classList.remove("pressed");

    dom.screenContent.classList.remove(
        "power-up",
        "power-down"
    );

    void dom.screenContent.offsetWidth;

    dom.screenContent.classList.add("power-down");

    sound.powerOff();

    updatePowerUI();

    shutdownTimer = setTimeout(() => {
        if (state !== "off") {
            return;
        }

        dom.screenContent.classList.remove("power-down");

        dom.bootScreen.hidden = true;
        dom.menuScreen.hidden = true;
        dom.confirmOverlay.hidden = true;

    }, 420);

    announce("モニターの電源を切りました");
}

function togglePower() {
    if (state === "off") {
        powerOn();
    } else {
        powerOff();
    }
}

/* =========================================================
   16. CONFIRM / NAVIGATION
========================================================= */

function confirmSelection() {
    if (state !== "on" || confirmLocked) {
        return;
    }

    confirmLocked = true;
    confirmAt = performance.now() / 1000;
    pulseRoom();

    const item = ITEMS[selectedIndex];

    sound.confirm();

    dom.reserveButton.classList.add("pressed");

    dom.confirmTitle.textContent = item.name;

    dom.confirmOverlay.hidden = false;
    dom.confirmOverlay.classList.remove("show");

    void dom.confirmOverlay.offsetWidth;

    dom.confirmOverlay.classList.add("show");

    dom.terminalMessage.textContent = item.name;

    announce(`${item.name}を予約しました`);

    clearTimeout(confirmTimer);
    clearTimeout(navigationTimer);

    window.open(item.url, "_blank", "noopener");

    confirmTimer = setTimeout(() => {
        if (state !== "on") {
            return;
        }

        dom.reserveButton.classList.remove("pressed");

        dom.confirmOverlay.hidden = true;
        dom.confirmOverlay.classList.remove("show");

        confirmLocked = false;

        updateSelectionUI();

    }, 650);
}

/* =========================================================
   17. CLOCK
========================================================= */

function updateClock() {}

/* =========================================================
   18. INPUT EVENTS
========================================================= */

dom.powerButton.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    togglePower();
});
dom.powerButton.addEventListener("click", (event) => {
    if (event.detail === 0) togglePower();
});

dom.reserveButton.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    confirmSelection();
});
dom.reserveButton.addEventListener("click", (event) => {
    if (event.detail === 0) confirmSelection();
});

document.addEventListener("keydown", (event) => {
    if (
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.isComposing
    ) {
        return;
    }

    const key = event.key;

    // Pキーでも電源操作
    if (key === "p" || key === "P") {
        event.preventDefault();

        if (!event.repeat) {
            togglePower();
        }

        return;
    }

    /*
        消灯中はEnterまたはSpaceでも起動可能。
        電源ボタンにフォーカスした状態でも扱いやすくする。
    */
    if (state === "off") {
        if (key === "Enter" || key === " ") {
            event.preventDefault();

            if (!event.repeat) {
                powerOn();
            }
        }

        return;
    }

    // Escで消灯
    if (key === "Escape") {
        event.preventDefault();

        if (!event.repeat) {
            powerOff();
        }

        return;
    }

    // 起動中はキーでスキップ（入力はここで消費しメニューに漏らさない）
    if (state !== "on") {
        event.preventDefault();
        if (!event.repeat) skipBoot();
        return;
    }

    // 数字キーによる直接選択
    if (/^[1-7]$/.test(key)) {
        event.preventDefault();

        if (!event.repeat) {
            selectItem(Number(key) - 1);
        }

        return;
    }

    switch (key) {

        case "ArrowRight":
        case "ArrowDown":
            event.preventDefault();
            selectNext();
            break;

        case "ArrowLeft":
        case "ArrowUp":
            event.preventDefault();
            selectPrevious();
            break;

        case "Home":
            event.preventDefault();
            selectItem(0);
            break;

        case "End":
            event.preventDefault();
            selectItem(ITEM_COUNT - 1);
            break;

        case "Enter":
            event.preventDefault();

            if (!event.repeat) {
                confirmSelection();
            }

            break;

        /*
            Spaceはフォーカス中の操作ボタンを
            ブラウザ標準動作で押せるように保持。
        */
    }
});

/* =========================================================
   19. SWIPE CONTROL

   モニター上を左右にスワイプしても回転可能。
========================================================= */

let pointerStartX = 0;
let pointerStartY = 0;
let pointerTracking = false;
let suppressCardClick = false;
let suppressClickTimer = null;

document.addEventListener("pointerdown", (event) => {
    if (state === "boot" && !event.target.closest("#powerButton")) {
        event.preventDefault();
        skipBoot();
    }
}, true);

dom.menuScreen.addEventListener("pointerdown", (event) => {
    if (state !== "on") {
        return;
    }

    pointerTracking = true;

    pointerStartX = event.clientX;
    pointerStartY = event.clientY;
});

dom.menuScreen.addEventListener("pointerup", (event) => {
    if (!pointerTracking || state !== "on") {
        return;
    }

    pointerTracking = false;

    const dx = event.clientX - pointerStartX;
    const dy = event.clientY - pointerStartY;

    const threshold = Math.max(
        18,
        dom.menuScreen.clientWidth * 0.045
    );

    if (
        Math.abs(dx) > threshold &&
        Math.abs(dx) > Math.abs(dy) * 1.3
    ) {
        suppressCardClick = true;

        if (dx < 0) {
            selectNext();
        } else {
            selectPrevious();
        }

        clearTimeout(suppressClickTimer);

        suppressClickTimer = setTimeout(() => {
            suppressCardClick = false;
        }, 180);
    }
});

dom.menuScreen.addEventListener("pointercancel", () => {
    pointerTracking = false;
});

dom.menuScreen.addEventListener(
    "click",
    (event) => {
        if (suppressCardClick) {
            event.preventDefault();
            event.stopPropagation();
            suppressCardClick = false;
        }
    },
    true
);

dom.menuScreen.style.touchAction = "none";

/* =========================================================
   20. PAGE VISIBILITY
========================================================= */

document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
        lastFrameTime = 0;
        updateClock();
    }
});

/* =========================================================
   21. INITIALIZE
========================================================= */

function initialize() {
    createPerspectiveGrids();

    createCards();
    createTabletItems();

    updateSelectionUI();
    updatePowerUI();

    renderCarousel(0);

    updateClock();

    setInterval(updateClock, 1000);

    // 初期状態はモニター消灯
    dom.bootScreen.hidden = true;
    dom.menuScreen.hidden = true;

    dom.body.dataset.state = "off";
}

initialize();
