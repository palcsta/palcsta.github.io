function detectBrowser() {
    const ua = navigator.userAgent;

    if (ua.includes("Edg")) {
        return "Edge";
    }
    if (ua.includes("Chrome")) {
        return "Chrome";
    }
    if (ua.includes("Firefox")) {
        return "Firefox";
    }
    if (ua.includes("Safari")) {
        return "Safari";
    }

    return "Unknown";
}

function detectDeviceType() {
    const mobilePattern = /Android|iPhone|iPad|iPod|Mobile/i;
    return mobilePattern.test(navigator.userAgent) ? "Mobile / Tablet" : "Desktop";
}

function detectOrientation() {
    if (window.screen.orientation && window.screen.orientation.type) {
        return window.screen.orientation.type.replace(/-/g, " ");
    }

    return window.innerWidth > window.innerHeight ? "landscape" : "portrait";
}

function getPreferredTheme() {
    const storedTheme = localStorage.getItem("theme");

    if (storedTheme === "dark" || storedTheme === "light") {
        return storedTheme;
    }

    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function setTheme(theme) {
    const toggle = document.getElementById("darkModeToggle");
    const isDark = theme === "dark";

    document.body.classList.toggle("dark-mode", isDark);

    if (toggle) {
        toggle.textContent = isDark ? "☀️" : "🌙";
        toggle.setAttribute("aria-pressed", String(isDark));
    }

    const themeElement = document.querySelector(".theme-status");
    if (themeElement) {
        themeElement.textContent = isDark ? "Dark" : "Light";
    }
}

function updateSessionInsights() {
    const browserElement = document.querySelector(".agent-short");
    const deviceElement = document.querySelector(".mobile");
    const orientationElement = document.querySelector(".screen");
    const themeElement = document.querySelector(".theme-status");

    if (browserElement) {
        browserElement.textContent = detectBrowser();
    }
    if (deviceElement) {
        deviceElement.textContent = detectDeviceType();
    }
    if (orientationElement) {
        orientationElement.textContent = detectOrientation();
    }
    if (themeElement) {
        themeElement.textContent = document.body.classList.contains("dark-mode") ? "Dark" : "Light";
    }
}

function setupTabs() {
    const buttons = document.querySelectorAll(".tab-button");
    const panels = document.querySelectorAll(".tab-content");

    buttons.forEach((button) => {
        button.addEventListener("click", () => {
            const targetId = button.dataset.tab;

            buttons.forEach((item) => item.classList.remove("active"));
            panels.forEach((panel) => panel.classList.remove("active"));

            button.classList.add("active");
            document.getElementById(targetId)?.classList.add("active");
        });
    });
}

function setupCopyButtons() {
    const buttons = document.querySelectorAll(".copy-button");

    buttons.forEach((button) => {
        button.addEventListener("click", async () => {
            const code = button.parentElement?.querySelector("code");
            if (!code) {
                return;
            }

            try {
                await navigator.clipboard.writeText(code.innerText);
                const originalText = button.textContent;
                button.textContent = "Copied";
                button.classList.add("copied");

                window.setTimeout(() => {
                    button.textContent = originalText;
                    button.classList.remove("copied");
                }, 1400);
            } catch (error) {
                button.textContent = "Failed";
                window.setTimeout(() => {
                    button.textContent = "Copy";
                }, 1400);
                console.error("Clipboard write failed", error);
            }
        });
    });
}

function setupRevealAnimation(container = document) {
    const nodes = container.querySelectorAll(".reveal");

    if (!("IntersectionObserver" in window)) {
        nodes.forEach((node) => node.classList.add("is-visible"));
        return;
    }

    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                entry.target.classList.add("is-visible");
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.14 });

    nodes.forEach((node) => observer.observe(node));
}

function setupBlogCards() {
    const cards = document.querySelectorAll("[data-blog-card]");

    cards.forEach((card) => {
        if (card.dataset.initialized) return;
        
        const toggle = card.querySelector(".post-toggle");
        const hint = card.querySelector(".post-hint");

        if (!toggle) {
            return;
        }

        toggle.addEventListener("click", () => {
            const isOpen = card.classList.toggle("is-open");
            toggle.setAttribute("aria-expanded", String(isOpen));

            if (hint) {
                hint.textContent = isOpen ? "Close post" : "Open post";
            }
        });
        
        card.dataset.initialized = "true";
    });
}

function setupBlogSort() {
    const sortControl = document.getElementById("blog-sort");
    const postList = document.querySelector(".post-list");

    if (!sortControl || !postList) {
        return;
    }

    const sortPosts = (direction) => {
        const cards = Array.from(postList.querySelectorAll("[data-blog-card]"));

        cards.sort((left, right) => {
            const leftDate = left.dataset.published || "";
            const rightDate = right.dataset.published || "";

            return direction === "oldest"
                ? leftDate.localeCompare(rightDate)
                : rightDate.localeCompare(leftDate);
        });

        cards.forEach((card) => postList.appendChild(card));
    };

    const applyOrder = (direction) => {
        sortControl.dataset.sortOrder = direction;
        sortControl.textContent = direction === "oldest" ? "Oldest" : "Newest";
        sortPosts(direction);
    };

    sortControl.addEventListener("click", () => {
        const nextOrder = sortControl.dataset.sortOrder === "newest" ? "oldest" : "newest";
        applyOrder(nextOrder);
    });

    applyOrder(sortControl.dataset.sortOrder || "newest");
}

