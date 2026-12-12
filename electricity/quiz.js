/**
 * quiz.js — Level 4: Final Exam.
 *
 * Twelve single-answer questions shown one at a time. The four options are
 * reshuffled every time a question is rendered so the correct choice never
 * sits in the same slot twice. XP comes from the running score plus a streak
 * bonus; stars come from the final percentage and are persisted through
 * Progress.award().
 */
(function () {
  "use strict";

  /* --------------------------------------------------------- question data */
  // `correct` is the right answer; `wrong` holds the distractors.
  var QUESTIONS = [
    {
      q: "What actually moves through the wire in a metal conductor?",
      correct: "Electrons",
      wrong: ["Protons", "The electric field itself", "Atoms of copper"],
      explain:
        "Electrons drift very slowly (fractions of a millimetre per second), but the electric field that pushes them travels near the speed of light — that's why the bulb lights instantly."
    },
    {
      q: "The unit of voltage is the",
      correct: "Volt",
      wrong: ["Ampere", "Ohm", "Watt"],
      explain:
        "Voltage is measured in volts (V). Current is amperes (A), resistance is ohms (Ω) and power is watts (W)."
    },
    {
      q: "A 100 Ω resistor across 10 V draws a current of",
      correct: "100 mA",
      wrong: ["10 mA", "1 A", "1000 mA"],
      explain: "I = V / R = 10 V / 100 Ω = 0.1 A, which is 100 mA."
    },
    {
      q: "In a series circuit the current is",
      correct: "the same through every component",
      wrong: [
        "highest in the first component",
        "split equally between the components",
        "zero in the last component"
      ],
      explain:
        "Series has exactly one path, so the same current flows through every component — it's the voltage that gets divided between them."
    },
    {
      q: "Two 100 Ω resistors connected in parallel equal",
      correct: "50 Ω",
      wrong: ["200 Ω", "100 Ω", "25 Ω"],
      explain:
        "1/R = 1/100 + 1/100 = 2/100, so R = 50 Ω. Two equal resistors in parallel always halve the value."
    },
    {
      q: "Power dissipated by 2 A flowing through a 10 Ω resistor is",
      correct: "40 W",
      wrong: ["20 W", "5 W", "80 W"],
      explain: "P = I²R = (2 A)² × 10 Ω = 4 × 10 = 40 W."
    },
    {
      q: "A fuse protects a circuit by",
      correct: "melting and breaking the path when the current is too high",
      wrong: [
        "storing spare charge for later",
        "boosting the voltage back to normal",
        "lowering the resistance of the wiring"
      ],
      explain:
        "The fuse element is sized to melt at a set current, opening the circuit before the wiring can overheat."
    },
    {
      q: "In AC mains the voltage",
      correct: "changes direction periodically (EU/Finland mains ≈ 230 V, 50 Hz)",
      wrong: [
        "stays at a constant 230 V all the time",
        "is always zero on average and never moves",
        "reverses only during an electrical storm"
      ],
      explain:
        "Mains alternating current reverses 50 times a second — 100 direction changes per second — at 230 V RMS."
    },
    {
      q: "To measure current, the meter must be connected",
      correct: "in series with the component",
      wrong: [
        "in parallel across the component",
        "anywhere in the circuit, it doesn't matter",
        "only at the positive terminal of the battery"
      ],
      explain:
        "An ammeter must carry the current it measures, so it goes in series (it has near-zero resistance). A voltmeter, by contrast, is connected in parallel."
    },
    {
      q: "A short circuit is",
      correct: "a very low-resistance path that bypasses the load",
      wrong: [
        "an open switch somewhere in the loop",
        "a circuit powered by two batteries at once",
        "a circuit running at its maximum rated power"
      ],
      explain:
        "Near-zero resistance straight across the source drives a huge current — the wires heat up long before the load does."
    },
    {
      q: "The voltage across each branch of a parallel circuit",
      correct: "equals the source voltage",
      wrong: [
        "splits evenly between the branches",
        "drops to zero in every branch",
        "is highest in the last branch"
      ],
      explain:
        "Every parallel branch is connected across the same two nodes, so each one sees the full source voltage."
    },
    {
      q: "Which device stores electrical energy chemically?",
      correct: "A battery",
      wrong: ["A capacitor", "A resistor", "An inductor"],
      explain:
        "Batteries swap between chemical and electrical energy. Capacitors store charge in an electric field, inductors store it in a magnetic field."
    }
  ];

  var STREAK_BONUS_THRESHOLD = 3; // bonus starts on the 3rd correct answer in a row
  var STREAK_BONUS_XP = 5;

  /* ------------------------------------------------------------- helpers */
  function el(id) {
    return document.getElementById(id);
  }

  function shuffle(list) {
    var out = list.slice();
    for (var i = out.length - 1; i > 0; i -= 1) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  /* --------------------------------------------------------------- state */
  var state = {
    index: 0,
    correct: 0,
    streak: 0,
    bestStreak: 0,
    examXp: 0,
    answered: false,
    finished: false
  };

  var quizDots = el("quizDots");
  var questionText = el("questionText");
  var optionsList = el("optionsList");
  var explainBox = el("explainBox");
  var nextBtn = el("nextBtn");
  var streakPill = el("streakPill");
  var overlay = el("completeOverlay");

  /* ------------------------------------------------------------ rendering */

  function renderDots() {
    clear(quizDots);
    QUESTIONS.forEach(function (q, i) {
      var dot = document.createElement("span");
      dot.className = "progress-dot";
      if (i < state.index) dot.classList.add("is-done");
      else if (i === state.index) dot.classList.add("is-active");
      dot.setAttribute("aria-label", "Question " + (i + 1) + " of " + QUESTIONS.length);
      quizDots.appendChild(dot);
    });
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function updateScoreboard() {
    el("correctCount").textContent = String(state.correct);
    el("bestStreak").textContent = String(state.bestStreak);
    el("examXp").textContent = String(state.examXp);

    if (state.streak >= 2) {
      streakPill.hidden = false;
      streakPill.textContent = "🔥 x" + state.streak;
    } else {
      streakPill.hidden = true;
    }
  }

  function renderQuestion() {
    var item = QUESTIONS[state.index];
    state.answered = false;

    el("quizTitle").textContent =
      "Question " + (state.index + 1) + " / " + QUESTIONS.length;
    questionText.textContent = item.q;
    explainBox.hidden = true;
    explainBox.textContent = "";
    nextBtn.disabled = true;
    nextBtn.textContent =
      state.index === QUESTIONS.length - 1 ? "See results →" : "Next question →";

    // Reshuffle the four options every time this question is shown.
    var choices = shuffle([item.correct].concat(item.wrong));
    clear(optionsList);

    choices.forEach(function (choice, i) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "q-option";
      btn.setAttribute("data-answer", choice);

      var key = document.createElement("span");
      key.className = "q-key";
      key.textContent = String.fromCharCode(65 + i);
      btn.appendChild(key);

      var label = document.createElement("span");
      label.textContent = choice;
      btn.appendChild(label);

      btn.addEventListener("click", function () {
        answer(choice, btn);
      });
      optionsList.appendChild(btn);
    });

    renderDots();
    updateScoreboard();
  }

  /* --------------------------------------------------------------- flow */

  function answer(choice, button) {
    if (state.answered) return;
    state.answered = true;

    var item = QUESTIONS[state.index];
    var isCorrect = choice === item.correct;

    // Lock the whole option list and paint the feedback.
    Array.prototype.forEach.call(optionsList.children, function (btn) {
      btn.disabled = true;
      var value = btn.getAttribute("data-answer");
      if (value === item.correct) btn.classList.add("is-correct");
      else if (btn === button) btn.classList.add("is-wrong");
    });

    if (isCorrect) {
      state.correct += 1;
      state.streak += 1;
      state.bestStreak = Math.max(state.bestStreak, state.streak);
      state.examXp += 10;
      if (state.streak >= STREAK_BONUS_THRESHOLD) {
        state.examXp += STREAK_BONUS_XP;
      }
    } else {
      state.streak = 0;
    }

    explainBox.textContent = (isCorrect ? "✅ " : "❌ ") + item.explain;
    explainBox.hidden = false;

    renderDots();
    updateScoreboard();
    nextBtn.disabled = false;
    nextBtn.focus();
  }

  function advance() {
    if (!state.answered) return;
    if (state.index < QUESTIONS.length - 1) {
      state.index += 1;
      renderQuestion();
      return;
    }
    showResults();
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

  function showResults() {
    state.finished = true;

    var total = QUESTIONS.length;
    var pct = Math.round((state.correct / total) * 100);
    var stars = pct >= 90 ? 3 : pct >= 75 ? 2 : pct >= 50 ? 1 : 0;
    var bankedXp = window.Progress.award("quiz", stars);

    el("resultScore").textContent = pct + "%";
    renderOverlayStars(el("overlayStars"), stars);

    el("overlayTitle").textContent = stars === 0 ? "Try again" : "Exam complete";
    el("overlayText").textContent =
      state.correct + " / " + total + " correct · best streak 🔥 " + state.bestStreak +
      " · exam XP " + state.examXp +
      (stars === 0 ? " — score 50% or better to earn stars." : "");

    el("overlayXp").textContent =
      bankedXp > 0
        ? "+" + bankedXp + " XP banked · " + window.Progress.rank()
        : "No new XP to bank · " + window.Progress.rank();

    var retakeBtn = el("retakeBtn");
    retakeBtn.textContent = stars === 0 ? "Try again" : "Retake";

    overlay.hidden = false;
    window.Progress.renderHud();
    updateScoreboard();
    retakeBtn.focus();
  }

  function restart() {
    state.index = 0;
    state.correct = 0;
    state.streak = 0;
    state.bestStreak = 0;
    state.examXp = 0;
    state.answered = false;
    state.finished = false;
    overlay.hidden = true;
    renderQuestion();
  }

  /* -------------------------------------------------------------- wiring */

  function init() {
    nextBtn.addEventListener("click", advance);
    el("retakeBtn").addEventListener("click", restart);

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !overlay.hidden) {
        overlay.hidden = true;
        return;
      }
      if (overlay.hidden === false) return;
      if (event.key === "Enter" && state.answered && !state.finished) {
        // Let the focused button handle its own Enter so we don't advance twice.
        if (event.target && event.target.tagName === "BUTTON") return;
        event.preventDefault();
        advance();
      }
      // 1-4 selects an option, mirroring the A/B/C/D key badges.
      if (!state.answered && ["1", "2", "3", "4"].indexOf(event.key) !== -1) {
        var btn = optionsList.children[Number(event.key) - 1];
        if (btn) btn.click();
      }
    });
    renderQuestion();
    window.Progress.renderHud();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
