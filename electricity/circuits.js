/**
 * circuits.js — Level 2: Circuit Builder.
 *
 * The board is an undirected graph:
 *   nodes     = clickable terminals
 *   fixed     = battery / bulbs / switch (edges the player cannot move)
 *   wires     = edges the player draws by clicking two terminals
 *
 * ── How the circuit is evaluated ────────────────────────────────────────────
 * The battery is the source and is *excluded* from reachability: we ask "can
 * current get from the + terminal to the − terminal using only wires and
 * closed switches?" — if yes, that is a SHORT (the load has been bypassed).
 *
 * A bulb edge (a, b) is LIT when some +→− path uses it. Because the graph is
 * undirected we test that as
 *     (reach(+, a) && reach(b, −)) || (reach(+, b) && reach(a, −))
 * computed on the graph *with that bulb edge removed*, so the traversal up to
 * `a` and away from `b` cannot cheat by passing through the bulb itself.
 *
 * When a short exists every bulb reads OFF — ideal wires steal all the current.
 */
(function () {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";
  var SHORT_MSG = "Short circuit! Current is bypassing the bulb.";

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

  function fail(message, tone) {
    return { ok: false, message: message, tone: tone || "error" };
  }

  function pass(message) {
    return { ok: true, message: message, tone: "success" };
  }

  /* ====================================================== puzzle definitions */

  function bulb(id, a, b, name) {
    return { type: "bulb", id: id, a: a, b: b, name: name };
  }

  var PUZZLES = [
    {
      id: "first-light",
      title: "First Light",
      brief: "Close the loop so current flows through the bulb.",
      minWires: 2,
      nodes: [
        { id: "bp", x: 90, y: 80, label: "+" },
        { id: "bn", x: 90, y: 260, label: "−" },
        { id: "t1", x: 560, y: 80 },
        { id: "t2", x: 560, y: 260 }
      ],
      components: [
        { type: "battery", a: "bp", b: "bn" },
        bulb("lamp", "t1", "t2", "Lamp")
      ],
      hints: [["bp", "t1"], ["t2", "bn"]],
      goal: function (puzzle, wires, sw) {
        var a = analyze(puzzle, wires, sw);
        if (a.short) return fail(SHORT_MSG);
        if (!a.bulbs[0].lit) {
          return fail(
            "The loop is still open — lay wires from + to − so current can travel through the lamp.",
            "info"
          );
        }
        return pass("Closed loop! Current flows from +, through the lamp, back to −.");
      }
    },

    {
      id: "switch-control",
      title: "Switch Control",
      brief: "The switch must sit in the current path: lamp ON when closed, OFF when open.",
      minWires: 3,
      nodes: [
        { id: "bp", x: 80, y: 80, label: "+" },
        { id: "bn", x: 80, y: 270, label: "−" },
        { id: "s1", x: 260, y: 60 },
        { id: "s2", x: 430, y: 60 },
        { id: "b1", x: 570, y: 130 },
        { id: "b2", x: 570, y: 270 }
      ],
      components: [
        { type: "battery", a: "bp", b: "bn" },
        { type: "switch", id: "sw1", a: "s1", b: "s2", name: "Switch" },
        bulb("lamp", "b1", "b2", "Lamp")
      ],
      hints: [["bp", "s1"], ["s2", "b1"], ["b2", "bn"]],
      goal: function (puzzle, wires) {
        var closed = analyze(puzzle, wires, true);
        var open = analyze(puzzle, wires, false);
        if (closed.short || open.short) return fail(SHORT_MSG);
        if (!closed.bulbs[0].lit) {
          return fail(
            "With the switch closed the lamp is still dark — finish the loop through it.",
            "info"
          );
        }
        if (open.bulbs[0].lit) {
          return fail(
            "The lamp lights even with the switch OPEN, so the switch isn't in the current path. Put it in series with the lamp."
          );
        }
        return pass("The switch really controls the lamp — closed lights it, open kills it.");
      }
    },

    {
      id: "parallel-twins",
      title: "Parallel Twins",
      brief: "Light both bulbs — and make them independent, so removing one never kills the other.",
      minWires: 4,
      nodes: [
        { id: "bp", x: 70, y: 70, label: "+" },
        { id: "bn", x: 70, y: 280, label: "−" },
        { id: "a1", x: 330, y: 70 },
        { id: "a2", x: 330, y: 280 },
        { id: "b1", x: 560, y: 70 },
        { id: "b2", x: 560, y: 280 }
      ],
      components: [
        { type: "battery", a: "bp", b: "bn" },
        bulb("bulbA", "a1", "a2", "Bulb A"),
        bulb("bulbB", "b1", "b2", "Bulb B")
      ],
      hints: [["bp", "a1"], ["a2", "bn"], ["a1", "b1"], ["a2", "b2"]],
      goal: function (puzzle, wires, sw) {
        var a = analyze(puzzle, wires, sw);
        if (a.short) return fail(SHORT_MSG);
        if (!a.bulbs[0].lit || !a.bulbs[1].lit) {
          return fail(
            "Both bulbs must be lit — each one needs its own complete path back to the battery.",
            "info"
          );
        }
        var bulbA = componentById(puzzle, "bulbA");
        var bulbB = componentById(puzzle, "bulbB");
        var independentA = isBulbLit(puzzle, wires, sw, bulbB, bulbA);
        var independentB = isBulbLit(puzzle, wires, sw, bulbA, bulbB);
        if (!independentA || !independentB) {
          return fail("Both bulbs share one path — that's series. They need independent branches.");
        }
        return pass("True parallel: two independent branches, both lit, either one survives alone.");
      }
    },

    {
      id: "series-chain",
      title: "Series Chain",
      brief: "Light both bulbs with a single loop — removing either one must kill the other.",
      minWires: 3,
      nodes: [
        { id: "bp", x: 70, y: 70, label: "+" },
        { id: "bn", x: 70, y: 280, label: "−" },
        { id: "a1", x: 250, y: 70 },
        { id: "a2", x: 390, y: 70 },
        { id: "c1", x: 470, y: 70 },
        { id: "c2", x: 610, y: 70 },
        { id: "corner", x: 610, y: 280 }
      ],
      components: [
        { type: "battery", a: "bp", b: "bn" },
        bulb("bulbA", "a1", "a2", "Bulb A"),
        bulb("bulbB", "c1", "c2", "Bulb B")
      ],
      hints: [["bp", "a1"], ["a2", "c1"], ["c2", "bn"]],
      goal: function (puzzle, wires, sw) {
        var a = analyze(puzzle, wires, sw);
        if (a.short) return fail(SHORT_MSG);
        if (!a.bulbs[0].lit || !a.bulbs[1].lit) {
          return fail(
            "The chain is broken — every component must sit on one continuous loop from + to −.",
            "info"
          );
        }
        var bulbA = componentById(puzzle, "bulbA");
        var bulbB = componentById(puzzle, "bulbB");
        var dependentA = !isBulbLit(puzzle, wires, sw, bulbB, bulbA);
        var dependentB = !isBulbLit(puzzle, wires, sw, bulbA, bulbB);
        if (!dependentA || !dependentB) {
          return fail(
            "Those bulbs behave independently, so they're wired in parallel. A series chain shares a single path."
          );
        }
        return pass("One single loop: pull either bulb out and the other goes dark. That's series.");
      }
    }
  ];

  /* ======================================================= graph evaluation */

  function batteryOf(puzzle) {
    for (var i = 0; i < puzzle.components.length; i += 1) {
      if (puzzle.components[i].type === "battery") return puzzle.components[i];
    }
    return null;
  }

  function componentById(puzzle, id) {
    for (var i = 0; i < puzzle.components.length; i += 1) {
      if (puzzle.components[i].id === id) return puzzle.components[i];
    }
    return null;
  }

  /**
   * Every traversable edge for a given switch state.
   * `skip` / `skip2` drop components from the graph — used to test whether a
   * bulb sits on a +→− path without letting that path cheat through the bulb
   * (or through a second bulb, for the independence tests).
   */
  function buildEdges(puzzle, wires, swClosed, skip, skip2) {
    var edges = [];
    wires.forEach(function (w) {
      edges.push({ a: w.a, b: w.b });
    });
    puzzle.components.forEach(function (c) {
      if (c.type === "battery") return; // the source is not part of reachability
      if (c.type === "switch" && !swClosed) return;
      if (c === skip || c === skip2) return;
      edges.push({ a: c.a, b: c.b });
    });
    return edges;
  }

  /** Undirected flood fill from `start`; returns a map of reachable node ids. */
  function reachable(start, edges) {
    var adj = Object.create(null);
    edges.forEach(function (e) {
      (adj[e.a] || (adj[e.a] = [])).push(e.b);
      (adj[e.b] || (adj[e.b] = [])).push(e.a);
    });

    var seen = Object.create(null);
    seen[start] = true;
    var stack = [start];
    while (stack.length) {
      var node = stack.pop();
      var next = adj[node] || [];
      for (var i = 0; i < next.length; i += 1) {
        if (!seen[next[i]]) {
          seen[next[i]] = true;
          stack.push(next[i]);
        }
      }
    }
    return seen;
  }

  /**
   * + reaches − using only wires and closed switches → short circuit.
   * Bulbs are deliberately excluded: they are a load, not a bypass.
   */
  function isShort(puzzle, wires, swClosed) {
    var bat = batteryOf(puzzle);
    var edges = [];
    wires.forEach(function (w) {
      edges.push({ a: w.a, b: w.b });
    });
    puzzle.components.forEach(function (c) {
      if (c.type === "switch" && swClosed) edges.push({ a: c.a, b: c.b });
    });
    return !!reachable(bat.a, edges)[bat.b];
  }

  /** Is `target` bulb on a +→− path? `alsoRemove` drops a second bulb too. */
  function isBulbLit(puzzle, wires, swClosed, target, alsoRemove) {
    var bat = batteryOf(puzzle);
    var edges = buildEdges(puzzle, wires, swClosed, target, alsoRemove);
    var fromPlus = reachable(bat.a, edges);
    var fromMinus = reachable(bat.b, edges);
    return (
      (fromPlus[target.a] && fromMinus[target.b]) ||
      (fromPlus[target.b] && fromMinus[target.a])
    );
  }

  /** Full snapshot: short flag + per-bulb lit state. */
  function analyze(puzzle, wires, swClosed) {
    var short = isShort(puzzle, wires, swClosed);
    var bulbs = puzzle.components
      .filter(function (c) {
        return c.type === "bulb";
      })
      .map(function (c) {
        // Ideal wires bypass an ideal load entirely, so a short forces every
        // bulb off even though the reachability test would say "lit".
        return { comp: c, lit: !short && isBulbLit(puzzle, wires, swClosed, c) };
      });
    return { short: short, bulbs: bulbs };
  }

  /* ================================================== wire route geometry */

  function nodeOf(puzzle, id) {
    for (var i = 0; i < puzzle.nodes.length; i += 1) {
      if (puzzle.nodes[i].id === id) return puzzle.nodes[i];
    }
    return null;
  }

  function distToSegment(px, py, ax, ay, bx, by) {
    var dx = bx - ax;
    var dy = by - ay;
    var len2 = dx * dx + dy * dy;
    var t = 0;
    if (len2 > 0) {
      t = ((px - ax) * dx + (py - ay) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
    }
    var cx = ax + t * dx;
    var cy = ay + t * dy;
    return Math.sqrt((px - cx) * (px - cx) + (py - cy) * (py - cy));
  }

  /** Static things a routed wire should try not to drive straight through. */
  function obstaclesFor(puzzle, a, b) {
    var list = [];
    puzzle.nodes.forEach(function (n) {
      if (n.id === a.id || n.id === b.id) return;
      list.push({ x: n.x, y: n.y, r: 24 });
    });
    puzzle.components.forEach(function (c) {
      if (c.type === "battery") return; // the battery always sits between a and b
      var na = nodeOf(puzzle, c.a);
      var nb = nodeOf(puzzle, c.b);
      if (!na || !nb) return;
      list.push({
        x: (na.x + nb.x) / 2,
        y: (na.y + nb.y) / 2,
        r: c.type === "bulb" ? 40 : 34
      });
    });
    return list;
  }

  function routePenalty(points, obstacles) {
    var score = 0;
    for (var i = 0; i < points.length - 1; i += 1) {
      var p1 = points[i];
      var p2 = points[i + 1];
      for (var j = 0; j < obstacles.length; j += 1) {
        var o = obstacles[j];
        var d = distToSegment(o.x, o.y, p1.x, p1.y, p2.x, p2.y);
        if (d < o.r) score += o.r - d;
      }
    }
    return score;
  }

  /**
   * Choose a clean route between two terminals. Straight/aligned runs win when
   * nothing is in the way; otherwise we score an L-shaped elbow (and, for
   * aligned pairs blocked by a node, a raised Z-detour) against nearby
   * terminals and components and take the cheapest. That keeps the classic
   * parallel solution on tidy horizontal rails and lets the series-chain wire
   * duck through the corner node instead of slicing across both bulbs.
   */
  function routeWire(puzzle, a, b) {
    var candidates = [];
    var aligned = Math.abs(a.x - b.x) < 1 || Math.abs(a.y - b.y) < 1;

    if (aligned) {
      candidates.push([a, b]);

      // Blocked straight run: hop over/under the obstruction. The detour is
      // offset perpendicular to the run — vertically for a horizontal wire,
      // horizontally for a vertical one.
      var dx = b.x - a.x;
      var dy = b.y - a.y;
      var horizontal = Math.abs(dy) < 1;
      var off = 34;
      [-off, off].forEach(function (o) {
        var mid1 = horizontal
          ? { x: a.x + dx * 0.3, y: a.y + o }
          : { x: a.x + o, y: a.y + dy * 0.3 };
        var mid2 = horizontal
          ? { x: a.x + dx * 0.7, y: a.y + o }
          : { x: a.x + o, y: a.y + dy * 0.7 };
        candidates.push([a, mid1, mid2, b]);
      });
    } else {
      candidates.push([a, { x: b.x, y: a.y }, b]);
      candidates.push([a, { x: a.x, y: b.y }, b]);
    }

    var obstacles = obstaclesFor(puzzle, a, b);
    var best = candidates[0];
    var bestScore = Infinity;
    candidates.forEach(function (pts) {
      var score = routePenalty(pts, obstacles);
      if (score < bestScore) {
        bestScore = score;
        best = pts;
      }
    });
    return best;
  }

  /* ================================================================ state */

  var state = {
    index: 0,
    wires: [],
    selected: null,
    swClosed: true,
    solved: [false, false, false, false],
    puzzleStars: [0, 0, 0, 0],
    wasOk: false
  };

  var wireLayer = el("wireLayer");
  var componentLayer = el("componentLayer");
  var nodeLayer = el("nodeLayer");
  var board = el("board");
  var statusEl = el("boardStatus");
  var overlay = el("completeOverlay");
  var hintTimerId = 0;

  function puzzle() {
    return PUZZLES[state.index];
  }

  /* ============================================================== render */

  function pointsToString(points) {
    return points
      .map(function (p) {
        return p.x + "," + p.y;
      })
      .join(" ");
  }

  function renderWires() {
    var p = puzzle();
    var edges = buildEdges(p, state.wires, state.swClosed);
    var bat = batteryOf(p);
    var fromPlus = reachable(bat.a, edges);
    var fromMinus = reachable(bat.b, edges);

    state.wires.forEach(function (w, index) {
      var a = nodeOf(p, w.a);
      var b = nodeOf(p, w.b);
      var d = pointsToString(routeWire(p, a, b));

      // Live when the wire bridges the + side to the − side of the network.
      var live =
        (fromPlus[w.a] && fromMinus[w.b]) || (fromPlus[w.b] && fromMinus[w.a]);

      wireLayer.appendChild(
        make("polyline", {
          points: d,
          class: "wire" + (live ? " is-live" : ""),
          fill: "none",
          stroke: "var(--accent)",
          "stroke-width": "5",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          "data-wire": String(index)
        })
      );
      // Fat invisible hit target so thin wires stay clickable on touch screens.
      wireLayer.appendChild(
        make("polyline", {
          points: d,
          class: "wire-hit",
          fill: "none",
          stroke: "rgba(0,0,0,0)",
          "stroke-width": "18",
          "stroke-linecap": "round",
          "pointer-events": "stroke",
          "data-wire": String(index)
        })
      );
    });
  }

  function renderBattery(c) {
    var a = nodeOf(puzzle(), c.a);
    var b = nodeOf(puzzle(), c.b);
    var mx = (a.x + b.x) / 2;
    var my = (a.y + b.y) / 2;
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var ux = dx / len;
    var uy = dy / len;
    var px = -uy;
    var py = ux;
    var gap = 11;
    var g = make("g", { class: "component-battery" });

    // stubs running from each terminal up to its plate
    g.appendChild(
      make("line", {
        x1: a.x, y1: a.y, x2: mx - gap * ux, y2: my - gap * uy,
        stroke: "var(--text)", "stroke-width": "4", "stroke-linecap": "round"
      })
    );
    g.appendChild(
      make("line", {
        x1: mx + gap * ux, y1: my + gap * uy, x2: b.x, y2: b.y,
        stroke: "var(--text)", "stroke-width": "4", "stroke-linecap": "round"
      })
    );

    // long plate = positive (sits on the + side), short plate = negative
    g.appendChild(
      make("line", {
        x1: mx - gap * ux - 24 * px, y1: my - gap * uy - 24 * py,
        x2: mx - gap * ux + 24 * px, y2: my - gap * uy + 24 * py,
        stroke: "var(--text)", "stroke-width": "4", "stroke-linecap": "round"
      })
    );
    g.appendChild(
      make("line", {
        x1: mx + gap * ux - 12 * px, y1: my + gap * uy - 12 * py,
        x2: mx + gap * ux + 12 * px, y2: my + gap * uy + 12 * py,
        stroke: "var(--text)", "stroke-width": "4", "stroke-linecap": "round"
      })
    );

    // polarity labels sit outside the loop, on whichever side has more room
    var side = mx < 330 ? -1 : 1;
    g.appendChild(
      make("text", {
        x: mx + side * 36, y: my - 4,
        "text-anchor": "middle", class: "node-badge", fill: "var(--accent-strong)"
      }, "+")
    );
    g.appendChild(
      make("text", {
        x: mx + side * 36, y: my + 26,
        "text-anchor": "middle", class: "node-badge"
      }, "−")
    );

    g.appendChild(make("title", {}, "Battery"));
    componentLayer.appendChild(g);
  }

  function renderBulb(c, lit) {
    var a = nodeOf(puzzle(), c.a);
    var b = nodeOf(puzzle(), c.b);
    var mx = (a.x + b.x) / 2;
    var my = (a.y + b.y) / 2;
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var ux = dx / len;
    var uy = dy / len;
    var px = -uy;
    var py = ux;
    var r = 24;
    var g = make("g", { class: "component-bulb" + (lit ? " bulb-lit" : "") });

    g.appendChild(
      make("line", {
        x1: a.x, y1: a.y, x2: mx - r * ux, y2: my - r * uy,
        stroke: "var(--text)", "stroke-width": "4", "stroke-linecap": "round"
      })
    );
    g.appendChild(
      make("line", {
        x1: mx + r * ux, y1: my + r * uy, x2: b.x, y2: b.y,
        stroke: "var(--text)", "stroke-width": "4", "stroke-linecap": "round"
      })
    );

    g.appendChild(
      make("circle", {
        cx: mx, cy: my, r: r, class: "bulb-glass",
        fill: "var(--surface-strong)", stroke: "var(--text)", "stroke-width": "4"
      })
    );

    var cross = make("g", {
      class: "bulb-cross", stroke: "var(--text)",
      "stroke-width": "3.5", "stroke-linecap": "round"
    });
    cross.appendChild(
      make("line", {
        x1: mx + 16 * ux + 16 * px, y1: my + 16 * uy + 16 * py,
        x2: mx - 16 * ux - 16 * px, y2: my - 16 * uy - 16 * py
      })
    );
    cross.appendChild(
      make("line", {
        x1: mx + 16 * ux - 16 * px, y1: my + 16 * uy - 16 * py,
        x2: mx - 16 * ux + 16 * px, y2: my - 16 * uy + 16 * py
      })
    );
    g.appendChild(cross);

    if (c.name) {
      g.appendChild(
        make("text", {
          x: mx, y: my + r + 22, "text-anchor": "middle", class: "node-badge"
        }, c.name + (lit ? " · ON" : " · OFF"))
      );
    }

    g.appendChild(make("title", {}, (c.name || "Bulb") + (lit ? " (on)" : " (off)")));
    componentLayer.appendChild(g);
  }

  function renderSwitch(c) {
    var a = nodeOf(puzzle(), c.a);
    var b = nodeOf(puzzle(), c.b);
    var mx = (a.x + b.x) / 2;
    var my = (a.y + b.y) / 2;
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var ux = dx / len;
    var uy = dy / len;
    var gap = 20;
    var c1 = { x: mx - gap * ux, y: my - gap * uy };
    var c2 = { x: mx + gap * ux, y: my + gap * uy };

    var g = make("g", {
      class: "component-switch" + (state.swClosed ? " is-closed" : " is-open"),
      "data-switch": c.id,
      role: "button",
      tabindex: "0",
      "aria-label": "Switch, currently " + (state.swClosed ? "closed" : "open")
    });

    g.appendChild(
      make("line", {
        x1: a.x, y1: a.y, x2: c1.x, y2: c1.y,
        stroke: "var(--text)", "stroke-width": "4", "stroke-linecap": "round"
      })
    );
    g.appendChild(
      make("line", {
        x1: c2.x, y1: c2.y, x2: b.x, y2: b.y,
        stroke: "var(--text)", "stroke-width": "4", "stroke-linecap": "round"
      })
    );

    [c1, c2].forEach(function (contact) {
      g.appendChild(make("circle", { cx: contact.x, cy: contact.y, r: 4.5, fill: "var(--text)" }));
    });

    // lever lies flat across both contacts when closed, lifts when open
    var tip;
    if (state.swClosed) {
      tip = c2;
    } else {
      var angle = -Math.PI / 4;
      var vx = c2.x - c1.x;
      var vy = c2.y - c1.y;
      tip = {
        x: c1.x + vx * Math.cos(angle) - vy * Math.sin(angle),
        y: c1.y + vx * Math.sin(angle) + vy * Math.cos(angle)
      };
    }
    g.appendChild(
      make("line", {
        x1: c1.x, y1: c1.y, x2: tip.x, y2: tip.y,
        stroke: state.swClosed ? "var(--accent)" : "var(--muted)",
        "stroke-width": "5", "stroke-linecap": "round"
      })
    );

    if (c.name) {
      g.appendChild(
        make("text", {
          x: mx, y: my + 46, "text-anchor": "middle", class: "node-badge"
        }, c.name + (state.swClosed ? " · closed" : " · open"))
      );
    }

    // generous invisible hit area covering the whole switch
    var pad = 26;
    var minX = Math.min(c1.x, c2.x, tip.x);
    var minY = Math.min(c1.y, c2.y, tip.y);
    var maxX = Math.max(c1.x, c2.x, tip.x);
    var maxY = Math.max(c1.y, c2.y, tip.y);
    g.appendChild(
      make("rect", {
        x: minX - pad, y: minY - pad,
        width: maxX - minX + pad * 2, height: maxY - minY + pad * 2,
        fill: "rgba(0,0,0,0)", "pointer-events": "all", style: "cursor:pointer"
      })
    );

    g.appendChild(make("title", {}, "Click to toggle the switch"));
    componentLayer.appendChild(g);
  }

  function renderComponents() {
    var p = puzzle();
    var analysis = analyze(p, state.wires, state.swClosed);
    var litById = {};
    analysis.bulbs.forEach(function (b) {
      litById[b.comp.id] = b.lit;
    });

    p.components.forEach(function (c) {
      if (c.type === "battery") renderBattery(c);
      else if (c.type === "bulb") renderBulb(c, !!litById[c.id]);
      else if (c.type === "switch") renderSwitch(c);
    });
  }

  function renderNodes() {
    var p = puzzle();
    p.nodes.forEach(function (n) {
      var g = make("g", {
        class: "node" + (state.selected === n.id ? " node-selected" : ""),
        "data-node-id": n.id,
        role: "button",
        tabindex: "0",
        "aria-label": "Terminal " + (n.label || n.id)
      });

      g.appendChild(
        make("circle", {
          cx: n.x, cy: n.y, r: 10, class: "node-halo",
          fill: "none", stroke: "var(--accent)", "stroke-width": "3"
        })
      );
      g.appendChild(
        make("circle", {
          cx: n.x, cy: n.y, r: 8.5, class: "node-dot",
          fill: "var(--surface-strong)", stroke: "var(--accent)", "stroke-width": "3.5"
        })
      );
      if (n.label) {
        g.appendChild(
          make("text", {
            x: n.x - 26, y: n.y + 7, "text-anchor": "middle",
            class: "node-badge", fill: "var(--accent-strong)"
          }, n.label)
        );
      }
      // hit target last so it sits above the visible dot
      g.appendChild(
        make("circle", {
          cx: n.x, cy: n.y, r: 20, class: "node-hit",
          fill: "rgba(0,0,0,0)", "pointer-events": "all"
        })
      );

      g.appendChild(make("title", {}, "Terminal " + (n.label || n.id)));
      nodeLayer.appendChild(g);
    });
  }

  function renderBoard() {
    clear(wireLayer);
    clear(componentLayer);
    clear(nodeLayer);
    renderWires();
    renderComponents();
    renderNodes();
  }

  /* ============================================================== status */

  function setStatus(text, tone) {
    statusEl.className = "status" + (tone ? " is-" + tone : "");
    statusEl.textContent = text;
  }

  /* ============================================================ counters */

  function updateCounters() {
    var p = puzzle();
    var analysis = analyze(p, state.wires, state.swClosed);

    el("wireCount").textContent = String(state.wires.length);
    el("minWires").textContent = String(p.minWires);
    el("puzzleIndex").textContent = state.index + 1 + " / " + PUZZLES.length;
    el("puzzleIndex2").textContent = state.index + 1 + " / " + PUZZLES.length;
    el("solvedCount").textContent =
      state.solved.filter(Boolean).length + " / " + PUZZLES.length;

    var row = el("bulbStatus");
    clear(row);
    analysis.bulbs.forEach(function (b) {
      var span = document.createElement("span");
      span.className = "pill";
      var name = document.createElement("strong");
      name.textContent = (b.comp.name || "Bulb") + ":";
      span.appendChild(name);
      span.appendChild(document.createTextNode(b.lit ? " 💡 ON" : " OFF"));
      row.appendChild(span);
    });

    el("prevPuzzle").disabled = state.index === 0;
    el("nextPuzzle").disabled = !state.solved[state.index];
  }

  /* =============================================================== solve */

  function starsForWires(count, minWires) {
    if (count <= minWires) return 3;
    if (count <= minWires + 2) return 2;
    return 1;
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

  function onSolved() {
    var p = puzzle();
    var stars = starsForWires(state.wires.length, p.minWires);
    state.puzzleStars[state.index] = Math.max(state.puzzleStars[state.index], stars);
    state.solved[state.index] = true;

    var xp = window.Progress.award("circuits", stars);
    var isLast = state.index === PUZZLES.length - 1;
    var allSolved = state.solved.every(Boolean);

    renderOverlayStars(el("overlayStars"), stars);
    el("overlayTitle").textContent = isLast ? "Level complete!" : "Puzzle solved!";

    if (isLast && allSolved) {
      var best = Math.max.apply(null, state.puzzleStars);
      el("overlayText").textContent =
        "All four circuits built. Best puzzle: " + window.Progress.starMarkup(best) +
        ". This run used " + state.wires.length + " wires (par " + p.minWires + ").";
    } else {
      el("overlayText").textContent =
        p.title + " solved with " + state.wires.length + " wire" +
        (state.wires.length === 1 ? "" : "s") + " (par " + p.minWires + "). " +
        window.Progress.starMarkup(stars);
    }

    el("overlayXp").textContent =
      xp > 0 ? "+" + xp + " XP · " + window.Progress.rank()
             : "Already banked · " + window.Progress.rank();

    var nextBtn = el("nextOverlayBtn");
    nextBtn.textContent = isLast ? "Play again" : "Next puzzle";

    overlay.hidden = false;
    window.Progress.renderHud();
    updateCounters();
    nextBtn.focus();
  }

  /* =============================================================== edits */

  /** Re-render + re-validate. Always leaves the status line explaining why. */
  function afterEdit() {
    var p = puzzle();
    var result = p.goal(p, state.wires, state.swClosed);

    renderBoard();
    updateCounters();
    setStatus(result.message, result.ok ? "success" : result.tone || "info");

    if (result.ok && !state.wasOk) onSolved();
    state.wasOk = result.ok;
    return result;
  }

  function wireIndexBetween(a, b) {
    for (var i = 0; i < state.wires.length; i += 1) {
      var w = state.wires[i];
      if ((w.a === a && w.b === b) || (w.a === b && w.b === a)) return i;
    }
    return -1;
  }

  function selectNode(id) {
    if (state.selected === null) {
      state.selected = id;
      renderBoard();
      setStatus("Terminal selected — pick a second terminal to lay a wire.", "info");
      return;
    }
    if (state.selected === id) {
      state.selected = null;
      renderBoard();
      setStatus("Selection cleared.", "info");
      return;
    }

    var first = state.selected;
    state.selected = null;

    var existing = wireIndexBetween(first, id);
    if (existing >= 0) state.wires.splice(existing, 1);
    else state.wires.push({ a: first, b: id });

    afterEdit();
  }

  function toggleSwitch() {
    state.swClosed = !state.swClosed;
    afterEdit();
  }

  /* ========================================================== puzzle flow */

  function loadPuzzle(index) {
    state.index = Math.max(0, Math.min(PUZZLES.length - 1, index));
    state.wires = [];
    state.selected = null;
    state.swClosed = true;
    state.wasOk = false;
    window.clearTimeout(hintTimerId);

    var p = puzzle();
    el("puzzleTitle").textContent = state.index + 1 + ". " + p.title;
    el("puzzleBrief").textContent = p.brief;

    renderBoard();
    updateCounters();

    var result = p.goal(p, state.wires, state.swClosed);
    state.wasOk = result.ok;
    setStatus("Click two terminals to draw your first wire.", "info");
  }

  function clearHints() {
    document.querySelectorAll(".node.node-hint").forEach(function (n) {
      n.classList.remove("node-hint");
    });
  }

  function showHint() {
    var p = puzzle();
    var pair = null;
    for (var i = 0; i < p.hints.length; i += 1) {
      if (wireIndexBetween(p.hints[i][0], p.hints[i][1]) < 0) {
        pair = p.hints[i];
        break;
      }
    }

    window.clearTimeout(hintTimerId);
    clearHints();

    if (!pair) {
      setStatus("Every optimal wire is already down — check the switch and the bulbs.", "info");
      return;
    }

    pair.forEach(function (id) {
      var node = nodeLayer.querySelector('[data-node-id="' + id + '"]');
      if (node) node.classList.add("node-hint");
    });

    setStatus("Try wiring " + pair[0] + " to " + pair[1] + " — the two pulsing terminals.", "info");

    hintTimerId = window.setTimeout(clearHints, 2600);
  }

  /* ================================================================ wiring */

  function init() {
    board.addEventListener("click", function (event) {
      var switchEl = event.target.closest("[data-switch]");
      if (switchEl) {
        toggleSwitch();
        return;
      }

      var wireEl = event.target.closest("[data-wire]");
      if (wireEl) {
        var index = parseInt(wireEl.getAttribute("data-wire"), 10);
        if (!isNaN(index) && state.wires[index]) {
          state.wires.splice(index, 1);
          state.selected = null;
          afterEdit();
        }
        return;
      }

      var nodeEl = event.target.closest("[data-node-id]");
      if (nodeEl) {
        selectNode(nodeEl.getAttribute("data-node-id"));
        return;
      }

      if (state.selected !== null) {
        state.selected = null;
        renderBoard();
        setStatus("Selection cleared.", "info");
      }
    });

    // Keyboard: Enter/Space activates terminals and the switch.
    board.addEventListener("keydown", function (event) {
      if (event.key !== "Enter" && event.key !== " ") return;
      var target = event.target.closest("[data-node-id], [data-switch]");
      if (!target) return;
      event.preventDefault();
      if (target.hasAttribute("data-switch")) toggleSwitch();
      else selectNode(target.getAttribute("data-node-id"));
    });

    el("undoBtn").addEventListener("click", function () {
      if (!state.wires.length) {
        setStatus("Nothing to undo.", "info");
        return;
      }
      state.wires.pop();
      state.selected = null;
      afterEdit();
    });

    el("resetBtn").addEventListener("click", function () {
      state.wires = [];
      state.selected = null;
      state.swClosed = true;
      state.wasOk = false;
      afterEdit();
      setStatus("Board cleared. Start fresh.", "info");
    });

    el("hintBtn").addEventListener("click", showHint);

    el("prevPuzzle").addEventListener("click", function () {
      overlay.hidden = true;
      loadPuzzle(state.index - 1);
    });

    el("nextPuzzle").addEventListener("click", function () {
      overlay.hidden = true;
      loadPuzzle(state.index + 1);
    });

    el("nextOverlayBtn").addEventListener("click", function () {
      overlay.hidden = true;
      if (state.index < PUZZLES.length - 1) {
        loadPuzzle(state.index + 1);
      } else {
        // Level complete → start the whole run again from puzzle 1.
        state.solved = [false, false, false, false];
        state.puzzleStars = [0, 0, 0, 0];
        loadPuzzle(0);
      }
    });

    // Escape dismisses the overlay so the player can keep experimenting.
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !overlay.hidden) overlay.hidden = true;
    });

    loadPuzzle(0);
    window.Progress.renderHud();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