const HN_TOP_STORIES_URL = "https://hacker-news.firebaseio.com/v0/topstories.json";
const HN_ITEM_URL = "https://hacker-news.firebaseio.com/v0/item";
const HN_STORY_SCAN_LIMIT = 60;
const HN_RENDER_LIMIT = 10;

const SOURCE_STYLE_ENTRIES = [
    ["github.com", { emoji: "🐙", tone: "cool", label: "GitHub" }],
    ["news.ycombinator.com", { emoji: "🟧", tone: "warm", label: "Hacker News" }],
    ["arstechnica.com", { emoji: "📰", tone: "warm", label: "Ars Technica" }],
    ["techcrunch.com", { emoji: "🚀", tone: "warm", label: "TechCrunch" }],
    ["theverge.com", { emoji: "🌐", tone: "cool", label: "The Verge" }],
    ["wired.com", { emoji: "🔌", tone: "cool", label: "Wired" }],
    ["bloomberg.com", { emoji: "💹", tone: "warm", label: "Bloomberg" }],
    ["reuters.com", { emoji: "📰", tone: "warm", label: "Reuters" }],
    ["nytimes.com", { emoji: "🗞️", tone: "warm", label: "NYTimes" }],
    ["wsj.com", { emoji: "💼", tone: "warm", label: "WSJ" }],
    ["ft.com", { emoji: "📈", tone: "warm", label: "FT" }],
    ["economist.com", { emoji: "📊", tone: "warm", label: "Economist" }],
    ["bbc.com", { emoji: "📻", tone: "warm", label: "BBC" }],
    ["bbc.co.uk", { emoji: "📻", tone: "warm", label: "BBC" }],
    ["theguardian.com", { emoji: "🗞️", tone: "warm", label: "Guardian" }],
    ["npr.org", { emoji: "🎙️", tone: "warm", label: "NPR" }],
    ["apnews.com", { emoji: "📰", tone: "warm", label: "AP News" }],
    ["axios.com", { emoji: "⚡", tone: "warm", label: "Axios" }],
    ["washingtonpost.com", { emoji: "🏛️", tone: "warm", label: "WaPo" }],
    ["latimes.com", { emoji: "🌴", tone: "warm", label: "LA Times" }],
    ["cnn.com", { emoji: "📺", tone: "warm", label: "CNN" }],
    ["cnbc.com", { emoji: "💰", tone: "warm", label: "CNBC" }],
    ["marketwatch.com", { emoji: "📉", tone: "warm", label: "MarketWatch" }],
    ["forbes.com", { emoji: "🏢", tone: "warm", label: "Forbes" }],
    ["fortune.com", { emoji: "🏙️", tone: "warm", label: "Fortune" }],
    ["semafor.com", { emoji: "🌍", tone: "warm", label: "Semafor" }],
    ["404media.co", { emoji: "🧪", tone: "cool", label: "404 Media" }],
    ["informationisbeautiful.net", { emoji: "🎨", tone: "cool", label: "Info Beautiful" }],
    ["theinformation.com", { emoji: "🧾", tone: "warm", label: "The Information" }],
    ["information.com", { emoji: "🧾", tone: "warm", label: "The Information" }],
    ["venturebeat.com", { emoji: "📣", tone: "warm", label: "VentureBeat" }],
    ["engadget.com", { emoji: "📱", tone: "cool", label: "Engadget" }],
    ["9to5mac.com", { emoji: "🍎", tone: "cool", label: "9to5Mac" }],
    ["macrumors.com", { emoji: "🍏", tone: "cool", label: "MacRumors" }],
    ["androidauthority.com", { emoji: "🤖", tone: "cool", label: "Android Authority" }],
    ["tomshardware.com", { emoji: "🛠️", tone: "cool", label: "Tom's Hardware" }],
    ["anandtech.com", { emoji: "🧠", tone: "cool", label: "AnandTech" }],
    ["phoronix.com", { emoji: "🐧", tone: "cool", label: "Phoronix" }],
    ["zdnet.com", { emoji: "💻", tone: "cool", label: "ZDNET" }],
    ["theregister.com", { emoji: "🖥️", tone: "cool", label: "The Register" }],
    ["slashdot.org", { emoji: "💬", tone: "cool", label: "Slashdot" }],
    ["ieee.org", { emoji: "🔬", tone: "cool", label: "IEEE" }],
    ["spectrum.ieee.org", { emoji: "📡", tone: "cool", label: "IEEE Spectrum" }],
    ["acm.org", { emoji: "🧮", tone: "cool", label: "ACM" }],
    ["nature.com", { emoji: "🧬", tone: "cool", label: "Nature" }],
    ["science.org", { emoji: "🔭", tone: "cool", label: "Science" }],
    ["sciencedirect.com", { emoji: "🧫", tone: "cool", label: "ScienceDirect" }],
    ["mit.edu", { emoji: "🏫", tone: "cool", label: "MIT" }],
    ["stanford.edu", { emoji: "🎓", tone: "cool", label: "Stanford" }],
    ["berkeley.edu", { emoji: "🐻", tone: "cool", label: "Berkeley" }],
    ["cmu.edu", { emoji: "🤝", tone: "cool", label: "CMU" }],
    ["harvard.edu", { emoji: "📚", tone: "cool", label: "Harvard" }],
    ["openai.com", { emoji: "🌀", tone: "cool", label: "OpenAI" }],
    ["anthropic.com", { emoji: "🧠", tone: "cool", label: "Anthropic" }],
    ["googleblog.com", { emoji: "🔎", tone: "cool", label: "Google Blog" }],
    ["blog.google", { emoji: "🔎", tone: "cool", label: "Google Blog" }],
    ["deepmind.google", { emoji: "🧠", tone: "cool", label: "DeepMind" }],
    ["ai.googleblog.com", { emoji: "🤖", tone: "cool", label: "Google AI" }],
    ["microsoft.com", { emoji: "🪟", tone: "cool", label: "Microsoft" }],
    ["blogs.microsoft.com", { emoji: "🪟", tone: "cool", label: "MS Blog" }],
    ["aws.amazon.com", { emoji: "☁️", tone: "cool", label: "AWS" }],
    ["amazon.science", { emoji: "📦", tone: "cool", label: "Amazon Science" }],
    ["cloudflare.com", { emoji: "☁️", tone: "cool", label: "Cloudflare" }],
    ["netflixtechblog.com", { emoji: "🎬", tone: "cool", label: "Netflix Tech" }],
    ["stripe.com", { emoji: "💳", tone: "cool", label: "Stripe" }],
    ["engineering.fb.com", { emoji: "🛠️", tone: "cool", label: "Meta Eng" }],
    ["meta.com", { emoji: "🧿", tone: "cool", label: "Meta" }],
    ["uber.com", { emoji: "🚕", tone: "cool", label: "Uber" }],
    ["engineering.atspotify.com", { emoji: "🎧", tone: "cool", label: "Spotify Eng" }],
    ["spotify.com", { emoji: "🎵", tone: "cool", label: "Spotify" }],
    ["vercel.com", { emoji: "▲", tone: "cool", label: "Vercel" }],
    ["netlify.com", { emoji: "🕸️", tone: "cool", label: "Netlify" }],
    ["render.com", { emoji: "🖼️", tone: "cool", label: "Render" }],
    ["fly.io", { emoji: "🛫", tone: "cool", label: "Fly.io" }],
    ["railway.app", { emoji: "🚉", tone: "cool", label: "Railway" }],
    ["supabase.com", { emoji: "🟩", tone: "cool", label: "Supabase" }],
    ["postgresql.org", { emoji: "🐘", tone: "cool", label: "PostgreSQL" }],
    ["mysql.com", { emoji: "🗄️", tone: "cool", label: "MySQL" }],
    ["sqlite.org", { emoji: "💾", tone: "cool", label: "SQLite" }],
    ["mongodb.com", { emoji: "🍃", tone: "cool", label: "MongoDB" }],
    ["redis.io", { emoji: "🟥", tone: "cool", label: "Redis" }],
    ["docker.com", { emoji: "🐳", tone: "cool", label: "Docker" }],
    ["kubernetes.io", { emoji: "⎈", tone: "cool", label: "Kubernetes" }],
    ["linuxfoundation.org", { emoji: "🐧", tone: "cool", label: "Linux Foundation" }],
    ["kernel.org", { emoji: "🧵", tone: "cool", label: "Kernel.org" }],
    ["gnu.org", { emoji: "🐃", tone: "cool", label: "GNU" }],
    ["mozilla.org", { emoji: "🦊", tone: "cool", label: "Mozilla" }],
    ["developer.mozilla.org", { emoji: "🦊", tone: "cool", label: "MDN" }],
    ["w3.org", { emoji: "🌍", tone: "cool", label: "W3C" }],
    ["webkit.org", { emoji: "🧭", tone: "cool", label: "WebKit" }],
    ["nodejs.org", { emoji: "🟢", tone: "cool", label: "Node.js" }],
    ["deno.com", { emoji: "🦕", tone: "cool", label: "Deno" }],
    ["bun.sh", { emoji: "🥟", tone: "cool", label: "Bun" }],
    ["python.org", { emoji: "🐍", tone: "cool", label: "Python" }],
    ["pytorch.org", { emoji: "🔥", tone: "cool", label: "PyTorch" }],
    ["tensorflow.org", { emoji: "🧡", tone: "cool", label: "TensorFlow" }],
    ["rust-lang.org", { emoji: "🦀", tone: "cool", label: "Rust" }],
    ["go.dev", { emoji: "🐹", tone: "cool", label: "Go" }],
    ["golang.org", { emoji: "🐹", tone: "cool", label: "Go" }],
    ["swift.org", { emoji: "🕊️", tone: "cool", label: "Swift" }],
    ["kotlinlang.org", { emoji: "🟠", tone: "cool", label: "Kotlin" }],
    ["oracle.com", { emoji: "☕", tone: "cool", label: "Oracle" }],
    ["java.com", { emoji: "☕", tone: "cool", label: "Java" }],
    ["llvm.org", { emoji: "⚙️", tone: "cool", label: "LLVM" }],
    ["ziglang.org", { emoji: "⚡", tone: "cool", label: "Zig" }],
    ["haskell.org", { emoji: "λ", tone: "cool", label: "Haskell" }],
    ["elixir-lang.org", { emoji: "💧", tone: "cool", label: "Elixir" }],
    ["r-project.org", { emoji: "📊", tone: "cool", label: "R Project" }],
    ["obsidian.md", { emoji: "🪨", tone: "cool", label: "Obsidian" }],
    ["notion.so", { emoji: "📝", tone: "cool", label: "Notion" }],
    ["substack.com", { emoji: "✉️", tone: "warm", label: "Substack" }],
    ["medium.com", { emoji: "✍️", tone: "warm", label: "Medium" }],
    ["dev.to", { emoji: "👩‍💻", tone: "cool", label: "DEV" }],
    ["hashnode.com", { emoji: "🧱", tone: "cool", label: "Hashnode" }],
    ["daringfireball.net", { emoji: "🔥", tone: "warm", label: "Daring Fireball" }],
    ["paulgraham.com", { emoji: "📝", tone: "warm", label: "Paul Graham" }],
    ["a16z.com", { emoji: "💼", tone: "warm", label: "a16z" }],
    ["ycombinator.com", { emoji: "🟧", tone: "warm", label: "YC" }],
    ["semianalysis.com", { emoji: "🔍", tone: "warm", label: "SemiAnalysis" }],
    ["coindesk.com", { emoji: "🪙", tone: "warm", label: "CoinDesk" }],
    ["cointelegraph.com", { emoji: "₿", tone: "warm", label: "Cointelegraph" }],
    ["protocol.com", { emoji: "📡", tone: "warm", label: "Protocol" }],
    ["propublica.org", { emoji: "🔎", tone: "warm", label: "ProPublica" }],
    ["restofworld.org", { emoji: "🌏", tone: "warm", label: "Rest of World" }],
    ["eff.org", { emoji: "🛡️", tone: "cool", label: "EFF" }],
    ["archive.org", { emoji: "🏛️", tone: "cool", label: "Internet Archive" }],
    ["wikimedia.org", { emoji: "📖", tone: "cool", label: "Wikimedia" }],
    ["wikipedia.org", { emoji: "📚", tone: "cool", label: "Wikipedia" }],
    ["youtube.com", { emoji: "▶️", tone: "warm", label: "YouTube" }],
    ["youtu.be", { emoji: "▶️", tone: "warm", label: "YouTube" }],
    ["vimeo.com", { emoji: "🎥", tone: "warm", label: "Vimeo" }],
    ["loom.com", { emoji: "📹", tone: "cool", label: "Loom" }],
    ["podcasts.apple.com", { emoji: "🎧", tone: "warm", label: "Apple Podcasts" }],
    ["reddit.com", { emoji: "👽", tone: "warm", label: "Reddit" }],
    ["lobste.rs", { emoji: "🦞", tone: "cool", label: "Lobsters" }],
    ["producthunt.com", { emoji: "😺", tone: "warm", label: "Product Hunt" }],
    ["huggingface.co", { emoji: "🤗", tone: "cool", label: "Hugging Face" }],
    ["replicate.com", { emoji: "🧬", tone: "cool", label: "Replicate" }],
    ["perplexity.ai", { emoji: "🔍", tone: "cool", label: "Perplexity" }],
    ["semver.org", { emoji: "🔢", tone: "cool", label: "SemVer" }],
    ["ietf.org", { emoji: "📜", tone: "cool", label: "IETF" }],
    ["rfc-editor.org", { emoji: "📘", tone: "cool", label: "RFC Editor" }],
    ["npmjs.com", { emoji: "📦", tone: "cool", label: "npm" }],
    ["pypi.org", { emoji: "📦", tone: "cool", label: "PyPI" }],
    ["crates.io", { emoji: "📦", tone: "cool", label: "crates.io" }],
    ["brew.sh", { emoji: "🍺", tone: "cool", label: "Homebrew" }]
];

