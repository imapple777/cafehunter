(() => {
    "use strict";
    const $ = (selector) => document.querySelector(selector);
    let account;
    try {
        account = sessionStorage.getItem("cafehunter.customerAccount") || sessionStorage.getItem("cafehunter.customerPreview");
    } catch { /* redirect below */ }
    if (!account) {
        const params = new URLSearchParams(window.location.search);
        account = params.get("user");
        if (account) {
            try { sessionStorage.setItem("cafehunter.customerAccount", account); } catch { /* ignore */ }
        }
    }
    if (!account) { window.location.replace("customer-login.html"); return; }

    const cafes = window.CafeHunterCatalog || [];
    const demo = window.CafeHunterDemo;
    const key = demo.key;
    const ART_COLORS = [
        "linear-gradient(135deg, #4b6652, #899473)",
        "linear-gradient(135deg, #684732, #ad855d)",
        "linear-gradient(135deg, #8f7b6b, #b7a68e)",
        "linear-gradient(135deg, #654e49, #a5735e)"
    ];
    const cafeColor = (cafe) => {
        if (cafe.color) return cafe.color;
        const idx = Math.max(0, cafes.findIndex((c) => c.id === cafe.id));
        return ART_COLORS[idx % ART_COLORS.length];
    };
    function formatRegion(address = "") {
        const normalized = String(address).replace(/^\d+\s*/, "").replace(/^臺北/, "台北");
        const match = normalized.match(/^(.+?[市縣])(.+?[區鄉鎮市])/);
        if (match) return `${match[1]} · ${match[2]}`;
        return "台北市 · 精選咖啡廳";
    }

    let state, db;
    let storageReady = true;
    let currentCafe = null, currentTicket = null;
    const selectedTags = new Set();
    const dateFormat = new Intl.DateTimeFormat("zh-TW", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
    const cafeById = (id) => cafes.find((cafe) => cafe.id === id);
    function notify(message, error = false) { $("#feedback").textContent = message; $("#feedback").classList.toggle("error", error); }
    function refresh() {
        db = demo.read();
        state = { profile: db.customers[account], bookings: demo.bookings(account, db) };
    }
    try { demo.profile(account); refresh(); }
    catch {
        storageReady = false;
        db = { stores: Object.fromEntries(cafes.map((c) => [c.id, { ...c, records: [] }])) };
        state = { profile: { name: "林小晴", phone: "0900000010" }, bookings: [] };
        notify("無法讀取資料，請檢查瀏覽器儲存設定後重新整理。", true);
    }
    function commit(action) {
        if (!storageReady) { notify("無法儲存資料，請重新整理後再試。", true); return false; }
        try { action(); refresh(); return true; }
        catch (error) { notify(error.message || "儲存失敗，請重新整理後再試。", true); return false; }
    }
    const seats = (cafe) => db.stores[cafe.id].available;
    const capacity = (cafe) => db.stores[cafe.id].capacity;
    const waitingCount = (cafe) => db.stores[cafe.id].records.filter((r) => r.status === "waiting").length;
    const bookingFor = (cafe) => state.bookings.find((b) => b.cafeId === cafe.id && b.status === "waiting");
    function element(tag, className, text) {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text !== undefined) el.textContent = text;
        return el;
    }
    function link(text, href, className) { const el = element("a", className, text); el.href = href; return el; }
    function renderTags(container, tags) { container.replaceChildren(...tags.map((tag) => element("span", "tag", tag))); }
    function renderDiscover() {
        const query = $("#search").value.trim().toLocaleLowerCase();
        const reqTags = Array.from(selectedTags);
        const matches = cafes.filter((cafe) => {
            const hay = `${cafe.name} ${cafe.word} ${cafe.address} ${cafe.tags.join(" ")}`.toLocaleLowerCase();
            if (query && !hay.includes(query)) return false;
            if (reqTags.length > 0 && !reqTags.every((t) => cafe.tags.includes(t))) return false;
            return true;
        });
        $("#result-count").textContent = `${matches.length} 間店家`;
        $("#cafe-list").replaceChildren();
        $("#search-empty").hidden = matches.length > 0;
        for (const cafe of matches) {
            const card = element("article", "cafe-card");
            const art = element("div", "cafe-art");
            art.style.setProperty("--art-bg", cafeColor(cafe));
            art.setAttribute("aria-hidden", "true");
            art.append(element("span", "art-word", cafe.word));
            const content = element("div", "cafe-card-content");
            const heading = element("div", "card-heading");
            heading.append(element("h3", null, cafe.name), element("span", "distance", formatRegion(cafe.address)));
            const tags = element("div", "tags"); renderTags(tags, cafe.tags);
            const bottom = element("div", "card-bottom");
            const count = seats(cafe);
            bottom.append(element("span", `seat-label${count === 0 ? " full" : ""}`, count === 0 ? `客滿 · ${waitingCount(cafe)} 組候位` : `目前尚有 ${count} 席`), link("查看店家", `#cafe/${cafe.id}`));
            content.append(heading, element("p", "muted", cafe.address), tags, bottom); card.append(art, content); $("#cafe-list").append(card);
        }
        $("#tags").querySelectorAll("button").forEach((button) => button.setAttribute("aria-pressed", selectedTags.has(button.textContent)));
    }
    function renderDetail(cafe) {
        currentCafe = cafe;
        $("#detail-name").textContent = cafe.name;
        $("#detail-art").textContent = cafe.word;
        $("#detail-banner").style.setProperty("--art-bg", cafeColor(cafe));
        $("#detail-location").textContent = cafe.address;
        $("#detail-maps").href = cafe.mapsUrl;
        $("#detail-maps").setAttribute("aria-label", `在 Google Maps 開啟 ${cafe.name}（另開分頁）`);
        renderTags($("#detail-tags"), cafe.tags);
        $("#detail-description").textContent = cafe.description;
        $("#detail-hours").textContent = cafe.hours;
        $("#detail-capacity").textContent = `${capacity(cafe)} 席`;
        const count = seats(cafe), booking = bookingFor(cafe);
        $("#detail-available").textContent = count;
        $("#detail-total").textContent = capacity(cafe);
        $("#detail-ahead").textContent = booking ? booking.ahead : waitingCount(cafe);
        $("#detail-seat-message").textContent = count === 0 ? "目前店內已客滿，可於下方線上登記候位。" : "目前店內尚有空位，歡迎直接前往或點擊下方切換測試狀態。";
        $("#join-form").hidden = count > 0 || !!booking;
        $("#existing-ticket").hidden = !booking;
        if (booking) $("#existing-ticket").href = `#queue/${booking.id}`;
        $("#contact-name").value = state.profile.name;
        $("#contact-phone").value = state.profile.phone;
        $("#party-size").max = capacity(cafe);
        $("#party-hint").textContent = `此店共 ${capacity(cafe)} 席，單組最多可登記 ${capacity(cafe)} 位。`;
        $("#join-button").disabled = !storageReady;
        validateParty();
    }
    function validateParty() {
        if (!currentCafe) return false;
        const input = $("#party-size");
        const size = Number(input.value);
        const message = !Number.isInteger(size) || size < 1 ? "請輸入至少 1 位的整數人數。"
            : size > capacity(currentCafe) ? `登記人數超過店家總座位（${capacity(currentCafe)} 席），請調整人數。` : "";
        $("#party-error").textContent = message;
        input.setCustomValidity(message);
        input.setAttribute("aria-invalid", Boolean(message));
        return !message;
    }
    function renderBookings() {
        $("#booking-list").replaceChildren(); $("#bookings-empty").hidden = state.bookings.length > 0;
        for (const booking of [...state.bookings].sort((a, b) => b.joinedAt - a.joinedAt)) {
            const card = element("article", "booking-card"); const info = element("div");
            info.append(element("h2", null, cafeById(booking.cafeId).name), element("p", "muted", `${booking.partySize} 位 · ${booking.status === "completed" ? "已入座" : `前方 ${booking.ahead} 組`} · 候位編號 ${booking.id}`));
            card.append(info, link("查看候位進度", `#queue/${booking.id}`, "primary-link")); $("#booking-list").append(card);
        }
    }
    function renderTicket(booking) {
        currentTicket = booking;
        const cafe = cafeById(booking.cafeId);
        $("#ticket-cafe").textContent = cafe.name;
        $("#ticket-title").textContent = booking.status === "completed" ? "已入座，候位已完成" : "已加入候位";
        $("#ticket-message").textContent = booking.status === "completed" ? "店家已完成帶位，祝你用餐愉快。" : booking.contacted ? "店家已標記聯絡，請留意電話並準備入座。" : "請保持電話暢通，等候店家聯絡。";
        $("#cancel-booking").hidden = booking.status !== "waiting";
        $("#ticket-ahead").textContent = booking.ahead;
        $("#ticket-info").replaceChildren();
        for (const [label, value] of [["候位編號", booking.id], ["用餐人數", `${booking.partySize} 位`], ["聯絡姓名", booking.name], ["聯絡電話", booking.phone], ["登記時間", dateFormat.format(new Date(booking.joinedAt))]]) {
            $("#ticket-info").append(element("dt", null, label), element("dd", null, value));
        }
        $("#ticket-detail").href = `#cafe/${cafe.id}`;
        $("#cancel-booking").disabled = !storageReady;
    }
    const views = ["discover", "detail", "bookings", "ticket", "profile", "not-found"];
    function route() {
        const [page, id] = window.location.hash.slice(1).split("/");
        let view = "not-found";
        currentCafe = null; currentTicket = null;
        if (!page || page === "discover") { view = "discover"; renderDiscover(); }
        else if (page === "cafe" && cafeById(id)) { view = "detail"; renderDetail(cafeById(id)); }
        else if (page === "bookings") { view = "bookings"; renderBookings(); }
        else if (page === "queue") { const booking = state.bookings.find((b) => b.id === id); if (booking) { view = "ticket"; renderTicket(booking); } }
        else if (page === "profile") {
            view = "profile"; $("#member-name").value = state.profile.name; $("#member-phone").value = state.profile.phone;
            $("#profile-account").textContent = `會員帳號：${account}`;
            $("#profile-form button").disabled = !storageReady;
        }
        views.forEach((name) => $(`#${name}-view`).hidden = name !== view);
        document.querySelectorAll("nav a").forEach((a) => {
            const active = a.getAttribute("href") === `#${["detail", "discover"].includes(view) ? "discover" : view === "ticket" ? "bookings" : view}`;
            if (active) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
        });
        document.title = `${view === "detail" ? currentCafe.name : ({ discover: "探索附近咖啡廳", bookings: "我的候位", ticket: "候位進度", profile: "會員資料" }[view] || "找不到頁面")}｜Café Hunter`;
    }
    for (const tag of [...new Set(cafes.flatMap((cafe) => cafe.tags))]) {
        const button = element("button", "tag", tag); button.type = "button"; button.setAttribute("aria-pressed", "false");
        button.addEventListener("click", () => { if (selectedTags.has(tag)) selectedTags.delete(tag); else selectedTags.add(tag); renderDiscover(); });
        $("#tags").append(button);
    }
    function clearFilters() { $("#search").value = ""; selectedTags.clear(); renderDiscover(); }
    $("#clear-filters").addEventListener("click", clearFilters);
    $("[data-action='clear']").addEventListener("click", clearFilters);
    $("#search").addEventListener("input", renderDiscover);
    $("#search-form").addEventListener("submit", (event) => { event.preventDefault(); renderDiscover(); });
    $("#party-size").addEventListener("input", validateParty);
    $("#join-form").addEventListener("submit", (event) => {
        event.preventDefault();
        if (!currentCafe || !validateParty()) return;
        const cafe = currentCafe, partySize = Number($("#party-size").value);
        let booking;
        if (commit(() => { booking = demo.join(account, cafe.id, partySize); })) {
            notify("候位已送出，可在對應店家的管理頁查看。"); window.location.hash = `#queue/${booking.id}`;
        }
    });
    $("#profile-form").addEventListener("submit", (event) => {
        event.preventDefault();
        const profile = { name: $("#member-name").value.trim(), phone: $("#member-phone").value.trim() };
        if (!profile.name || profile.name.length > 40 || !/^09\d{8}$/.test(profile.phone)) { notify("請輸入姓名（最多 40 字）及 09 開頭的 10 碼手機號碼。", true); return; }
        if (commit(() => demo.setProfile(account, profile))) notify("會員資料已儲存，下次登記候位時將自動帶入。");
    });
    $("#cancel-booking").addEventListener("click", () => {
        if (!currentTicket) return;
        const id = currentTicket.id;
        if (commit(() => demo.cancel(account, id))) { notify("已取消這筆候位。"); window.location.hash = "#bookings"; }
    });
    for (const [selector, full] of [["#simulate-full", true], ["#simulate-open", false]]) {
        $(selector).addEventListener("click", () => {
            if (!currentCafe) return;
            const cafe = currentCafe;
            if (commit(() => demo.setSeats(cafe.id, capacity(cafe), full ? 0 : Math.min(4, capacity(cafe))))) {
                renderDetail(cafe); notify(full ? "已切換為客滿狀態，可登記候位。" : "已切換為有空位狀態。");
            }
        });
    }
    $("#logout").addEventListener("click", () => {
        try {
            sessionStorage.removeItem("cafehunter.customerAccount");
            sessionStorage.removeItem("cafehunter.customerPreview");
            window.location.replace("customer-login.html");
        }
        catch { notify("無法完成登出，請檢查瀏覽器儲存設定。", true); }
    });
    window.addEventListener("hashchange", () => { route(); document.querySelector("section:not([hidden]) h1")?.focus(); window.scrollTo(0, 0); });
    window.addEventListener("storage", (event) => {
        if (event.key !== key && event.key !== null) return;
        try { refresh(); route(); }
        catch { storageReady = false; notify("儲存資料已變動，請重新整理後再操作。", true); }
    });
    window.addEventListener("focus", () => { if (storageReady) { try { refresh(); route(); } catch { notify("無法更新資料，請重新整理。", true); } } });
    route();
})();