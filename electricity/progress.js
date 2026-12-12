/**
 * progress.js — shared progression store for the Learn Electricity sub-site.
 *
 * Exposes `window.Progress` as an IIFE (no modules, no build step) so every
 * page can read/award stars and XP and render the HUD without importing
 * anything. All state lives in localStorage under a single versioned key so a
 * future schema change can just bump the suffix instead of migrating.
 */
(function () {
  "use strict";

  var STORAGE_KEY = "electricity-progression-v1";
  var MAX_STARS = 12; // 4 levels x 3 stars

  /**
   * Ordered level catalogue. `blurb` and `skills` feed the hub cards; the rest
   * is used by renderHud() and isUnlocked().
   */
  var LEVELS = [
    {
      id: "ohm",
      title: "Ohm's Law Lab",
      href: "ohm.html",
      icon: "🔋",
      blurb:
        "Dial voltage and resistance, watch the electrons speed up and the bulb glow. Then prove you really get I = V / R in five timed challenges.",
      skills: ["Ohm's law", "Current & power", "Live circuit"]
    },
    {
      id: "circuits",
      title: "Circuit Builder",
      href: "circuits.html",
      icon: "🔌",
      blurb:
        "Draw real wires between terminals and light the bulbs. Dodge short circuits, wire a switch into the path, and learn parallel from series by building both.",
      skills: ["Series vs parallel", "Short circuits", "Switches"]
    },
    {
      id: "resistance",
      title: "Resistance Arena",
      href: "resistance.html",
      icon: "Ω",
      blurb:
        "Five resistor networks, drawn fresh from a tiny layout engine. Add series, combine parallel, and read the diagram instead of memorising answers.",
      skills: ["Series resistance", "Parallel resistance", "Network reduction"]
    },
    {
      id: "quiz",
      title: "Final Exam",
      href: "quiz.html",
      icon: "🎓",
      blurb:
        "Twelve questions covering everything: what really moves, meters, fuses, AC mains and batteries. Keep your streak alive for bonus XP.",
      skills: ["Units & safety", "AC vs DC", "Batteries & meters"]
    }
  ];

  var RANKS = [
    { min: 0, label: "New Spark" },
    { min: 160, label: "Apprentice" },
    { min: 320, label: "Journeyman" },
    { min: 480, label: "Master of Current" }
  ];

  /* ------------------------------------------------------------------ store */

  var state = { xp: 0, stars: {} };

  function readStore() {
    var raw;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch (err) {
      // Private browsing / disabled storage: run with defaults, never throw.
      return { xp: 0, stars: {} };
    }
    if (!raw) {
      return { xp: 0, stars: {} };
    }

    var parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      return { xp: 0, stars: {} };
    }
    if (!parsed || typeof parsed !== "object") {
      return { xp: 0, stars: {} };
    }

    // Tolerate corrupt values: XP must be a finite non-negative number, stars
    // must be a plain object of 0-3 integers keyed by a known level id.
    var xp = typeof parsed.xp === "number" && isFinite(parsed.xp) && parsed.xp > 0
      ? Math.floor(parsed.xp)
      : 0;

    var stars = {};
    if (parsed.stars && typeof parsed.stars === "object") {
      LEVELS.forEach(function (level) {
        var value = parsed.stars[level.id];
        if (typeof value === "number" && isFinite(value) && value > 0) {
          stars[level.id] = Math.min(3, Math.floor(value));
        }
      });
    }

    return { xp: xp, stars: stars };
  }

  function writeStore() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      // Ignore quota/security errors — the session still works in-memory.
    }
  }

  state = readStore();

  /* ------------------------------------------------------------- public API */

  function starsFor(levelId) {
    return state.stars[levelId] || 0;
  }

  function totalStars() {
    return LEVELS.reduce(function (sum, level) {
      return sum + starsFor(level.id);
    }, 0);
  }

  function maxStars() {
    return MAX_STARS;
  }

  /**
   * Level 1 is always open. Level i unlocks once level i-1 has at least one
   * star, which makes the hub a linear progression ladder.
   */
  function isUnlocked(levelId) {
    var index = LEVELS.findIndex(function (level) {
      return level.id === levelId;
    });
    if (index <= 0) return true;
    if (index === -1) return false;
    return starsFor(LEVELS[index - 1].id) >= 1;
  }

  /**
   * Grants XP only when `stars` beats the stored best for that level:
   * (stars - prevBest) * 40. Replaying worse never takes XP away.
   * @returns {number} XP gained (0 when there was no improvement).
   */
  function award(levelId, stars) {
    var best = starsFor(levelId);
    var next = Math.max(0, Math.min(3, Math.floor(stars || 0)));
    if (next <= best) return 0;

    var gained = (next - best) * 40;
    state.stars[levelId] = next;
    state.xp += gained;
    writeStore();
    return gained;
  }

  function rank() {
    var current = RANKS[0].label;
    RANKS.forEach(function (entry) {
      if (state.xp >= entry.min) current = entry.label;
    });
    return current;
  }

  /**
   * @returns {{label:string, pct:number}} pct = progress (0-100) toward the
   * *next* rank; 100 once the top rank is reached.
   */
  function rankProgress() {
    var index = 0;
    for (var i = 0; i < RANKS.length; i += 1) {
      if (state.xp >= RANKS[i].min) index = i;
    }
    var label = RANKS[index].label;

    if (index === RANKS.length - 1) {
      return { label: label, pct: 100 };
    }

    var floor = RANKS[index].min;
    var ceiling = RANKS[index + 1].min;
    var pct = Math.round(((state.xp - floor) / (ceiling - floor)) * 100);
    return { label: label, pct: Math.max(0, Math.min(100, pct)) };
  }

  function reset() {
    state = { xp: 0, stars: {} };
    writeStore();
  }

  /** "★★★" for 3, "★★☆" for 2, "☆☆☆" for 0 — fixed 3-char star row. */
  function starMarkup(n) {
    var filled = Math.max(0, Math.min(3, Math.floor(n || 0)));
    var out = "";
    for (var i = 0; i < 3; i += 1) {
      out += i < filled ? "★" : "☆";
    }
    return out;
  }

  /* ------------------------------------------------------------------- HUD */

  var RANK_BAR_THRESHOLDS = RANKS;

  /**
   * Fills every element annotated with a data-hud attribute. Called by each
   * page after its DOM is built so the hub and game pages stay in sync.
   *
   * Supported attributes:
   *   xp             -> "120 XP"
   *   stars          -> "5 / 12 ★"
   *   rank           -> rank label
   *   rank-bar       -> element.style.width = pct + "%"
   *   level-<id>     -> star markup for that level
   *   lock-<id>      -> toggles the `hidden` attribute (hidden = unlocked)
   */
  function renderHud() {
    var progress = rankProgress();

    document.querySelectorAll('[data-hud="xp"]').forEach(function (el) {
      el.textContent = state.xp + " XP";
    });
    document.querySelectorAll('[data-hud="stars"]').forEach(function (el) {
      el.textContent = totalStars() + " / " + MAX_STARS + " ★";
    });
    document.querySelectorAll('[data-hud="rank"]').forEach(function (el) {
      el.textContent = progress.label;
    });
    document.querySelectorAll('[data-hud="rank-bar"]').forEach(function (el) {
      el.style.width = progress.pct + "%";
      // Mirror the percentage onto the wrapping progressbar, if there is one.
      var bar = el.closest ? el.closest('[role="progressbar"]') : null;
      if (bar) bar.setAttribute("aria-valuenow", String(progress.pct));
    });

    LEVELS.forEach(function (level) {
      document
        .querySelectorAll('[data-hud="level-' + level.id + '"]')
        .forEach(function (el) {
          el.textContent = starMarkup(starsFor(level.id));
        });

      document
        .querySelectorAll('[data-hud="lock-' + level.id + '"]')
        .forEach(function (el) {
          el.hidden = isUnlocked(level.id);
        });
    });
  }

  // Keep the thresholds reference honest for anyone reading the object.
  void RANK_BAR_THRESHOLDS;

  window.Progress = {
    LEVELS: LEVELS,
    starsFor: starsFor,
    totalStars: totalStars,
    maxStars: maxStars,
    isUnlocked: isUnlocked,
    award: award,
    rank: rank,
    rankProgress: rankProgress,
    reset: reset,
    starMarkup: starMarkup,
    renderHud: renderHud
  };
})();