const SOURCE_STYLES = new Map(SOURCE_STYLE_ENTRIES);

function getHostname(value) {
    if (!value) {
        return "";
    }

    try {
        return new URL(value).hostname.replace(/^www\./, "").toLowerCase();
    } catch (error) {
        return "";
    }
}

function deriveSourceStyle(hostname) {
    const segments = hostname.split(".").filter(Boolean);

    for (let index = 0; index < segments.length; index += 1) {
        const candidate = segments.slice(index).join(".");
        if (SOURCE_STYLES.has(candidate)) {
            return SOURCE_STYLES.get(candidate);
        }
    }

    if (hostname.includes("github")) {
        return { emoji: "🐙", tone: "cool", label: "GitHub" };
    }
    if (hostname.includes("news") || hostname.includes("times") || hostname.includes("journal")) {
        return { emoji: "📰", tone: "warm", label: "News" };
    }
    if (hostname.includes("blog")) {
        return { emoji: "✍️", tone: "warm", label: "Blog" };
    }
    if (hostname.includes("video") || hostname.includes("youtube")) {
        return { emoji: "▶️", tone: "warm", label: "Video" };
    }
    if (hostname.includes("ai") || hostname.includes("research") || hostname.includes("dev")) {
        return { emoji: "🧠", tone: "cool", label: "Research" };
    }
    if (hostname.includes("cloud") || hostname.includes("infra") || hostname.includes("engineer")) {
        return { emoji: "☁️", tone: "cool", label: "Infra" };
    }

    return { emoji: "🔗", tone: "cool", label: formatHostname(hostname) };
}

