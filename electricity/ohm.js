/**
 * ohm.js — Level 1: Ohm's Law Lab.
 *
 * Two modes share one circuit visual:
 *   Sandbox    — free play with both sliders unlocked.
 *   Challenges — five puzzles where one (or both) sliders are pinned and the
 *                player must land on a target current / power within tolerance.
 *
 * The electron animation walks a hidden <path> with getPointAtLength(), so the
 * dots always ride the real wire geometry no matter how the SVG is scaled.
 */
(function () {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";

  /* ------------------------------------------------------------ helpers */
  function el(id) {
    return document.getElementById(id);
  }

  /** toFixed(d) with trailing zeros/point removed: 10.0 -> "10", 1.00 -> "1". */
  function trim(n, d) {
    var s = n.toFixed(d);
    if (s.indexOf(".") !== -1) {
      s = s.replace(/0+$/, "").replace(/\.$/, "");
    }
    return s;
  }

  function fmtVolts(v) {
    return trim(v, v % 1 === 0 ? 0 : 1) + " V";
  }

  function fmtOhms(r) {
    return trim(r, 0) + " Ω";
  }

  /** Current formatted for the formula line / mA readout. */
  function fmtMilliAmps(i) {
    var mA = i * 1000;
    var digits = mA >= 100 ? 1 : mA >= 10 ? 2 : 3;
    return trim(mA, digits) + " mA";
  }

  function fmtAmps(i) {
    return trim(i, i >= 1 ? 3 : 4) + " A";
  }

  function fmtWatts(p) {
    var digits = p >= 100 ? 1 : p >= 1 ? 2 : 3;
    return trim(p, digits) + " W";
  }

  /* --------------------------------------------------------- challenge data */
  // locks: slider values pinned for that challenge.
  // checks: quantities that must land within `tol` (fractional tolerance).
  var CHALLENGES = [
    {
      locks: { R: 100 },
      checks: [{ qty: "I", value: 0.1, tol: 0.01 }],
      goal:
        "Resistance is locked at <strong>100 Ω</strong>. Set the voltage so the current is <strong>100 mA ±1%</strong>."
    },
    {
      locks: { V: 9 },
      checks: [{ qty: "I", value: 0.045, tol: 0.01 }],
      goal:
        "Voltage is locked at <strong>9 V</strong>. Set the resistance so the current is <strong>45 mA ±1%</strong>."
    },
    {
      locks: { R: 4 },
      checks: [{ qty: "P", value: 36, tol: 0.02 }],
      goal:
        "Resistance is locked at <strong>4 Ω</strong>. Set the voltage so the power is <strong>36 W ±2%</strong>. Remember P = V² / R."
    },
    {
      locks: { V: 12 },
      checks: [{ qty: "I", value: 0.5, tol: 0.01 }],
      goal:
        "Voltage is locked at <strong>12 V</strong>. Set the resistance so the current is <strong>500 mA ±1%</strong>."
    },
    {
      locks: {},
      checks: [
        { qty: "I", value: 0.75, tol: 0.02 },
        { qty: "P", value: 9, tol: 0.02 }
      ],
      goal:
        "Free play, both sliders yours: hit <strong>I = 750 mA ±2%</strong> <em>and</em> <strong>P = 9 W ±2%</strong> with the same settings."
    }
  ];

  var DEFAULTS = { V: 10, R: 100 };
  var ELECTRON_COUNT = 10;

  /* --------------------------------------------------------------- state */
  var state = {
    mode: "sandbox",
    values: {
      sandbox: { V: DEFAULTS.V, R: DEFAULTS.R },
      challenge: { V: DEFAULTS.V, R: DEFAULTS.R }
    },
    index: 0,
    failed: 0,
    finished: false
  };

  // Slider bindings, grouped per mode so the two tabs keep independent values.
  var controls = {
    sandbox: {
      V: { input: el("sliderV"), label: el("labelV"), chip: el("chipV") },
      R: { input: el("sliderR"), label: el("labelR"), chip: el("chipR") }
    },
    challenge: {
      V: { input: el("sliderVC"), label: el("labelVC"), chip: el("chipVC") },
      R: { input: el("sliderRC"), label: el("labelRC"), chip: el("chipRC") }
    }
  };

  var outV = el("outV");
  var outI = el("outI");
  var outIAmp = el("outIAmp");
  var outR = el("outR");
  var outP = el("outP");
  var formulaLine = el("formulaLine");

  var glowCircle = el("bulbGlowCircle");
  var bulbGlass = document.querySelector("#bulbGroup .bulb-glass");
  var loopPath = el("loopPath");

  var challengeName = el("challengeName");
  var challengeDots = el("challengeDots");
  var challengeGoal = el("challengeGoal");
  var challengeStatus = el("challengeStatus");
  var failedCount = el("failedCount");
  var checkBtn = el("checkBtn");

  var overlay = el("completeOverlay");
  var overlayStars = el("overlayStars");
  var overlayText = el("overlayText");
  var overlayXp = el("overlayXp");

  /* ------------------------------------------------------- derived values */
  function currentValues() {
    return state.values[state.mode];
  }

  function derive(v) {
    var i = v.V / v.R; // Ohm's law
    var p = v.V * i; // P = V·I
    return { V: v.V, R: v.R, I: i, P: p };
  }

  /* ------------------------------------------------------------- rendering */
  function renderReadouts() {
    var v = currentValues();
    var d = derive(v);

    outV.textContent = fmtVolts(d.V);
    outR.textContent = fmtOhms(d.R);
    outI.textContent = fmtMilliAmps(d.I);
    outIAmp.textContent = fmtAmps(d.I);
    outP.textContent = fmtWatts(d.P);

    formulaLine.textContent =
      "I = V / R = " + fmtVolts(d.V) + " / " + fmtOhms(d.R) + " = " + fmtMilliAmps(d.I);
  }

  function renderSliders() {
    var values = currentValues();
    var locked = state.mode === "challenge" ? CHALLENGES[state.index].locks : {};

    ["V", "R"].forEach(function (key) {
      var ctrl = controls[state.mode][key];
      var isLocked = Object.prototype.hasOwnProperty.call(locked, key);

      ctrl.input.value = String(values[key]);
      ctrl.input.disabled = isLocked;
      ctrl.chip.hidden = !isLocked;
      ctrl.label.textContent = key === "V" ? fmtVolts(values.V) : fmtOhms(values.R);
    });
  }

  /** Bulb brightness + electron speed both follow the derived power/current. */
  function renderCircuit() {
    var d = derive(currentValues());

    // Power spans ~0.0005 W … 576 W, so a log scale keeps small settings
    // visible instead of pinning the glow to zero for most of the range.
    var maxLog = Math.log10(1 + 576 * 10);
    var glow = Math.log10(1 + d.P * 10) / maxLog;
    glow = Math.max(0, Math.min(1, glow));

    glowCircle.setAttribute("r", (30 + 36 * glow).toFixed(1));
    glowCircle.setAttribute("opacity", (0.1 + 0.9 * glow).toFixed(3));
    if (bulbGlass) {
      bulbGlass.setAttribute("fill", "rgba(255, 216, 149, " + (0.1 + 0.9 * glow).toFixed(3) + ")");
    }

    // Electron speed: log-scaled from current so 1 mA still crawls forward and
    // 24 A is quick but not a blur. px/s along a ~1080 px loop.
    var maxCurrentLog = Math.log10(1 + 24 * 100);
    var speedNorm = Math.log10(1 + d.I * 100) / maxCurrentLog;
    speedNorm = Math.max(0, Math.min(1, speedNorm));
    speed = 34 + 320 * speedNorm;
  }

  function renderAll() {
    renderSliders();
    renderReadouts();
    renderCircuit();
  }

  /* ------------------------------------------------------------ electron animation */
  var speed = 60; // px per second, written by renderCircuit()
  var travel = 0;
  var lastTime = 0;
  var electronNodes = [];
  var pathLength = 0;

  function buildElectrons() {
    var group = el("electronGroup");
    pathLength = loopPath.getTotalLength();

    for (var i = 0; i < ELECTRON_COUNT; i += 1) {
      var dot = document.createElementNS(SVG_NS, "circle");
      dot.setAttribute("r", "4.6");
      dot.setAttribute("stroke", "var(--surface-strong)");
      dot.setAttribute("stroke-width", "1.5");
      group.appendChild(dot);
      electronNodes.push({ node: dot, offset: (i / ELECTRON_COUNT) * pathLength });
    }
  }

  function animate(now) {
    if (!lastTime) lastTime = now;
    var dt = Math.min(0.05, (now - lastTime) / 1000); // clamp after tab switches
    lastTime = now;

    travel = (travel + speed * dt) % pathLength;

    for (var i = 0; i < electronNodes.length; i += 1) {
      var entry = electronNodes[i];
      var distance = (travel + entry.offset) % pathLength;
      var point = loopPath.getPointAtLength(distance);
      entry.node.setAttribute("cx", point.x.toFixed(2));
      entry.node.setAttribute("cy", point.y.toFixed(2));
    }

    window.requestAnimationFrame(animate);
  }

  /* --------------------------------------------------------------- tabs */
  function setMode(mode) {
    state.mode = mode;

    ["sandbox", "challenge"].forEach(function (name) {
      var tab = document.querySelector('[data-mode="' + name + '"]');
      var panel = el(name === "sandbox" ? "panelSandbox" : "panelChallenge");
      var active = name === mode;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
      panel.classList.toggle("is-active", active);
    });

    renderAll();
  }

  /* ---------------------------------------------------------- challenges */
  function renderDots() {
    challengeDots.innerHTML = "";
    CHALLENGES.forEach(function (challenge, i) {
      var dot = document.createElement("span");
      dot.className = "progress-dot";
      if (i < state.index || state.finished) dot.classList.add("is-done");
      else if (i === state.index) dot.classList.add("is-active");
      dot.setAttribute(
        "aria-label",
        "Challenge " + (i + 1) + (i < state.index || state.finished ? " (cleared)" : "")
      );
      challengeDots.appendChild(dot);
    });
  }

  function setStatus(text, tone) {
    challengeStatus.className = "status" + (tone ? " is-" + tone : "");
    challengeStatus.textContent = text;
  }

  function enterChallenge(index) {
    state.index = index;
    var challenge = CHALLENGES[index];

    // Reset the challenge sliders to defaults, then re-apply the locks.
    state.values.challenge = { V: DEFAULTS.V, R: DEFAULTS.R };

    // Keep a locked parameter at its pinned value from the start.
    Object.keys(challenge.locks).forEach(function (key) {
      state.values.challenge[key] = challenge.locks[key];
    });

    challengeName.textContent = "Challenge " + (index + 1) + " / " + CHALLENGES.length;
    challengeGoal.innerHTML = challenge.goal;
    failedCount.textContent = String(state.failed);
    checkBtn.disabled = false;
    setStatus("Dial in the sliders, then press Check.", "info");
    renderDots();
    renderAll();
  }

  /** Human-readable description of the value the player currently has. */
  function describe(qty, value) {
    if (qty === "I") return "I = " + fmtMilliAmps(value) + " (" + fmtAmps(value) + ")";
    return "P = " + fmtWatts(value);
  }

  function checkChallenge() {
    if (state.finished || checkBtn.disabled) return;
    var challenge = CHALLENGES[state.index];
    var d = derive(state.values.challenge);
    var problems = [];

    challenge.checks.forEach(function (check) {
      var actual = d[check.qty];
      var low = check.value * (1 - check.tol);
      var high = check.value * (1 + check.tol);
      var pct = Math.round(check.tol * 100);

      if (actual < low || actual > high) {
        var target =
          check.qty === "I"
            ? fmtMilliAmps(check.value) + " ±" + pct + "%"
            : fmtWatts(check.value) + " ±" + pct + "%";
        var delta = Math.abs(actual - check.value) / check.value;
        var hint = delta <= 0.12 ? "Almost — nudge it." : "";
        problems.push("Need " + target + " but you have " + describe(check.qty, actual) + ". " + hint);
      }
    });

    if (problems.length === 0) {
      setStatus("✅ Correct — " + challenge.goal.replace(/<[^>]+>/g, ""), "success");
      checkBtn.disabled = true; // ignore repeat checks while the next challenge loads

      if (state.index < CHALLENGES.length - 1) {
        window.setTimeout(function () {
          enterChallenge(state.index + 1);
        }, 850);
      } else {
        finish();
      }
      return;
    }

    state.failed += 1;
    failedCount.textContent = String(state.failed);
    setStatus("❌ " + problems.join(" "), "error");
    challengeStatus.classList.remove("is-shaking");
    // Force a reflow so the shake animation can restart on consecutive fails.
    void challengeStatus.offsetWidth;
    challengeStatus.classList.add("is-shaking");
  }

  function finish() {
    state.finished = true;

    // 3★ with at most 1 failed check, 2★ with at most 4, otherwise 1★.
    var stars = state.failed <= 1 ? 3 : state.failed <= 4 ? 2 : 1;
    var xp = window.Progress.award("ohm", stars);

    renderOverlayStars(overlayStars, stars);
    overlayText.textContent =
      state.failed === 0
        ? "All five challenges cleared with zero failed checks. " + window.Progress.starMarkup(stars)
        : "All five challenges cleared with " + state.failed + " failed check" +
          (state.failed === 1 ? "" : "s") + ". " + window.Progress.starMarkup(stars);
    overlayXp.textContent = "+" + xp + " XP · " + window.Progress.rank();

    renderDots();
    overlay.hidden = false;
    window.Progress.renderHud();
    el("playAgainBtn").focus();
  }

  function renderOverlayStars(container, n) {
    container.innerHTML = "";
    for (var i = 0; i < 3; i += 1) {
      var span = document.createElement("span");
      span.textContent = i < n ? "★" : "☆";
      if (i >= n) span.className = "star-off";
      container.appendChild(span);
    }
  }

  /* ---------------------------------------------------------------- wiring */
  function bindSliders() {
    Object.keys(controls).forEach(function (mode) {
      ["V", "R"].forEach(function (key) {
        var ctrl = controls[mode][key];
        ctrl.input.addEventListener("input", function () {
          state.values[mode][key] = parseFloat(ctrl.input.value);
          renderReadouts();
          renderCircuit();
          // Keep the visible label in sync even when the tab is in the background.
          ctrl.label.textContent = key === "V" ? fmtVolts(state.values[mode].V) : fmtOhms(state.values[mode].R);
        });
      });
    });
  }

  function init() {
    buildElectrons();
    bindSliders();

    document.querySelectorAll(".tab-btn").forEach(function (tab) {
      tab.addEventListener("click", function () {
        var mode = tab.getAttribute("data-mode");
        setMode(mode);
        if (mode === "challenge" && !state.finished) {
          enterChallenge(state.index);
        }
      });
    });

    checkBtn.addEventListener("click", checkChallenge);

    el("restartChallengesBtn").addEventListener("click", function () {
      state.failed = 0;
      state.finished = false;
      overlay.hidden = true;
      enterChallenge(0);
    });

    el("playAgainBtn").addEventListener("click", function () {
      state.failed = 0;
      state.finished = false;
      overlay.hidden = true;
      enterChallenge(0);
      setMode("challenge");
    });

    // Enter submits the answer while the challenge tab is active.
    document.addEventListener("keydown", function (event) {
      if (event.key !== "Enter") return;
      if (overlay.hidden === false) return;
      if (state.mode !== "challenge") return;
      if (event.target && event.target.tagName === "BUTTON") return;
      checkChallenge();
    });

    setMode("sandbox");
    window.Progress.renderHud();
    window.requestAnimationFrame(animate);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
