(() => {
    "use strict";
    const $ = (selector) => document.querySelector(selector);

    let account = null;
    try { account = sessionStorage.getItem("cafehunter.storePreview"); } catch { /* ignore */ }
    if (!account) {
        const params = new URLSearchParams(window.location.search);
        account = params.get("store");
    }
    if (!account) {
        window.location.replace("store-login.html");
        return;
    }

    const demo = window.CafeHunterDemo;
    const catalog = window.CafeHunterCatalog || (demo && demo.cafes) || [];
    const cafe = catalog.find((c) => c.id === account);
    if (!cafe) {
        window.location.replace("store-login.html");
        return;
    }

    const storageKey = (demo && demo.key) || "cafehunter.demo.v1";
    const extraKey = `cafehunter.storeExtra.${cafe.id}`;
    const walkinKey = `cafehunter.walkins.${cafe.id}`;

    $("#store-name").textContent = cafe.name + "・候位管理";
    document.title = cafe.name + "｜店家候位管理";
    let view = "waiting";
    let pendingId = null;

    const ALL_TAGS = ["不限時", "有插座", "安靜", "燈光昏暗", "甜點", "鹹食", "低消一杯飲料", "可聊天", "cash only", "貓咪出沒"];

    // 記憶體安全備援儲存（LINE / App 內建瀏覽器封鎖 localStorage 時自動無縫接管）
    const memStorage = {};
    function safeGet(k) {
        try {
            const v = localStorage.getItem(k);
            if (v !== null) return v;
        } catch { /* fallback to memory */ }
        return Object.prototype.hasOwnProperty.call(memStorage, k) ? memStorage[k] : null;
    }
    function safeSet(k, v) {
        memStorage[k] = v;
        try { localStorage.setItem(k, v); } catch { /* fallback to memory */ }
    }

    function readExtra() {
        try {
            const raw = safeGet(extraKey);
            if (raw) return JSON.parse(raw);
        } catch { /* fallback */ }
        return {
            isOpen: true,
            tags: Array.isArray(cafe.tags) ? [...cafe.tags] : ["不限時", "有插座"]
        };
    }

    function saveExtra(next) {
        safeSet(extraKey, JSON.stringify(next));
    }

    function readWalkins() {
        try {
            const raw = safeGet(walkinKey);
            if (raw) return JSON.parse(raw);
        } catch { /* fallback */ }
        return [];
    }

    function saveWalkins(list) {
        safeSet(walkinKey, JSON.stringify(list));
    }

    let extraState = readExtra();

    let fallbackStore = {
        ...cafe,
        capacity: Number(cafe.capacity) || 24,
        available: Number.isFinite(Number(cafe.available)) ? Number(cafe.available) : 4,
        records: []
    };

    const dateFormat = new Intl.DateTimeFormat("zh-TW", {
        month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false
    });
    const formatTime = (value) => dateFormat.format(new Date(value));

    function notify(message, error = false) {
        const fb = $("#feedback");
        if (!fb) return;
        fb.textContent = message;
        fb.classList.toggle("error", error);
    }

    function readState() {
        let base = null;
        try {
            if (demo && typeof demo.read === "function") {
                const full = demo.read();
                if (full && full.stores && full.stores[cafe.id]) {
                    base = full.stores[cafe.id];
                    fallbackStore = { ...base };
                }
            }
        } catch {
            base = fallbackStore;
        }
        if (!base) base = fallbackStore;

        const walkins = readWalkins();
        return {
            ...base,
            records: [...(base.records || []), ...walkins]
        };
    }

    function safeSetSeats(cap, avail) {
        fallbackStore.capacity = cap;
        fallbackStore.available = avail;
        try {
            if (demo && typeof demo.setSeats === "function") {
                demo.setSeats(cafe.id, cap, avail);
            }
        } catch { /* ignore storage error in restricted WebView */ }
    }

    function safeContactOnline(id) {
        const rec = (fallbackStore.records || []).find((r) => r.id === id);
        if (rec) rec.contacted = true;
        try {
            if (demo && typeof demo.contact === "function") {
                demo.contact(cafe.id, id);
            }
        } catch { /* ignore */ }
    }

    function safeSeatOnline(id) {
        const rec = (fallbackStore.records || []).find((r) => r.id === id);
        if (rec) {
            rec.status = "completed";
            rec.completedAt = Date.now();
            fallbackStore.available = Math.max(0, fallbackStore.available - rec.partySize);
        }
        try {
            if (demo && typeof demo.seat === "function") {
                demo.seat(cafe.id, id);
            }
        } catch { /* ignore */ }
    }

    let state = readState();
    let seatsDirty = false;

    function commit(action, message) {
        try {
            action();
            state = readState();
            render();
            notify(message);
        } catch (error) {
            notify(error.message || "操作完成。", false);
        }
    }

    function cell(row, value) {
        const td = document.createElement("td");
        if (typeof value === "string") td.textContent = value;
        else td.append(value);
        row.append(td);
        return td;
    }

    function button(label, action, id, secondary = false) {
        const el = document.createElement("button");
        el.type = "button";
        el.className = `table-action${secondary ? " secondary-button" : ""}`;
        el.textContent = label;
        el.dataset.action = action;
        el.dataset.id = id;
        return el;
    }

    function renderOpenStatus() {
        const btn = $("#toggle-open");
        if (!btn) return;
        const isOpen = extraState.isOpen !== false;
        btn.classList.toggle("is-open", isOpen);
        btn.classList.toggle("is-paused", !isOpen);
        btn.setAttribute("aria-pressed", isOpen);
        $("#open-status-text").textContent = isOpen ? "營業中・開放候位" : "已暫停線上候位";
    }

    function renderTags() {
        const container = $("#store-tags-list");
        if (!container) return;
        container.replaceChildren();
        const activeSet = new Set(extraState.tags || []);
        const mergedTags = Array.from(new Set([...ALL_TAGS, ...activeSet]));
        $("#active-tag-count").textContent = `已啟用 ${activeSet.size} 項標籤`;

        for (const tag of mergedTags) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "tag-toggle-btn";
            const active = activeSet.has(tag);
            btn.setAttribute("aria-pressed", active);
            btn.textContent = `# ${tag}`;
            btn.dataset.tag = tag;
            container.append(btn);
        }
    }

    function render() {
        renderOpenStatus();
        renderTags();

        const waiting = state.records.filter((r) => r.status === "waiting");
        const completed = state.records.filter((r) => r.status === "completed");
        $("#waiting-count").textContent = $("#waiting-badge").textContent = waiting.length;
        $("#completed-count").textContent = $("#completed-badge").textContent = completed.length;
        $("#waiting-people").textContent = `共 ${waiting.reduce((sum, r) => sum + r.partySize, 0)} 位顧客`;
        $("#available-count").textContent = state.available;
        $("#capacity-count").textContent = state.capacity;
        if (!seatsDirty) {
            $("#available").value = state.available;
            $("#capacity").value = state.capacity;
        }
        $("#seat-status").textContent = state.available === 0 ? "目前客滿，請安排候位" : "帶位前請確認實際可用桌位";
        $("#waiting-tab").setAttribute("aria-pressed", view === "waiting");
        $("#completed-tab").setAttribute("aria-pressed", view === "completed");
        $("#list-caption").textContent = view === "waiting" ? "候位中的顧客" : "已完成的候位";
        $("#status-heading").textContent = view === "waiting" ? "候位狀態" : "完成時間";

        const query = $("#search").value.trim().toLowerCase();
        const records = (view === "waiting" ? waiting : completed)
            .filter((r) => `${r.id} ${r.name} ${r.phone || ""}`.toLowerCase().includes(query))
            .sort((a, b) => view === "waiting" ? a.joinedAt - b.joinedAt : b.completedAt - a.completedAt);

        $("#queue-rows").replaceChildren();
        for (const record of records) {
            const row = document.createElement("tr");
            cell(row, record.id);
            const customer = document.createElement("div");
            const name = document.createElement("strong");
            name.textContent = record.name;
            customer.append(name);

            if (record.isWalkIn || record.phone === "現場候位") {
                const walkinTag = document.createElement("span");
                walkinTag.className = "walkin-badge";
                walkinTag.textContent = "現場客";
                customer.append(walkinTag);
            }
            if (record.phone && record.phone !== "現場候位") {
                const phone = document.createElement("a");
                phone.href = `tel:${record.phone}`;
                phone.className = "phone";
                phone.textContent = record.phone;
                phone.setAttribute("aria-label", `聯絡${record.name}，電話 ${record.phone}`);
                customer.append(phone);
            }
            cell(row, customer);
            cell(row, `${record.partySize} 位`);
            cell(row, formatTime(record.joinedAt));

            if (view === "waiting") {
                const badge = document.createElement("span");
                badge.className = `queue-status${record.contacted ? " contacted" : ""}`;
                badge.textContent = record.contacted ? "已聯絡，待入座" : "等待聯絡";
                cell(row, badge);
                const actions = cell(row, "");
                const contact = button("標記已聯絡", "contact", record.id, true);
                contact.disabled = record.contacted;
                actions.append(contact, document.createTextNode(" "), button("已入座", "seat", record.id));
            } else {
                cell(row, formatTime(record.completedAt));
                cell(row, "已入座");
            }
            $("#queue-rows").append(row);
        }
        $("#empty-state").hidden = records.length !== 0;
        $("#empty-state").textContent = query ? "找不到符合條件的顧客。" : view === "waiting" ? "目前沒有候位中的顧客。" : "尚無已完成的候位，帶位入座後會顯示在這裡。";
    }

    $("#preview-account").textContent = `${cafe.name}｜管理端`;
    $("#footer-store").textContent = `目前管理門市：${cafe.name}`;
    $("#logout").addEventListener("click", () => {
        try { sessionStorage.removeItem("cafehunter.storePreview"); } catch { /* ignore */ }
        window.location.replace("store-login.html");
    });

    $("#toggle-open").addEventListener("click", () => {
        extraState.isOpen = extraState.isOpen === false;
        saveExtra(extraState);
        renderOpenStatus();
        notify(extraState.isOpen ? "已恢復開放線上候位。" : "已暫停線上候位。");
    });

    $("#store-tags-list").addEventListener("click", (event) => {
        const btn = event.target.closest(".tag-toggle-btn");
        if (!btn) return;
        const tag = btn.dataset.tag;
        const set = new Set(extraState.tags || []);
        if (set.has(tag)) set.delete(tag);
        else set.add(tag);
        extraState.tags = Array.from(set);
        saveExtra(extraState);
        renderTags();
        notify(`已更新標籤「#${tag}」。`);
    });

    for (const selector of ["#capacity", "#available"]) {
        $(selector).addEventListener("input", () => { seatsDirty = true; });
    }

    document.querySelectorAll(".stepper-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const target = btn.dataset.target;
            const delta = Number(btn.dataset.delta);
            let nextCap = Number($("#capacity").value) || state.capacity;
            let nextAvail = Number($("#available").value);
            if (!Number.isFinite(nextAvail)) nextAvail = state.available;

            if (target === "capacity") {
                nextCap = Math.min(500, Math.max(1, nextCap + delta));
                if (nextAvail > nextCap) nextAvail = nextCap;
            } else {
                nextAvail = Math.min(nextCap, Math.max(0, nextAvail + delta));
            }
            $("#capacity").value = nextCap;
            $("#available").value = nextAvail;
            seatsDirty = true;
            notify("座位尚未儲存，請按「更新座位」套用修改。");
        });
    });

    for (const tab of ["waiting", "completed"]) {
        $(`#${tab}-tab`).addEventListener("click", () => { view = tab; render(); });
    }
    $("#search").addEventListener("input", render);

    $("#seat-form").addEventListener("submit", (event) => {
        event.preventDefault();
        const capacity = Number($("#capacity").value);
        const available = Number($("#available").value);
        if (!Number.isInteger(capacity) || capacity < 1 || capacity > 500 || !Number.isInteger(available) || available < 0 || available > capacity) {
            notify("剩餘座位須為 0 到總座位之間的整數，總座位須介於 1 到 500 席。", true);
            return;
        }
        commit(() => {
            safeSetSeats(capacity, available);
            seatsDirty = false;
        }, "座位資訊已更新，顧客端也會同步顯示。");
    });

    function closeWalkinDialog() {
        const dlg = $("#walkin-dialog");
        if (typeof dlg.close === "function") dlg.close();
        else dlg.removeAttribute("open");
    }

    $("#open-walkin").addEventListener("click", () => {
        $("#walkin-name").value = "";
        $("#walkin-size").value = "2";
        $("#walkin-phone").value = "";
        const dlg = $("#walkin-dialog");
        if (typeof dlg.showModal === "function") dlg.showModal();
        else dlg.setAttribute("open", "");
    });
    $("#cancel-walkin").addEventListener("click", closeWalkinDialog);

    $("#walkin-form").addEventListener("submit", (event) => {
        event.preventDefault();
        const name = $("#walkin-name").value.trim();
        const partySize = Number($("#walkin-size").value);
        const phone = $("#walkin-phone").value.trim() || "現場候位";
        if (!name || !Number.isInteger(partySize) || partySize < 1) {
            notify("請填寫現場顧客稱呼與正確人數。", true);
            return;
        }

        commit(() => {
            const walkins = [...readWalkins()];
            const nextNum = walkins.length + 1;
            const newId = `W${String(nextNum).padStart(2, "0")}`;
            walkins.push({
                id: newId,
                name,
                phone,
                partySize,
                joinedAt: Date.now(),
                status: "waiting",
                contacted: false,
                isWalkIn: true
            });
            saveWalkins(walkins);
        }, `已將現場顧客「${name}（${partySize} 位）」加入候位序列。`);

        closeWalkinDialog();
    });

    $("#queue-rows").addEventListener("click", (event) => {
        const target = event.target.closest("button[data-action]");
        if (!target) return;
        const record = state.records.find((r) => r.id === target.dataset.id && r.status === "waiting");
        if (!record) return;

        if (target.dataset.action === "contact") {
            if (record.isWalkIn) {
                commit(() => {
                    const walkins = [...readWalkins()];
                    const item = walkins.find((w) => w.id === record.id);
                    if (item) item.contacted = true;
                    saveWalkins(walkins);
                }, `${record.id} 已標記為已聯絡。`);
            } else {
                commit(() => safeContactOnline(record.id), `${record.id} 已標記為已聯絡。`);
            }
        } else {
            if (record.partySize > state.available) {
                notify("剩餘座位不足，請確認空位並更新座位資訊。", true);
                return;
            }
            pendingId = record.id;
            $("#seat-summary").textContent = `${record.id} ${record.name}，共 ${record.partySize} 位。確認後將移至「已完成的候位」，並扣除 ${record.partySize} 席。`;
            $("#seat-dialog").returnValue = "";
            $("#seat-dialog").showModal();
        }
    });

    $("#seat-dialog").addEventListener("close", () => {
        if ($("#seat-dialog").returnValue === "confirm" && pendingId) {
            const id = pendingId;
            const walkins = [...readWalkins()];
            const walkinItem = walkins.find((w) => w.id === id);

            if (walkinItem) {
                commit(() => {
                    walkinItem.status = "completed";
                    walkinItem.completedAt = Date.now();
                    saveWalkins(walkins);
                    safeSetSeats(state.capacity, Math.max(0, state.available - walkinItem.partySize));
                }, `${id} 已入座，資料已移至「已完成的候位」。`);
            } else {
                commit(() => safeSeatOnline(id), `${id} 已入座，資料已移至「已完成的候位」。`);
            }
        }
        pendingId = null;
    });

    window.addEventListener("storage", (event) => {
        if (event.key !== storageKey && !String(event.key).startsWith("cafehunter.") && event.key !== null) return;
        state = readState();
        render();
    });
    window.addEventListener("focus", () => {
        state = readState();
        render();
    });
    render();
})();