function formatHostname(hostname) {
    if (!hostname) {
        return "Source";
    }

    return hostname
        .replace(/^www\./, "")
        .split(".")
        .slice(0, 2)
        .join(".")
        .replace(/[-_]/g, " ");
}

function formatSourceLabel(hostname, sourceStyle) {
    if (sourceStyle?.label && sourceStyle.label !== "Source") {
        return sourceStyle.label;
    }

    return formatHostname(hostname)
        .replace(/\b\w/g, (character) => character.toUpperCase());
}

function formatRelativeTime(unixSeconds) {
    if (!unixSeconds) {
        return "just now";
    }

    const elapsedSeconds = Math.max(0, Math.floor(Date.now() / 1000) - unixSeconds);

    if (elapsedSeconds < 3600) {
        const minutes = Math.max(1, Math.floor(elapsedSeconds / 60));
        return `${minutes}m ago`;
    }
    if (elapsedSeconds < 86400) {
        const hours = Math.floor(elapsedSeconds / 3600);
        return `${hours}h ago`;
    }

    const days = Math.floor(elapsedSeconds / 86400);
    return `${days}d ago`;
}

function formatShortClock(date = new Date()) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
}

function getWeatherIcon(code) {
    // WMO Weather interpretation codes (WW)
    if (code === 0) return "☀️";
    if (code <= 3) return "🌤️";
    if (code <= 48) return "☁️";
    if (code <= 57) return "🌦️";
    if (code <= 67) return "🌧️";
    if (code <= 77) return "❄️";
    if (code <= 82) return "🌧️";
    if (code <= 86) return "❄️";
    if (code <= 99) return "⛈️";
    return "🌡️";
}

