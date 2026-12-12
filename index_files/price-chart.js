/*
 * Electricity price chart: warm-coloured 15-minute bars only — one bar per
 * slot, height read against the zero line, colour read from the warmth scale.
 * Shared by index.html (via main.js) and the _charttest.html scratch page.
 *
 * The chart fills the card width, so column positions are computed as
 * (i + 0.5) / count — the same centers the weather row and hour markers use
 * (the weather row is a gap-less flex row, the bars are absolutely placed on
 * the very same left/width percentages).
 */
(function (global) {
    // Bar gutter, in CSS pixels, on each side of a slot. The offsets cancel
    // out in the middle of the slot, so bar centers stay exactly on
    // (i + 0.5) / count — the hour markers and weather icons keep lining up.
    const BAR_GUTTER_PX = 1.5;

    // Warmth scale in snt: cheap = green, expensive = cool/purple-blue.
    // Tuned to Finnish day-ahead prices — a normal day lives between ~0.3 and
    // 5 snt and winter spikes reach 20+, so a genuinely cheap day reads green
    // while only real spikes turn red/purple. Negative prices clamp to the
    // cheapest (green) end.
    const WARMTH = [
        [0, "#22c55e"],   // free (or paying you)
        [0.5, "#22c55e"], // very cheap
        [1.5, "#eab308"], // cheap-ish
        [4, "#ef4444"],   // getting pricey
        [10, "#a855f7"],  // expensive
        [20, "#3b82f6"]   // spike
    ];

    function mixHex(a, b, t) {
        const parse = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
        const [ar, ag, ab] = parse(a);
        const [br, bg, bb] = parse(b);
        const to255 = v => Math.round(v).toString(16).padStart(2, "0");
        return `#${to255(ar + (br - ar) * t)}${to255(ag + (bg - ag) * t)}${to255(ab + (bb - ab) * t)}`;
    }

    // Color for one price: linear blend between the bracketing thresholds.
    function priceColor(price) {
        if (price <= WARMTH[0][0]) return WARMTH[0][1];
        for (let i = 1; i < WARMTH.length; i++) {
            const [prevPrice, prevColor] = WARMTH[i - 1];
            const [nextPrice, nextColor] = WARMTH[i];
            if (price <= nextPrice) {
                if (nextPrice === prevPrice || price === prevPrice) return prevColor;
                return mixHex(prevColor, nextColor, (price - prevPrice) / (nextPrice - prevPrice));
            }
        }
        return WARMTH[WARMTH.length - 1][1];
    }

    function findCurrentIndex(prices, now) {
        for (let i = 0; i < prices.length; i++) {
            if (now >= new Date(prices[i].startDate) && now <= new Date(prices[i].endDate)) return i;
        }
        for (let i = prices.length - 1; i >= 0; i--) {
            if (new Date(prices[i].startDate) <= now) return i;
        }
        return 0;
    }

    function buildPriceChartHtml(prices, now, opts) {
        opts = opts || {};
        const timeFormatter = opts.timeFormatter;
        const hourFormatter = opts.hourFormatter;
        const count = prices.length;
        if (!count) return "";

        const values = prices.map(p => p.price);
        const maxPrice = Math.max(...values);
        const minPrice = Math.min(...values);
        const spread = maxPrice - minPrice;

        // Bars are read against the zero line, so the domain has to contain 0:
        // the floor sits a little below it (or below a negative minimum) and
        // only the top gets the padding that keeps the priciest bar off the
        // card edge. Anchoring the floor at the window minimum instead — as
        // this used to — inflated every difference: a 15–25 snt window drew
        // the 15 snt bar at 10% and the 25 snt bar at 90%, i.e. a 1.7x price
        // gap rendered as a 9x one.
        const pad = spread > 0 ? spread * 0.12 : Math.max(Math.abs(maxPrice) * 0.1, 1);
        const domainMin = Math.min(minPrice, 0) - (minPrice < 0 ? pad : pad * 0.25);
        const domainMax = Math.max(maxPrice, 0) + (maxPrice > 0 ? pad : pad * 0.25);
        const domain = domainMax - domainMin;

        const bottomPct = price => ((price - domainMin) / domain) * 100;
        const leftPct = index => ((index + 0.5) / count) * 100;

        // Every bar grows up from zero (or hangs below it when the price is
        // negative), so the zero line is the baseline of the whole chart.
        const baselinePct = bottomPct(0);

        const currentIndex = opts.currentIndex != null
            ? opts.currentIndex
            : findCurrentIndex(prices, now);

        // --- Base layer: one bar per price slot --------------------------
        const slotPct = 100 / count;
        const barsHtml = prices.map((p, index) => {
            const below = p.price < 0;
            const height = Math.abs(p.price) / domain * 100;
            const ratio = spread > 0 ? (p.price - minPrice) / spread : 0.5;

            const vertical = below
                ? `top: ${(100 - baselinePct).toFixed(2)}%`
                : `bottom: ${baselinePct.toFixed(2)}%`;

            const cls = [
                "price-bar",
                index === currentIndex ? "is-current" : "",
                below ? "is-below" : ""
            ].filter(Boolean).join(" ");

            return `
                <div class="${cls}"
                     style="left: calc(${(index * slotPct).toFixed(4)}% + ${BAR_GUTTER_PX}px);
                            width: calc(${slotPct.toFixed(4)}% - ${BAR_GUTTER_PX * 2}px);
                            ${vertical};
                            height: ${height.toFixed(2)}%;
                            --bar-ratio: ${ratio.toFixed(3)};
                            --bar-color: ${priceColor(p.price)}"></div>
            `;
        }).join("");

        // --- Overlay pieces ---------------------------------------------
        const markersHtml = prices.map((p, index) => {
            const start = new Date(p.startDate);
            if (!hourFormatter || start.getMinutes() !== 0) return "";
            return `
                <div class="price-hour-marker" style="left: ${leftPct(index).toFixed(2)}%">
                    <span class="price-hour-label">${hourFormatter.format(start)}</span>
                </div>
            `;
        }).join("");

        const hitsHtml = prices.map((p, index) => {
            const start = new Date(p.startDate);
            const end = new Date(p.endDate);
            const range = timeFormatter
                ? `${timeFormatter.format(start)} – ${timeFormatter.format(end)}`
                : "";
            const cls = index === currentIndex ? " is-current" : "";
            return `<div class="price-hit-column${cls}" title="${range}: ${p.price.toFixed(2)} snt"></div>`;
        }).join("");

        const current = prices[currentIndex];
        const dotHtml = current
            ? `<span class="price-current-dot" style="left: ${leftPct(currentIndex).toFixed(2)}%; bottom: ${bottomPct(current.price).toFixed(2)}%; --dot-color: ${priceColor(current.price)}"></span>`
            : "";

        const maxLineHtml = `
            <div class="price-max-line" style="bottom: ${bottomPct(maxPrice).toFixed(2)}%">
                <span>${maxPrice.toFixed(1)}</span>
            </div>
        `;

        // The baseline of the scale, always drawn: it is what makes the bar
        // heights readable as prices rather than as window-relative shapes.
        const zeroLineHtml = `
            <div class="price-zero-line" style="bottom: ${baselinePct.toFixed(2)}%"><span>0</span></div>
        `;

        // Bars only — no line overlay: the zero line and the bar colours
        // carry the reading on their own.
        return `
            <div class="price-bars" aria-hidden="true">${barsHtml}</div>
            ${maxLineHtml}
            ${zeroLineHtml}
            ${markersHtml}
            ${dotHtml}
            <div class="price-hit-columns">${hitsHtml}</div>
        `;
    }

    global.buildPriceChartHtml = buildPriceChartHtml;
})(window);
