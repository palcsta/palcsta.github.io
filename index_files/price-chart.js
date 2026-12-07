/*
 * Smooth area/line renderer for the electricity price chart.
 * Shared by index.html (via main.js) and the _charttest.html scratch page.
 *
 * The chart is drawn as a single <svg> stretched to the card width, so column
 * positions are computed as (i + 0.5) / count — the same centers the weather
 * row and hour markers use (both rows are gap-less flex rows).
 */
(function (global) {
    const CHART_W = 1000;
    const CHART_H = 100;

    // Warmth scale: cheap = green, expensive = cool/purple-blue.
    function priceColor(price) {
        if (price < 10) return "#22c55e"; // greenish
        if (price < 20) return "#eab308"; // yellowish
        if (price < 30) return "#ef4444"; // reddish
        if (price < 40) return "#a855f7"; // purplish
        return "#3b82f6";                 // blueish
    }

    // The same warmth scale expressed as [price, color] breakpoints, used to
    // build a vertical gradient: top of the chart = expensive, bottom = cheap.
    const COLOR_STOPS = [
        [0, "#22c55e"],
        [10, "#22c55e"],
        [20, "#eab308"],
        [30, "#ef4444"],
        [40, "#a855f7"],
        [50, "#3b82f6"]
    ];

    // Catmull-Rom -> cubic Bézier, so the line flows smoothly through every
    // price point instead of zig-zagging between hourly samples.
    function buildSmoothPath(points) {
        if (!points.length) return "";
        const fmt = n => n.toFixed(2);
        if (points.length === 1) return `M ${fmt(points[0][0])} ${fmt(points[0][1])}`;

        let d = `M ${fmt(points[0][0])} ${fmt(points[0][1])}`;
        const tension = 1 / 6;
        for (let i = 0; i < points.length - 1; i++) {
            const p0 = points[i - 1] || points[i];
            const p1 = points[i];
            const p2 = points[i + 1];
            const p3 = points[i + 2] || p2;
            const c1x = p1[0] + (p2[0] - p0[0]) * tension;
            const c1y = p1[1] + (p2[1] - p0[1]) * tension;
            const c2x = p2[0] - (p3[0] - p1[0]) * tension;
            const c2y = p2[1] - (p3[1] - p1[1]) * tension;
            d += ` C ${fmt(c1x)} ${fmt(c1y)}, ${fmt(c2x)} ${fmt(c2y)}, ${fmt(p2[0])} ${fmt(p2[1])}`;
        }
        return d;
    }

    // Gradient stops for the line: the warmth scale mapped onto the y axis.
    function buildGradientStops(domainMin, domainMax) {
        const domain = domainMax - domainMin;
        const stops = [];
        const add = (price, color) => {
            const offset = Math.min(1, Math.max(0, (domainMax - price) / domain));
            if (stops.some(s => Math.abs(s.offset - offset) < 0.001)) return;
            stops.push({ offset, color });
        };
        COLOR_STOPS.forEach(([price, color]) => {
            if (price > domainMin && price < domainMax) add(price, color);
        });
        add(domainMax, priceColor(domainMax));
        add(domainMin, priceColor(domainMin));
        return stops.sort((a, b) => a.offset - b.offset);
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

        // Pad the domain so the line never touches the card edges (and so a
        // perfectly flat series still renders with a visible range).
        const pad = spread > 0 ? spread * 0.12 : Math.max(Math.abs(maxPrice) * 0.1, 1);
        const domainMax = maxPrice + pad;
        const domainMin = minPrice - pad;
        const domain = domainMax - domainMin;

        const xFor = index => ((index + 0.5) / count) * CHART_W;
        const yFor = price => CHART_H * (1 - (price - domainMin) / domain);
        const bottomPct = price => ((price - domainMin) / domain) * 100;
        const leftPct = index => ((index + 0.5) / count) * 100;

        // Anchor the first/last sample to the card edges so the stroke and the
        // fill are full-bleed instead of stopping half a column short.
        const samples = prices.map((p, i) => [xFor(i), yFor(p.price)]);
        const points = [
            [0, samples[0][1]],
            ...samples,
            [CHART_W, samples[samples.length - 1][1]]
        ];
        const linePath = buildSmoothPath(points);
        const areaPath = `${linePath} L ${CHART_W} ${CHART_H} L 0 ${CHART_H} Z`;

        const stopsHtml = buildGradientStops(domainMin, domainMax)
            .map(s => `<stop offset="${s.offset.toFixed(4)}" stop-color="${s.color}"></stop>`)
            .join("");

        const currentIndex = opts.currentIndex != null
            ? opts.currentIndex
            : findCurrentIndex(prices, now);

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

        // Keep the old "negative price" signal: a dashed zero baseline.
        const zeroLineHtml = domainMin < 0 && domainMax > 0
            ? `<div class="price-zero-line" style="bottom: ${bottomPct(0).toFixed(2)}%"><span>0</span></div>`
            : "";

        return `
            <svg class="price-line-svg" viewBox="0 0 ${CHART_W} ${CHART_H}" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                <defs>
                    <linearGradient id="price-area-gradient" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${CHART_H}">
                        <stop offset="0" stop-color="#c89d54" stop-opacity="0.32"></stop>
                        <stop offset="1" stop-color="#c89d54" stop-opacity="0.1"></stop>
                    </linearGradient>
                    <linearGradient id="price-line-gradient" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${CHART_H}">
                        ${stopsHtml}
                    </linearGradient>
                </defs>
                ${areaPath ? `<path class="price-line-area" d="${areaPath}" fill="url(#price-area-gradient)"></path>` : ""}
                <path class="price-line-stroke" d="${linePath}" fill="none" stroke="url(#price-line-gradient)"></path>
            </svg>
            ${maxLineHtml}
            ${zeroLineHtml}
            ${markersHtml}
            ${dotHtml}
            <div class="price-hit-columns">${hitsHtml}</div>
        `;
    }

    global.buildPriceChartHtml = buildPriceChartHtml;
})(window);