function createHnStoryMarkup(story) {
    const hostname = getHostname(story.url);
    const sourceStyle = deriveSourceStyle(hostname);
    const sourceName = formatSourceLabel(hostname, sourceStyle);
    const safeTitle = story.title || "Untitled story";
    const safeUrl = story.url || `https://news.ycombinator.com/item?id=${story.id}`;
    const comments = typeof story.descendants === "number" ? `${story.descendants} comments` : "discussion";
    const author = story.by ? `by ${story.by}` : "HN";

    return `
        <li class="hn-story-item">
            <a class="hn-story-link" href="${safeUrl}" target="_blank" rel="noreferrer">
                <div class="hn-story-title">${safeTitle}</div>
                <div class="hn-story-bottomline">
                    <span class="hn-source-pill" data-tone="${sourceStyle.tone}">
                        <span aria-hidden="true">${sourceStyle.emoji}</span>
                        <span class="hn-source-name">${sourceName}</span>
                    </span>
                    <span class="hn-story-score">${story.score || 0} pts</span>
                </div>
                <div class="hn-story-meta">${author} · ${comments} · ${formatRelativeTime(story.time)}</div>
            </a>
        </li>
    `;
}

async function fetchJson(url) {
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(`Request failed with ${response.status}`);
    }

    return response.json();
}

let cachedHnStories = null;

async function loadHackerNewsPanel() {
    const list = document.getElementById("hn-story-list");
    const status = document.getElementById("hn-status");
    const sortBtn = document.getElementById("hn-sort-btn");

    if (!list || !status) {
        return;
    }

    const sortMode = sortBtn ? sortBtn.dataset.sort : "points";
    
    // Helper to render the stories
    const renderStories = (stories) => {
        let rankedStories = [...stories];
        if (sortMode === "points") {
            rankedStories.sort((left, right) => (right.score || 0) - (left.score || 0));
        } else {
            rankedStories.sort((left, right) => left.originalIndex - right.originalIndex);
        }
        
        rankedStories = rankedStories.slice(0, HN_RENDER_LIMIT);
        list.innerHTML = rankedStories.map((story) => createHnStoryMarkup(story)).join("");
        status.textContent = `Live HN ${formatShortClock()}`;
    };

    // If we have cached stories, render them immediately (instant sort)
    if (cachedHnStories) {
        renderStories(cachedHnStories);
        return;
    }

    // Otherwise, fetch them
    if (sortBtn) sortBtn.style.opacity = "0.5";
    status.textContent = "Loading...";

    try {
        const ids = await fetchJson(HN_TOP_STORIES_URL);
        const storyIds = ids.slice(0, HN_STORY_SCAN_LIMIT);
        const storiesResults = await Promise.allSettled(
            storyIds.map((id) => fetchJson(`${HN_ITEM_URL}/${id}.json`))
        );

        cachedHnStories = storiesResults
            .filter((result) => result.status === "fulfilled")
            .map((result, index) => {
                const story = result.value;
                if (story) story.originalIndex = index;
                return story;
            })
            .filter((story) => story && story.type === "story" && story.title);

        if (!cachedHnStories.length) {
            throw new Error("No stories available");
        }

        renderStories(cachedHnStories);
    } catch (error) {
        status.textContent = "Live HN";
        list.innerHTML = "";
        console.error("Failed to load Hacker News panel", error);
    } finally {
        if (sortBtn) sortBtn.style.opacity = "1";
    }
}

function setupHnSort() {
    const sortBtn = document.getElementById("hn-sort-btn");
    if (!sortBtn) return;

    sortBtn.addEventListener("click", () => {
        if (sortBtn.dataset.sort === "top") {
            sortBtn.dataset.sort = "points";
            sortBtn.textContent = "Points";
        } else {
            sortBtn.dataset.sort = "top";
            sortBtn.textContent = "Top";
        }
        loadHackerNewsPanel();
    });
}

