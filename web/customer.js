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
    const FAV_KEY = `cafehunter.favorites.${account}`;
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
    let pendingBookingId = null;

    const draftTags = new Set();
    let appliedQuery = "";
    let appliedOnlyAvailable = false;
    let appliedTags = [];

    function readFavorites() {
        try {
            const raw = localStorage.getItem(FAV_KEY);
            return new Set(raw ? JSON.parse(raw) : []);
        } catch { return new Set(); }
    }
    let favorites = readFavorites();
    function saveFavorites() {
        try { localStorage.setItem(FAV_KEY, JSON.stringify([...favorites])); } catch { /* ignore */ }
    }
    function toggleFavorite(cafeId) {
        if (favorites.has(cafeId)) favorites.delete(cafeId);
        else favorites.add(cafeId);
        saveFavorites();
        updateNavBadges();
    }

    const dateFormat = new Intl.DateTimeFormat("zh-TW", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
    const cafeById = (id) => cafes.find((cafe) => cafe.id === id);
    function notify(message, error = false) { $("#feedback").textContent = message; $("#feedback").classList.toggle("error", error); }
    function refresh() {
        db = demo.read();
        state = { profile: db.customers[account], bookings: demo.bookings(account, db) };
        updateNavBadges();
    }
    function updateNavBadges() {
        const favBadge = $("#fav-badge");
        favBadge.textContent = favorites.size;
        favBadge.hidden = favorites.size === 0;

        const activeCount = state ? state.bookings.filter((b) => b.status === "waiting" || b.status === "reserved").length : 0;
        const bookingBadge = $("#booking-badge");
        bookingBadge.textContent = activeCount;
        bookingBadge.hidden = activeCount === 0;

        const memberPill = $("#member-pill");
        if (memberPill && state?.profile?.name) {
            memberPill.textContent = `Hi, ${state.profile.name}`;
            memberPill.hidden = false;
        }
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
    const waitingCount = (cafe) => db.stores[cafe.id]?.records?.filter((r) => r.status === "waiting").length || 0;
    const activeBookingFor = (cafe) => state.bookings.find((b) => b.cafeId === cafe.id && (b.status === "waiting" || b.status === "reserved"));

    function element(tag, className, text) {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text !== undefined) el.textContent = text;
        return el;
    }
    function link(text, href, className) { const el = element("a", className, text); el.href = href; return el; }
    function renderTags(container, tags) { container.replaceChildren(...tags.map((tag) => element("span", "tag", tag))); }

    function createCafeCard(cafe, onFavChange) {
        const card = element("article", "cafe-card");
        const art = element("div", "cafe-art");
        art.style.setProperty("--art-bg", cafeColor(cafe));
        art.append(element("span", "art-word", cafe.word));

        const isFav = favorites.has(cafe.id);
        const favBtn = element("button", "cover-fav-btn", isFav ? "♥" : "♡");
        favBtn.type = "button";
        favBtn.setAttribute("aria-pressed", String(isFav));
        favBtn.setAttribute("aria-label", isFav ? `取消收藏 ${cafe.name}` : `收藏 ${cafe.name}`);
        favBtn.addEventListener("click", (e) => {
            e.preventDefault();
            toggleFavorite(cafe.id);
            const nowFav = favorites.has(cafe.id);
            favBtn.textContent = nowFav ? "♥" : "♡";
            favBtn.setAttribute("aria-pressed", String(nowFav));
            if (onFavChange) onFavChange();
        });
        art.append(favBtn);

        const content = element("div", "cafe-card-content");
        const heading = element("div", "card-heading");
        heading.append(element("h3", null, cafe.name), element("span", "distance", formatRegion(cafe.address)));
        const tags = element("div", "tags"); renderTags(tags, cafe.tags);
        const bottom = element("div", "card-bottom");
        const count = seats(cafe);
        bottom.append(
            element("span", `seat-label${count === 0 ? " full" : ""}`, count === 0 ? `客滿 · ${waitingCount(cafe)} 組候位` : `目前尚有 ${count} 席`),
            link("查看店家", `#cafe/${cafe.id}`)
        );
        content.append(heading, element("p", "muted", cafe.address), tags, bottom);
        card.append(art, content);
        return card;
    }

    function updateFilterSummary() {
        const parts = [];
        const q = $("#search").value.trim();
        if (q) parts.push(`關鍵字「${q}」`);
        if ($("#only-available").checked) parts.push("僅顯示有空位");
        if (draftTags.size > 0) parts.push(`風格：${[...draftTags].map((t) => `#${t}`).join("、")}`);
        $("#active-filter-summary").textContent = parts.length ? `已選條件：${parts.join(" · ")}` : "目前篩選條件：全部店家";
    }

    function applyFiltersAndRender() {
        appliedQuery = $("#search").value.trim().toLocaleLowerCase();
        appliedOnlyAvailable = $("#only-available").checked;
        appliedTags = [...draftTags];
        renderDiscover();
    }

    function renderDiscover() {
        const matches = cafes.filter((cafe) => {
            if (appliedOnlyAvailable && seats(cafe) <= 0) return false;
            const hay = `${cafe.name} ${cafe.word} ${cafe.address} ${cafe.tags.join(" ")}`.toLocaleLowerCase();
            if (appliedQuery && !hay.includes(appliedQuery)) return false;
            if (appliedTags.length > 0 && !appliedTags.every((t) => cafe.tags.includes(t))) return false;
            return true;
        });
        $("#result-count").textContent = `${matches.length} 間店家`;
        $("#cafe-list").replaceChildren();
        $("#search-empty").hidden = matches.length > 0;
        for (const cafe of matches) {
            $("#cafe-list").append(createCafeCard(cafe));
        }
        $("#tags").querySelectorAll("button").forEach((button) => {
            button.setAttribute("aria-pressed", String(draftTags.has(button.textContent)));
        });
        updateFilterSummary();
    }

    function renderFavorites() {
        const favCafes = cafes.filter((cafe) => favorites.has(cafe.id));
        $("#fav-count").textContent = `共 ${favCafes.length} 間愛店`;
        $("#favorite-list").replaceChildren();
        $("#favorites-empty").hidden = favCafes.length > 0;
        for (const cafe of favCafes) {
            $("#favorite-list").append(createCafeCard(cafe, renderFavorites));
        }
    }

    function updateDetailFavButton(cafe) {
        const isFav = favorites.has(cafe.id);
        const btn = $("#detail-fav-btn");
        btn.textContent = isFav ? "♥ 已收藏愛店" : "♡ 收藏愛店";
        btn.setAttribute("aria-pressed", String(isFav));
    }

    function renderDetail(cafe) {
        currentCafe = cafe;
        $("#detail-name").textContent = cafe.name;
        $("#detail-art").textContent = cafe.word;
        $("#detail-banner").style.setProperty("--art-bg", cafeColor(cafe));
        $("#detail-location").textContent = cafe.address;
        $("#detail-maps").href = cafe.mapsUrl;
        $("#detail-maps").setAttribute("aria-label", `在 Google Maps 開啟 ${cafe.name}（另開分頁）`);
        updateDetailFavButton(cafe);
        renderTags($("#detail-tags"), cafe.tags);
        $("#detail-description").textContent = cafe.description;
        $("#detail-hours").textContent = cafe.hours;
        $("#detail-capacity").textContent = `${capacity(cafe)} 席`;

        const count = seats(cafe);
        const booking = activeBookingFor(cafe);
        const isFull = count === 0;

        $("#detail-available").textContent = count;
        $("#detail-total").textContent = capacity(cafe);
        $("#detail-ahead").textContent = booking && booking.status === "waiting" ? booking.ahead : waitingCount(cafe);

        const queueStatEl = $("#detail-ahead").closest(".queue-stat");
        if (queueStatEl) queueStatEl.hidden = !isFull && waitingCount(cafe) === 0;

        const existingLink = $("#existing-ticket");
        const joinForm = $("#join-form");

        if (booking) {
            $("#detail-seat-message").textContent = booking.status === "waiting"
                ? `您目前已加入線上候位，前方還有 ${booking.ahead} 組等候。`
                : "店內已為您保留座位，請於時段內抵達現場。";
            joinForm.hidden = true;
            existingLink.hidden = false;
            existingLink.href = `#queue/${booking.id}`;
            existingLink.removeAttribute("target");
            existingLink.removeAttribute("rel");
            existingLink.textContent = booking.status === "reserved" ? "查看我的預約憑證 →" : "查看我的候位進度 →";
            return;
        }

        if (!isFull) {
            $("#detail-seat-message").textContent = `目前店內尚有 ${count} 席空位，無需預約即可直接前往入座（現場座位依實際到店為準）。`;
            joinForm.hidden = true;
            existingLink.hidden = false;
            existingLink.href = cafe.mapsUrl;
            existingLink.target = "_blank";
            existingLink.rel = "noopener noreferrer";
            existingLink.textContent = "立即前往（開啟 Google Maps 導航）→";
            return;
        }

        $("#detail-seat-message").textContent = "目前店內已客滿，可於下方登記線上候位抽號排隊。";
        existingLink.hidden = true;
        existingLink.removeAttribute("target");
        existingLink.removeAttribute("rel");
        joinForm.hidden = false;

        $("#join-form-title").textContent = "登記線上候位";
        $("#join-button").textContent = "送出線上候位";

        const maxAllowed = capacity(cafe);
        $("#contact-name").value = state.profile.name;
        $("#contact-phone").value = state.profile.phone;
        $("#party-size").max = maxAllowed;
        if (Number($("#party-size").value) > maxAllowed) $("#party-size").value = Math.max(1, maxAllowed);
        $("#party-hint").textContent = `此店共 ${maxAllowed} 席，單組最多可登記 ${maxAllowed} 位。`;
        $("#join-button").disabled = !storageReady;
        validateParty();
    }

    function updateStepperButtons() {
        if (!currentCafe) return;
        const size = Number($("#party-size").value) || 1;
        const maxAllowed = capacity(currentCafe);
        const minusBtn = $("#party-minus");
        const plusBtn = $("#party-plus");
        if (minusBtn) minusBtn.disabled = size <= 1;
        if (plusBtn) plusBtn.disabled = size >= maxAllowed;
    }

    function validateParty() {
        if (!currentCafe) return false;
        const input = $("#party-size");
        const size = Number(input.value);
        const maxAllowed = capacity(currentCafe);
        const message = !Number.isInteger(size) || size < 1 ? "請輸入至少 1 位的整數人數。"
            : size > maxAllowed ? `登記人數超過店家總座位（${maxAllowed} 席），請調整人數。` : "";
        $("#party-error").textContent = message;
        input.setCustomValidity(message);
        input.setAttribute("aria-invalid", Boolean(message));
        updateStepperButtons();
        return !message;
    }

    function createBookingCard(booking, isHistory) {
        const cafe = cafeById(booking.cafeId);
        const card = element("article", `booking-card${isHistory ? " is-history" : ""}`);
        const info = element("div");

        let badgeText = "候位排隊中";
        if (booking.status === "reserved") badgeText = "已成功預約座位";
        else if (booking.status === "completed") badgeText = "已入座完成";
        else if (booking.status === "cancelled") badgeText = "已取消";

        const aheadCount = waitingCount({ id: booking.cafeId });
        const badge = element("span", `ticket-badge${booking.status === "reserved" ? " is-reserved" : ""}`, badgeText);
        const subText = booking.status === "waiting"
            ? `${booking.partySize} 位 · 前方還有 ${booking.ahead} 組 · 單號 ${booking.id}`
            : booking.status === "reserved"
                ? `${booking.partySize} 位 · 已保留座位（前方 ${aheadCount} 組）· 單號 ${booking.id}`
                : `${booking.partySize} 位 · ${dateFormat.format(new Date(booking.joinedAt))} · 單號 ${booking.id}`;

        info.append(badge, element("h3", null, cafe ? cafe.name : "咖啡廳"), element("p", "muted", subText));

        const actions = element("div", "booking-actions");
        if (!isHistory) {
            actions.append(link(booking.status === "reserved" ? "查看預約憑證" : "查看候位進度", `#queue/${booking.id}`, "primary-link"));
        } else if (cafe) {
            actions.append(link("再次查看店家", `#cafe/${cafe.id}`, "quiet"));
        }
        card.append(info, actions);
        return card;
    }

    function renderBookings() {
        const sorted = [...state.bookings].sort((a, b) => b.joinedAt - a.joinedAt);
        const active = sorted.filter((b) => b.status === "waiting" || b.status === "reserved");
        const history = sorted.filter((b) => b.status !== "waiting" && b.status !== "reserved");

        $("#active-booking-list").replaceChildren(...active.map((b) => createBookingCard(b, false)));
        $("#history-booking-list").replaceChildren(...history.map((b) => createBookingCard(b, true)));

        $("#active-bookings-block").hidden = active.length === 0;
        $("#history-bookings-block").hidden = history.length === 0;
        $("#bookings-empty").hidden = sorted.length > 0;
    }

    function renderTicket(booking) {
        currentTicket = booking;
        const cafe = cafeById(booking.cafeId);
        const isReserved = booking.status === "reserved";
        const isWaiting = booking.status === "waiting";

        $("#ticket-cafe").textContent = cafe.name;
        $("#ticket-title").textContent = isReserved
            ? "已完成線上預約"
            : booking.status === "completed"
                ? "已入座，候位已完成"
                : booking.status === "cancelled"
                    ? "此筆登記已取消"
                    : "已加入線上候位";

        $("#ticket-message").textContent = isReserved
            ? "店內已為您保留座位，請於預約時段內抵達現場並出示此畫面。"
            : booking.status === "completed"
                ? "店家已完成帶位，祝你用餐愉快。"
                : booking.status === "cancelled"
                    ? "您已取消此筆候位紀錄。"
                    : booking.contacted
                        ? "店家已標記聯絡，請留意電話並準備入座。"
                        : "請保持電話暢通，等候店家通知入座。";

        const numBox = $("#ticket-number-box");
        if (isWaiting) {
            numBox.hidden = false;
            numBox.innerHTML = `前方還有 <strong id="ticket-ahead">${booking.ahead}</strong> 組等候`;
        } else if (isReserved) {
            const aheadCount = waitingCount(cafe);
            numBox.hidden = false;
            numBox.innerHTML = `已保留 <strong>${booking.partySize}</strong> 席座位 · 前方目前 <strong>${aheadCount}</strong> 組`;
        } else {
            numBox.hidden = true;
        }

        $("#cancel-booking").hidden = !isWaiting && !isReserved;
        $("#cancel-booking").textContent = isReserved ? "取消預約" : "取消候位";
        $("#ticket-info").replaceChildren();
        for (const [label, value] of [
            ["登記單號", booking.id],
            ["用餐人數", `${booking.partySize} 位`],
            ["聯絡姓名", booking.name],
            ["聯絡電話", booking.phone],
            ["登記時間", dateFormat.format(new Date(booking.joinedAt))]
        ]) {
            $("#ticket-info").append(element("dt", null, label), element("dd", null, value));
        }
        $("#ticket-detail").href = `#cafe/${cafe.id}`;
        $("#cancel-booking").disabled = !storageReady;
    }

    const views = ["discover", "favorites", "detail", "bookings", "ticket", "profile", "not-found"];
    function route() {
        const [page, id] = window.location.hash.slice(1).split("/");
        let view = "not-found";
        currentCafe = null; currentTicket = null;
        if (!page || page === "discover") { view = "discover"; renderDiscover(); }
        else if (page === "favorites") { view = "favorites"; renderFavorites(); }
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
            const target = ["detail", "discover"].includes(view) ? "discover" : view === "ticket" ? "bookings" : view;
            const active = a.getAttribute("href") === `#${target}`;
            if (active) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
        });
        const titles = { discover: "探索附近咖啡廳", favorites: "我的最愛", bookings: "我的候位", ticket: "候位憑證", profile: "會員資料" };
        document.title = `${view === "detail" ? currentCafe.name : (titles[view] || "找不到頁面")}｜Café Hunter`;
    }

    for (const tag of [...new Set(cafes.flatMap((cafe) => cafe.tags))]) {
        const button = element("button", "tag", tag); button.type = "button"; button.setAttribute("aria-pressed", "false");
        button.addEventListener("click", () => {
            if (draftTags.has(tag)) draftTags.delete(tag); else draftTags.add(tag);
            button.setAttribute("aria-pressed", String(draftTags.has(tag)));
            updateFilterSummary();
        });
        $("#tags").append(button);
    }

    function clearFilters() {
        $("#search").value = "";
        $("#only-available").checked = false;
        draftTags.clear();
        applyFiltersAndRender();
    }
    $("#clear-filters").addEventListener("click", clearFilters);
    $("[data-action='clear']").addEventListener("click", clearFilters);
    $("#search").addEventListener("input", updateFilterSummary);
    $("#only-available").addEventListener("change", updateFilterSummary);
    $("#search-form").addEventListener("submit", (event) => { event.preventDefault(); applyFiltersAndRender(); });
    $("#apply-search").addEventListener("click", applyFiltersAndRender);

    $("#detail-fav-btn").addEventListener("click", () => {
        if (!currentCafe) return;
        toggleFavorite(currentCafe.id);
        updateDetailFavButton(currentCafe);
    });

    $("#party-size").addEventListener("input", validateParty);
    if ($("#party-minus")) {
        $("#party-minus").addEventListener("click", () => {
            const current = Math.floor(Number($("#party-size").value)) || 1;
            $("#party-size").value = Math.max(1, current - 1);
            validateParty();
        });
    }
    if ($("#party-plus")) {
        $("#party-plus").addEventListener("click", () => {
            if (!currentCafe) return;
            const maxAllowed = capacity(currentCafe);
            const current = Math.floor(Number($("#party-size").value)) || 1;
            $("#party-size").value = Math.min(maxAllowed, current + 1);
            validateParty();
        });
    }

    $("#join-form").addEventListener("submit", (event) => {
        event.preventDefault();
        if (!currentCafe || !validateParty()) return;
        const cafe = currentCafe;
        if (seats(cafe) > 0) {
            renderDetail(cafe);
            notify("目前店內尚有空位，可直接前往入座！");
            return;
        }
        const partySize = Number($("#party-size").value);
        let booking;

        const ok = commit(() => {
            booking = demo.join(account, cafe.id, partySize);
        });

       if (ok && booking) {
            pendingBookingId = booking.id;
            const latestBooking = state.bookings.find((b) => b.id === booking.id);
            const aheadCount = latestBooking && typeof latestBooking.ahead === "number"
                ? latestBooking.ahead
                : Math.max(0, waitingCount(cafe) - 1);
            renderDetail(cafe);
            notify("線上候位已送出！");
            const modal = $("#booking-confirm-modal");
            $("#modal-title").textContent = "已加入線上候位！";
            $("#modal-desc").textContent = `您已成功登記「${cafe.name}」${partySize} 位候位（單號 ${booking.id}），前方目前有 ${aheadCount} 組等候，是否立即前往「我的候位」查看進度？`;
            if (typeof modal.showModal === "function") modal.showModal();
            else window.location.hash = `#queue/${booking.id}`;
        }
    });

    $("#modal-stay-btn").addEventListener("click", () => {
        $("#booking-confirm-modal").close();
    });
    $("#modal-goto-btn").addEventListener("click", () => {
        $("#booking-confirm-modal").close();
        window.location.hash = pendingBookingId ? `#queue/${pendingBookingId}` : "#bookings";
    });

    $("#profile-form").addEventListener("submit", (event) => {
        event.preventDefault();
        const profile = { name: $("#member-name").value.trim(), phone: $("#member-phone").value.trim() };
        if (!profile.name || profile.name.length > 40 || !/^09\d{8}$/.test(profile.phone)) {
            notify("請輸入姓名（最多 40 字）及 09 開頭的 10 碼手機號碼。", true);
            return;
        }
        if (commit(() => demo.setProfile(account, profile))) {
            notify("會員資料已儲存，下次登記候位時將自動帶入。");
            const profileModal = $("#profile-saved-modal");
            if (profileModal && typeof profileModal.showModal === "function") {
                profileModal.showModal();
            }
        }
    });
    if ($("#profile-modal-ok-btn")) {
        $("#profile-modal-ok-btn").addEventListener("click", () => {
            $("#profile-saved-modal").close();
        });
    }

    $("#cancel-booking").addEventListener("click", () => {
        if (!currentTicket) return;
        const booking = currentTicket;
        const ok = commit(() => {
            if (booking.status === "reserved") {
                const raw = JSON.parse(localStorage.getItem(key));
                const store = raw.stores[booking.cafeId];
                const target = store.records.find((r) => r.id === booking.id);
                if (target) target.status = "cancelled";
                store.available = Math.min(store.capacity, store.available + booking.partySize);
                localStorage.setItem(key, JSON.stringify(raw));
            } else {
                demo.cancel(account, booking.id);
            }
        });
        if (ok) {
            notify("已取消這筆候位。");
            window.location.hash = "#bookings";
        }
    });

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
        if (event.key !== key && event.key !== FAV_KEY && event.key !== null) return;
        try { favorites = readFavorites(); refresh(); route(); }
        catch { storageReady = false; notify("儲存資料已變動，請重新整理後再操作。", true); }
    });
    window.addEventListener("focus", () => { if (storageReady) { try { favorites = readFavorites(); refresh(); route(); } catch { notify("無法更新資料，請重新整理。", true); } } });
    route();
})();