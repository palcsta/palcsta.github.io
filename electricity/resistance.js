/**
 * resistance.js — Level 3: Resistance Arena.
 *
 * Every question is a small expression tree:
 *     {r: 10}                                  leaf resistor
 *     {op:"series",   children:[...]}          values add
 *     {op:"parallel", children:[...]}          reciprocals add
 *
 * The SVG diagram is produced by a recursive layout engine (measure → place →
 * draw) and the answer plus the step-by-step explanation are computed from the
 * same tree, so nothing is hardcoded twice.
 */
(function () {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";

  /* ------------------------------------------------------------- helpers */
  function el(id) {
    return document.getElementById(id);
  }

  function make(tag, attrs, text) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        node.setAttribute(key, attrs[key]);
      });
    }
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function R(value) {
    return { r: value };
  }

  function S() {
    return { op: "series", children: Array.prototype.slice.call(arguments) };
  }

  function P() {
    return { op: "parallel", children: Array.prototype.slice.call(arguments) };
  }

  /** Trim trailing zeros so 30.00 prints as "30". */
  function fmt(n) {
    var s = (Math.round(n * 1000) / 1000).toString();
    return s;
  }

  /* -------------------------------------------------------- question data */
  var QUESTIONS = [
    S(R(10), R(20)),
    P(R(100), R(100)),
    P(S(R(20), R(40)), R(30)),
    S(P(R(60), R(30)), R(10)),
    P(S(P(R(10), R(10)), R(15)), R(60))
  ];

  var TIPS = [
    "Two resistors in series simply add: R₁ + R₂.",
    "Equal resistors in parallel halve the value: 100 ∥ 100 = 50.",
    "Reduce the inner series pair first, then put that in parallel with 30.",
    "Collapse the parallel pair first — 60 ∥ 30 — then add the 10 in series.",
    "Inside out: 10 ∥ 10, then +15, then that whole branch ∥ 60."
  ];

  /* ==================================================== evaluation */

  /** Total resistance of a subtree (the answer is never hardcoded). */
  function evalNode(node) {
    if (typeof node.r === "number") return node.r;
    if (node.op === "series") {
      return node.children.reduce(function (sum, child) {
        return sum + evalNode(child);
      }, 0);
    }
    // parallel: 1/R = Σ 1/Rᵢ
    var inverse = node.children.reduce(function (sum, child) {
      return sum + 1 / evalNode(child);
    }, 0);
    return 1 / inverse;
  }

  /**
   * Ordered reduction steps, deepest first, e.g.
   *   ["60 Ω ∥ 30 Ω = 20 Ω", "20 Ω + 10 Ω = 30 Ω"]
   */
  function stepsFor(node) {
    if (typeof node.r === "number") return [];

    var steps = [];
    node.children.forEach(function (child) {
      stepsFor(child).forEach(function (step) {
        steps.push(step);
      });
    });

    var total = evalNode(node);
    var parts = node.children.map(function (child) {
      return fmt(evalNode(child)) + " Ω";
    });
    var operator = node.op === "series" ? " + " : " ∥ ";
    steps.push(parts.join(operator) + " = " + fmt(total) + " Ω");
    return steps;
  }

  function explain(node) {
    var steps = stepsFor(node);
    if (!steps.length) return fmt(evalNode(node)) + " Ω — nothing to reduce.";
    return steps.join(", then ") + ".";
  }

  /* ==================================================== layout engine */

  var LEAD = 20; // wire sticking out of each side of a leaf resistor
  var BODY_W = 58;
  var BODY_H = 30;
  var SERIES_GAP = 14; // wire between two series children
  var PAR_GAP = 16; // vertical spacing between parallel branches
  var BUS = 14; // stub from a bus bar to a branch's own lead
  var PAD = 40; // margin around the whole drawing

  /**
   * Bottom-up measurement pass. Every node reports its bounding box; the
   * connection points are always the vertical centre of the left/right edges,
   * which is what lets parents chain children without knowing their internals.
   */
  function measure(node) {
    if (typeof node.r === "number") {
      return { kind: "leaf", w: LEAD * 2 + BODY_W, h: BODY_H, node: node };
    }
    var kids = node.children.map(measure);

    if (node.op === "series") {
      var width =
        kids.reduce(function (sum, k) {
          return sum + k.w;
        }, 0) +
        SERIES_GAP * (kids.length - 1);
      var height = kids.reduce(function (max, k) {
        return Math.max(max, k.h);
      }, 0);
      return { kind: "series", w: width, h: height, kids: kids, node: node };
    }

    // parallel: branches stacked between two vertical bus bars
    var innerW = kids.reduce(function (max, k) {
      return Math.max(max, k.w);
    }, 0);
    var stackedH =
      kids.reduce(function (sum, k) {
        return sum + k.h;
      }, 0) +
      PAR_GAP * (kids.length - 1);
    return {
      kind: "parallel",
      w: BUS * 2 + innerW,
      h: stackedH,
      kids: kids,
      node: node
    };
  }

  /** Top-down drawing pass; returns {left, right} connection points. */
  function draw(box, x, y, layer) {
    var cy = y + box.h / 2;

    function wire(x1, y1, x2, y2) {
      layer.appendChild(
        make("line", {
          x1: x1, y1: y1, x2: x2, y2: y2,
          stroke: "var(--text)", "stroke-width": "3.5",
          "stroke-linecap": "round"
        })
      );
    }

    if (box.kind === "leaf") {
      var bodyY = y + (box.h - BODY_H) / 2;
      wire(x, cy, x + LEAD, cy);
      layer.appendChild(
        make("rect", {
          x: x + LEAD, y: bodyY, width: BODY_W, height: BODY_H, rx: 6,
          fill: "var(--accent-soft)", stroke: "var(--text)",
          "stroke-width": "3.5"
        })
      );
      layer.appendChild(
        make("text", {
          x: x + LEAD + BODY_W / 2, y: cy + 6,
          "text-anchor": "middle", class: "network-label"
        }, fmt(box.node.r))
      );
      wire(x + LEAD + BODY_W, cy, x + box.w, cy);
      return { left: { x: x, y: cy }, right: { x: x + box.w, y: cy } };
    }

    if (box.kind === "series") {
      var cursor = x;
      var prevRight = null;
      box.kids.forEach(function (kid) {
        var kidY = y + (box.h - kid.h) / 2;
        var result = draw(kid, cursor, kidY, layer);
        if (prevRight) wire(prevRight.x, prevRight.y, result.left.x, result.left.y);
        prevRight = result.right;
        cursor += kid.w + SERIES_GAP;
      });
      return { left: { x: x, y: cy }, right: { x: x + box.w, y: cy } };
    }

    // parallel
    var busLeft = x;
    var branchX = x + BUS;
    var busRight = branchX + (box.w - BUS * 2) + BUS;
    var branchY = y;
    var firstCy = null;
    var lastCy = null;

    box.kids.forEach(function (kid) {
      draw(kid, branchX, branchY, layer);
      var kidCy = branchY + kid.h / 2;
      if (firstCy === null) firstCy = kidCy;
      lastCy = kidCy;
      // stub from the left bus to this branch's lead, and back out on the right
      wire(busLeft, kidCy, branchX, kidCy);
      wire(branchX + kid.w, kidCy, busRight, kidCy);
      branchY += kid.h + PAR_GAP;
    });

    wire(busLeft, firstCy, busLeft, lastCy);
    wire(busRight, firstCy, busRight, lastCy);

    return { left: { x: busLeft, y: cy }, right: { x: busRight, y: cy } };
  }

  /** Render one network into the page's SVG, including the two terminals. */
  function renderNetwork(node) {
    var svg = el("network");
    clear(svg);

    var box = measure(node);
    var width = box.w + PAD * 2;
    var height = box.h + PAD * 2;
    svg.setAttribute("viewBox", "0 0 " + width + " " + height);

    var layer = make("g", {});
    svg.appendChild(layer);

    var ends = draw(box, PAD, PAD, layer);
    var cy = PAD + box.h / 2;

    // terminal leads poking out of the drawing
    svg.appendChild(
      make("line", {
        x1: 10, y1: cy, x2: ends.left.x, y2: cy,
        stroke: "var(--text)", "stroke-width": "3.5", "stroke-linecap": "round"
      })
    );
    svg.appendChild(
      make("line", {
        x1: ends.right.x, y1: cy, x2: width - 10, y2: cy,
        stroke: "var(--text)", "stroke-width": "3.5", "stroke-linecap": "round"
      })
    );

    [
      { x: 10, label: "+" },
      { x: width - 10, label: "−" }
    ].forEach(function (t) {
      svg.appendChild(
        make("circle", {
          cx: t.x, cy: cy, r: 7,
          fill: "var(--surface-strong)", stroke: "var(--accent)", "stroke-width": "3.5"
        })
      );
      svg.appendChild(
        make("text", {
          x: t.x, y: cy - 18, "text-anchor": "middle", class: "node-badge",
          fill: "var(--accent-strong)"
        }, t.label)
      );
    });

    svg.setAttribute(
      "aria-label",
      "Resistor network: " + fmt(evalNode(node)) + " ohms total"
    );
  }

  /* ==================================================== game state */

  var state = {
    index: 0,
    mistakes: 0,
    locked: false,
    tipShown: false
  };

  var answerInput = el("answerInput");
  var answerStatus = el("answerStatus");
  var explainBox = el("explainBox");
  var overlay = el("completeOverlay");
  var advanceTimer = 0;

  function currentQuestion() {
    return QUESTIONS[state.index];
  }

  function setStatus(text, tone) {
    answerStatus.className = "status" + (tone ? " is-" + tone : "");
    answerStatus.textContent = text;
  }

  function renderDots() {
    var row = el("questionDots");
    clear(row);
    QUESTIONS.forEach(function (q, i) {
      var dot = document.createElement("span");
      dot.className = "progress-dot";
      if (i < state.index) dot.classList.add("is-done");
      else if (i === state.index) dot.classList.add("is-active");
      dot.setAttribute("aria-label", "Question " + (i + 1));
      row.appendChild(dot);
    });
  }

  function loadQuestion(index) {
    state.index = index;
    state.locked = false;
    window.clearTimeout(advanceTimer);

    var node = currentQuestion();
    renderNetwork(node);
    renderDots();

    el("networkTitle").textContent = "Question " + (index + 1) + " / " + QUESTIONS.length;
    el("questionIndex").textContent = index + 1 + " / " + QUESTIONS.length;
    el("mistakeCount").textContent = String(state.mistakes);

    // The tip only appears after the first missed attempt on this question.
    state.tipShown = false;
    el("questionTip").hidden = true;
    el("questionTip").textContent = "";

    answerInput.value = "";
    answerInput.disabled = false;
    explainBox.hidden = true;
    setStatus("Reduce the network and type the total in ohms.", "info");
    answerInput.focus();
  }

  function renderOverlayStars(container, n) {
    clear(container);
    for (var i = 0; i < 3; i += 1) {
      var span = document.createElement("span");
      span.textContent = i < n ? "★" : "☆";
      if (i >= n) span.className = "star-off";
      container.appendChild(span);
    }
  }

  function finish() {
    var stars = state.mistakes <= 1 ? 3 : state.mistakes <= 3 ? 2 : 1;
    var xp = window.Progress.award("resistance", stars);

    renderOverlayStars(el("overlayStars"), stars);
    el("overlayText").textContent =
      "All five networks reduced with " + state.mistakes + " mistake" +
      (state.mistakes === 1 ? "" : "s") + ". " + window.Progress.starMarkup(stars);
    el("overlayXp").textContent =
      xp > 0 ? "+" + xp + " XP · " + window.Progress.rank()
             : "Already banked · " + window.Progress.rank();

    overlay.hidden = false;
    window.Progress.renderHud();
    el("playAgainBtn").focus();
  }

  function check() {
    if (state.locked) return;

    var raw = answerInput.value.trim();
    if (raw === "") {
      setStatus("Type a number first — the answer is in ohms.", "info");
      answerInput.focus();
      return;
    }

    var given = Number(raw);
    if (!isFinite(given)) {
      setStatus("That isn't a number I can read. Try again.", "error");
      return;
    }

    var target = evalNode(currentQuestion());
    // Loose tolerance so "0.5" style rounding never punishes the player.
    var tolerance = Math.max(0.05, target * 0.01);

    if (Math.abs(given - target) <= tolerance) {
      state.locked = true;
      answerInput.disabled = true;
      setStatus("✅ Correct — " + fmt(target) + " Ω.", "success");
      explainBox.textContent = explain(currentQuestion());
      explainBox.hidden = false;

      advanceTimer = window.setTimeout(function () {
        if (state.index < QUESTIONS.length - 1) {
          loadQuestion(state.index + 1);
        } else {
          finish();
        }
      }, 950);
      return;
    }

    state.mistakes += 1;
    el("mistakeCount").textContent = String(state.mistakes);
    setStatus("❌ Not quite — that network is not " + fmt(given) + " Ω. Look again.", "error");

    if (!state.tipShown) {
      state.tipShown = true;
      el("questionTip").textContent = "Hint — " + TIPS[state.index];
      el("questionTip").hidden = false;
    }

    answerStatus.classList.remove("is-shaking");
    void answerStatus.offsetWidth; // restart the shake on consecutive misses
    answerStatus.classList.add("is-shaking");
    answerInput.select();
    answerInput.focus();
  }

  /* ==================================================== wiring */

  function init() {
    el("checkBtn").addEventListener("click", check);

    answerInput.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        check();
      }
    });

    el("playAgainBtn").addEventListener("click", function () {
      state.mistakes = 0;
      overlay.hidden = true;
      loadQuestion(0);
    });

    loadQuestion(0);
    window.Progress.renderHud();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