async function loadBlogPosts() {
    const container = document.getElementById("dynamic-blog-list");
    if (!container) return;

    try {
        const response = await fetch("./blogs/list.json");
        if (!response.ok) throw new Error("Blog list not available");
        const blogList = await response.json();

        const postsHtml = await Promise.all(blogList.map(async (meta) => {
            const res = await fetch(meta.file);
            const md = await res.text();
            
            // Basic parser for sections and frontmatter
            const sections = md.split(/\n# /).filter(Boolean);
            const contentSections = sections.slice(1).map(section => {
                const lines = section.split("\n");
                const headerLine = lines[0];
                const isWide = headerLine.includes("(wide)");
                const isHope = headerLine.includes("hope");
                const tagAndTitle = headerLine.replace(/\(.*\)/, "").trim();
                const [tag, ...titleParts] = tagAndTitle.split(" ");
                const title = titleParts.join(" ");
                
                const rest = lines.slice(1).join("\n");
                const bodyHtml = marked.parse(rest);
                const h2Match = bodyHtml.match(/<h2>(.*?)<\/h2>/);
                const actualTitle = h2Match ? h2Match[1] : title;
                const cleanBody = bodyHtml.replace(/<h2>.*?<\/h2>/, "");

                return `
                    <section class="blog-card ${isWide ? 'blog-card-wide' : ''} ${isHope ? 'blog-card-hope' : ''}">
                        <span class="section-tag">${tag}</span>
                        <h2>${actualTitle}</h2>
                        ${cleanBody}
                    </section>
                `;
            }).join("");

            return `
                <article class="post-preview" data-blog-card data-published="${meta.date}">
                    <button class="post-toggle" type="button" aria-expanded="false">
                        <span class="post-meta">${meta.date} · Personal blog</span>
                        <span class="post-title">${meta.title}</span>
                        <span class="post-summary">${meta.summary}</span>
                        <span class="post-hint">Open post</span>
                    </button>

                    <div class="post-body">
                        <div class="blog-grid post-body-grid">
                            ${contentSections}
                        </div>
                    </div>
                </article>
            `;
        }));

        container.innerHTML = postsHtml.join("");
        
        // Re-initialize blog cards and sort
        setupBlogCards();
        setupBlogSort();
        setupRevealAnimation(container);
        
    } catch (error) {
        console.error("Failed to load blogs:", error);
        container.innerHTML = `<p style="padding: 20px; color: var(--muted);">Failed to load blog posts. Please try again later.</p>`;
    }
}

let _quotesCache = null;

async function loadRandomQuote() {
    const container = document.getElementById("quote-container");
    const textEl = document.getElementById("quote-text");
    const authorEl = document.getElementById("quote-author");
    if (!container || !textEl || !authorEl) return;

    try {
        if (!_quotesCache) {
            const response = await fetch("./holy_quotes.json");
            if (!response.ok) throw new Error("Quotes not available");
            _quotesCache = await response.json();
        }

        const randomQuote = _quotesCache[Math.floor(Math.random() * _quotesCache.length)];
        textEl.textContent = `“${randomQuote.quote}”`;
        authorEl.textContent = randomQuote.author;
        
        setupRevealAnimation(container);
    } catch (error) {
        console.error("Failed to load quotes:", error);
        container.style.display = "none";
    }
}

document.addEventListener("DOMContentLoaded", () => {
    const theme = getPreferredTheme();
    setTheme(theme);
    updateSessionInsights();
    setupTabs();
    setupCopyButtons();
    loadRandomQuote();
    setupRevealAnimation();
    setupHnSort();
    loadHackerNewsPanel();
    loadElectricityPrices();
    loadPowerMix();

    document.getElementById("quote-refresh-btn")?.addEventListener("click", async (e) => {
        const btn = e.currentTarget;
        btn.classList.add("spinning");
        await loadRandomQuote();
        btn.classList.remove("spinning");
    });
    
    // Refresh electricity prices and grid mix every minute to catch interval changes
    setInterval(() => {
        loadElectricityPrices();
        loadPowerMix();
    }, 60000);


    document.getElementById("darkModeToggle")?.addEventListener("click", () => {
        const nextTheme = document.body.classList.contains("dark-mode") ? "light" : "dark";
        localStorage.setItem("theme", nextTheme);
        setTheme(nextTheme);
        updateSessionInsights();
    });

    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (event) => {
        if (!localStorage.getItem("theme")) {
            setTheme(event.matches ? "dark" : "light");
            updateSessionInsights();
        }
    });

    window.addEventListener("resize", updateSessionInsights);
});

// Last successfully fetched hourly weather. Kept so the weather row can be
// rebuilt on every refresh even when a fetch fails — the row must always be
// rendered from the same slot list as the chart, or its items drift off the
// bar centres.
let lastGoodWeather = null;

async function loadElectricityPrices() {
    const chart = document.getElementById("price-chart");
    const weatherRow = document.getElementById("weather-row");
    const display = document.getElementById("current-price-display");
    const updatedAt = document.getElementById("price-updated-at");
    const priceTimeZone = "Europe/Helsinki";
    const timeFormatter = new Intl.DateTimeFormat("en-GB", {
        timeZone: priceTimeZone,
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
    });
    const hourFormatter = new Intl.DateTimeFormat("en-GB", {
        timeZone: priceTimeZone,
        hour: "numeric",
        hour12: false
    });
    const weatherKeyFormatter = new Intl.DateTimeFormat("sv-SE", {
        timeZone: priceTimeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
    });
    const weatherKey = date => weatherKeyFormatter.format(date).replace(" ", "T");

    if (!chart || !display) return;

    try {
        console.log("Fetching electricity prices...");
        // Fetch with cache buster to avoid GitHub Pages/browser stale JSON.
        const response = await fetch(`./prices.json?t=${Date.now()}`);
        if (!response.ok) throw new Error("Price data not available yet");
        
        const data = await response.json();
        if (!data || !data.prices || !data.prices.length) throw new Error("Empty price data");

        const now = new Date();
        const prices = [...data.prices].sort((a, b) => new Date(b.startDate) - new Date(a.startDate));

        let currentIndex = prices.findIndex(p => {
            const start = new Date(p.startDate);
            const end = new Date(p.endDate);
            return now >= start && now <= end;
        });

        if (currentIndex === -1) {
            currentIndex = prices.findIndex(p => new Date(p.startDate) <= now);
        }
        if (currentIndex === -1) currentIndex = 0;

        const currentP = prices[currentIndex];
        const startT = new Date(currentP.startDate);
        const endT = new Date(currentP.endDate);
        const timeStr = `${timeFormatter.format(startT)}–${timeFormatter.format(endT)}`;
        display.textContent = `${currentP.price.toFixed(2)} snt · ${timeStr}`;

        // Fetch weather for Oitti, Hausjärvi (60.785, 24.832)
        let weatherData = null;
        try {
            const weatherRes = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=60.785&longitude=24.832&hourly=temperature_2m,weathercode,wind_speed_10m&timezone=${encodeURIComponent(priceTimeZone)}&forecast_days=2`);
            if (weatherRes.ok) {
                weatherData = await weatherRes.json();
            }
        } catch (we) {
            console.error("Weather fetch failed:", we);
        }
        if (weatherData && weatherData.hourly) lastGoodWeather = weatherData;
        // Prefer the fresh payload, fall back to the last good one so a failed
        // fetch never leaves the weather row stale (and misaligned) while the
        // chart re-renders with a new slot count.
        const hourlyWeather = weatherData && weatherData.hourly ? weatherData : lastGoodWeather;

        // The price API publishes up to 48 h ahead (192 quarter-hour slots):
        // from 14:00 that is today + tomorrow, before it the rest of today.
        const upcomingPrices = prices.slice(0, currentIndex + 1).reverse().slice(0, 192);

        // On-screen slot width decides how densely the hourly markers and
        // weather icons are drawn: on long horizons both thin out to every
        // Nth hour so labels and icons never collide. One shared step keeps
        // every weather icon directly under its hour label.
        const chartWidth = chart.getBoundingClientRect().width;
        const slotPx = chartWidth > 0 ? chartWidth / upcomingPrices.length : 0;
        const hourStep = slotPx > 0 ? Math.max(1, Math.ceil(26 / (slotPx * 4))) : 1;

        // Rebuild the weather row on every refresh from the SAME slot list as
        // the chart, so its item count can never diverge from the bar count.
        if (weatherRow) {
            let hourTick = 0;
            weatherRow.innerHTML = upcomingPrices.map(p => {
                const start = new Date(p.startDate);
                // Only show weather every hour (at :00) — and only every
                // hourStep-th of those when the chart is dense.
                if (start.getMinutes() === 0) {
                    const isShown = hourTick++ % hourStep === 0;
                    if (isShown && hourlyWeather) {
                        const wIndex = hourlyWeather.hourly.time.indexOf(weatherKey(start));
                        
                        if (wIndex !== -1) {
                            const temp = hourlyWeather.hourly.temperature_2m[wIndex];
                            const code = hourlyWeather.hourly.weathercode[wIndex];
                            const wind = hourlyWeather.hourly.wind_speed_10m[wIndex];
                            return `
                                <div class="weather-item">
                                    <span class="weather-icon" title="Weather code: ${code}">${getWeatherIcon(code)}</span>
                                    <span class="weather-temp">${Math.round(temp)}°</span>
                                    <span class="weather-wind">${Math.round(wind)}</span>
                                </div>
                            `;
                        }
                    }
                }
                return `<div class="weather-item" style="visibility: hidden;"></div>`;
            }).join("");
        }

        // Smooth area/line chart (renderer lives in price-chart.js and is shared
        // with the _charttest.html scratch page).
        chart.innerHTML = buildPriceChartHtml(upcomingPrices, now, {
            timeFormatter,
            hourFormatter,
            width: chartWidth,
            hourStep
        });

        if (updatedAt) {
            const futureSlots = upcomingPrices.filter(p => new Date(p.endDate) >= now);
            if (futureSlots.length > 0) {
                const cheapest = futureSlots.reduce((best, slot) => (slot.price < best.price ? slot : best), futureSlots[0]);
                const cheapTime = timeFormatter.format(new Date(cheapest.startDate));
                updatedAt.textContent = `Cheapest ahead: ${cheapTime} (${cheapest.price.toFixed(2)} snt)`;
            } else {
                updatedAt.textContent = "";
            }
        }
        
    } catch (error) {
        display.textContent = "Data Updating";
        console.error("Electricity Price Error:", error.message);
        chart.innerHTML = `<div style="color: var(--muted); font-size: 0.65rem; padding: 10px;">${error.message}</div>`;
    }
}

const POWER_MIX_SOURCES = [
    { key: "nuclearMW", label: "Nuclear", color: "#c89d54" },
    { key: "windMW", label: "Wind", color: "#0f766e" },
    { key: "hydroMW", label: "Hydro", color: "#0284c7" },
    { key: "chpMW", label: "CHP", desc: "combined heat & power", color: "#64748b" },
    { key: "solarMW", label: "Solar", color: "#eab308" },
    { key: "otherMW", label: "Other", color: "#9ca3af" }
];

function formatPowerMW(mw) {
    if (Math.abs(mw) >= 1000) {
        return `${(mw / 1000).toFixed(2)} GW`;
    }
    return `${Math.round(mw)} MW`;
}

function makePowerStat(valueText, labelText, titleText) {
    const stat = document.createElement("span");
    if (titleText) stat.title = titleText;
    const value = document.createElement("strong");
    value.textContent = valueText;
    stat.appendChild(value);
    if (labelText) stat.appendChild(document.createTextNode(` ${labelText}`));
    return stat;
}

function describePowerSource(src, mw, pct) {
    const exactMW = `${mw.toLocaleString("en-GB", { maximumFractionDigits: 0 })} MW`;
    const desc = src.desc ? ` (${src.desc})` : "";
    return `${src.label}${desc}: ${exactMW} — ${pct.toFixed(1)}% of production`;
}

async function loadPowerMix() {
    const section = document.getElementById("power-mix-section");
    const summaryEl = document.getElementById("power-mix-summary");
    const barEl = document.getElementById("power-mix-bar");
    const legendEl = document.getElementById("power-mix-legend");
    const updatedEl = document.getElementById("power-mix-updated-at");

    if (!section || !summaryEl || !barEl || !legendEl) return;

    try {
        const response = await fetch(`./power_mix.json?t=${Date.now()}`);
        if (!response.ok) throw new Error("Grid mix unavailable");
        const data = await response.json();
        if (!data || !data.mix || !data.productionMW) throw new Error("Empty grid mix");

        const totalProd = Number(data.productionMW);
        const totalCons = Number(data.consumptionMW || 0);
        const netIE = Number(data.netImportExportMW || 0);

        summaryEl.replaceChildren();
        const statsSpan = document.createElement("span");
        statsSpan.className = "power-mix-stat";
        statsSpan.appendChild(makePowerStat(formatPowerMW(totalProd), "produced", "Total electricity generated in Finland (live from Fingrid)"));
        statsSpan.appendChild(document.createTextNode(" · "));
        statsSpan.appendChild(makePowerStat(formatPowerMW(totalCons), "used", "Total electricity consumed in Finland (live from Fingrid)"));
        if (data.frequencyHz) {
            statsSpan.appendChild(document.createTextNode(" · "));
            statsSpan.appendChild(makePowerStat(`${Number(data.frequencyHz).toFixed(2)} Hz`, "", "Grid frequency — nominal is 50.00 Hz"));
        }
        summaryEl.appendChild(statsSpan);

        const flowPill = document.createElement("span");
        const isImporting = netIE < 0;
        const isBalanced = Math.abs(netIE) < 0.5;
        flowPill.className = `power-mix-pill${isImporting ? " is-import" : ""}`;
        flowPill.title = isBalanced
            ? "Imports and exports are currently in balance"
            : isImporting
                ? "Finland is importing more electricity than it is exporting"
                : "Finland is exporting more electricity than it is importing";
        flowPill.textContent = isBalanced
            ? "Net balanced"
            : `Net ${isImporting ? "import" : "export"} ${formatPowerMW(Math.abs(netIE))}`;
        summaryEl.appendChild(flowPill);

        barEl.replaceChildren();
        legendEl.replaceChildren();

        const mixEntries = [];
        for (const src of POWER_MIX_SOURCES) {
            const val = Number(data.mix[src.key] || 0);
            if (val <= 0) continue;

            const pct = (val / totalProd) * 100;
            mixEntries.push({ src, val, pct, details: describePowerSource(src, val, pct) });
        }

        // The stacked bar keeps the canonical source/color order.
        const mixParts = [];
        for (const entry of mixEntries) {
            const seg = document.createElement("div");
            seg.className = "power-mix-segment";
            seg.style.width = `${entry.pct.toFixed(2)}%`;
            seg.style.background = entry.src.color;
            seg.title = entry.details;
            barEl.appendChild(seg);

            mixParts.push(`${entry.src.label} ${Math.round(entry.pct)}%`);
        }
        if (mixParts.length) {
            barEl.setAttribute("aria-label", `Finland electricity generation mix: ${mixParts.join(", ")}`);
        }

        // Legend stats render as a vertical list, highest share first.
        const legendEntries = [...mixEntries].sort((a, b) => b.pct - a.pct);
        for (const entry of legendEntries) {
            const chip = document.createElement("li");
            chip.className = "power-mix-chip";
            chip.title = entry.details;
            const dot = document.createElement("span");
            dot.className = "power-mix-dot";
            dot.style.background = entry.src.color;
            chip.appendChild(dot);
            chip.appendChild(document.createTextNode(`${entry.src.label} ${Math.round(entry.pct)}% (${formatPowerMW(entry.val)})`));
            legendEl.appendChild(chip);
        }

        if (updatedEl) {
            updatedEl.replaceChildren();
            if (data.cleanSharePct != null) {
                const cleanSpan = document.createElement("span");
                cleanSpan.title = "Share of production from nuclear, wind, hydro and solar";
                cleanSpan.textContent = `${data.cleanSharePct}% clean power`;
                updatedEl.appendChild(cleanSpan);
            }
            if (data.errors) {
                const warnSpan = document.createElement("span");
                warnSpan.className = "power-mix-warn";
                warnSpan.title = `Some grid data is unavailable: ${Object.keys(data.errors).join(", ")}`;
                warnSpan.textContent = "⚠ partial data";
                updatedEl.appendChild(warnSpan);
            }
            if (data.updatedAt) {
                const timeText = new Intl.DateTimeFormat("en-GB", {
                    timeZone: "Europe/Helsinki",
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false
                }).format(new Date(data.updatedAt));
                const timeSpan = document.createElement("span");
                timeSpan.title = `Grid data updated at ${timeText} (Helsinki time)`;
                timeSpan.textContent = `Updated ${timeText}`;
                updatedEl.appendChild(timeSpan);
            }
        }
    } catch (error) {
        console.error("Fingrid Power Mix Error:", error.message);
        summaryEl.textContent = "Grid mix unavailable";
    }
}

// Plus button navigation and keyboard shortcut
document.addEventListener('DOMContentLoaded', () => {
  const iotUrl = 'https://courses.mooc.fi/org/uh-cs/courses/introduction-to-the-internet-of-things-mooc-2026-2027';
  const plusBtn = document.getElementById('plusBtn');
  if (plusBtn) {
    plusBtn.addEventListener('click', () => {
      window.location.href = iotUrl;
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === '+') {
      window.location.href = iotUrl;
    }
  });
});
