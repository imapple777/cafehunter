(() => {
    "use strict";
    const key = "cafehunter.app.v3";
    const cafes = window.CafeHunterCatalog || [];
    const fail = (message) => { throw new Error(message); };

    // 記憶體安全備援層（防止 LINE / Safari 無痕模式封鎖 localStorage 導致當機）
    const memStorage = {};
    function safeGetItem(k) {
        try {
            const v = localStorage.getItem(k);
            if (v !== null) return v;
        } catch { /* fallback to memory */ }
        return Object.prototype.hasOwnProperty.call(memStorage, k) ? memStorage[k] : null;
    }
    function safeSetItem(k, v) {
        memStorage[k] = v;
        try { localStorage.setItem(k, v); } catch { /* fallback to memory */ }
    }

    const DEFAULT_CUSTOMERS = {
        member01: { name: "林小晴", phone: "0900000010" },
        member02: { name: "陳宇軒", phone: "0900000022" },
        member03: { name: "張雅筑", phone: "0900000035" }
    };

    const validProfile = (p) =>
        p && typeof p.name === "string" && p.name.trim().length > 0 && p.name.length <= 40 && /^09\d{8}$/.test(p.phone);

    function initialQueue(cafe, before = Date.now()) {
        const count = Number(cafe.ahead) || 0;
        const sampleNames = ["王先生", "李小姐", "周同學", "吳小姐"];
        return Array.from({ length: count }, (_, i) => ({
            id: `Q-${cafe.id.toUpperCase()}-${i + 1}`,
            cafeId: cafe.id,
            account: null,
            customerAccount: null,
            name: sampleNames[i % sampleNames.length],
            phone: `091200000${i + 1}`,
            partySize: (i % 2) + 1,
            joinedAt: before - (count - i) * 60000,
            status: "waiting",
            contacted: false,
            completedAt: null
        }));
    }

    function initial() {
        return {
            version: 3,
            customers: { ...DEFAULT_CUSTOMERS },
            stores: Object.fromEntries(cafes.map((cafe) => [cafe.id, {
                id: cafe.id,
                name: cafe.name,
                capacity: Number(cafe.capacity) || 24,
                available: Number.isFinite(Number(cafe.available)) ? Number(cafe.available) : 4,
                records: initialQueue(cafe)
            }]))
        };
    }

    function ensureStoresSync(db) {
        if (!db || typeof db !== "object") return initial();
        if (!db.customers || typeof db.customers !== "object") db.customers = { ...DEFAULT_CUSTOMERS };
        for (const [acc, info] of Object.entries(DEFAULT_CUSTOMERS)) {
            if (!db.customers[acc]) db.customers[acc] = { ...info };
        }
        if (!db.stores || typeof db.stores !== "object") db.stores = {};
        for (const cafe of cafes) {
            if (!db.stores[cafe.id]) {
                db.stores[cafe.id] = {
                    id: cafe.id,
                    name: cafe.name,
                    capacity: Number(cafe.capacity) || 24,
                    available: Number.isFinite(Number(cafe.available)) ? Number(cafe.available) : 4,
                    records: initialQueue(cafe)
                };
            } else {
                db.stores[cafe.id].id = cafe.id;
                db.stores[cafe.id].name = cafe.name;
                if (!Array.isArray(db.stores[cafe.id].records)) db.stores[cafe.id].records = [];
            }
        }
        return db;
    }

    function read() {
        try {
            const raw = safeGetItem(key);
            if (raw === null) {
                const db = initial();
                safeSetItem(key, JSON.stringify(db));
                return db;
            }
            const parsed = JSON.parse(raw);
            const synced = ensureStoresSync(parsed);
            return synced;
        } catch {
            const db = initial();
            safeSetItem(key, JSON.stringify(db));
            return db;
        }
    }

    function change(update) {
        const db = read();
        const result = update(db);
        safeSetItem(key, JSON.stringify(db));
        return result;
    }

    function store(db, id) {
        return db.stores[id] || fail("找不到這間店家。");
    }

    function profile(account) {
        return change((db) => {
            if (!db.customers[account]) {
                db.customers[account] = DEFAULT_CUSTOMERS[account]
                    ? { ...DEFAULT_CUSTOMERS[account] }
                    : { name: "咖啡廳會員", phone: "0900000010" };
            }
            return db.customers[account];
        });
    }

    function updateProfile(account, p) {
        if (!validProfile(p)) fail("請輸入姓名與 09 開頭的 10 碼電話。");
        return change((db) => {
            db.customers[account] = { name: p.name.trim(), phone: p.phone.trim() };
            return db.customers[account];
        });
    }

    function bookings(account, db = read()) {
        return cafes.flatMap((cafe) => {
            const s = store(db, cafe.id);
            const waiting = s.records
                .filter((r) => r.status === "waiting")
                .sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id));
            return s.records
                .filter((r) => (r.account === account || r.customerAccount === account) && r.status !== "cancelled")
                .map((r) => ({
                    ...r,
                    ahead: r.status === "waiting" ? Math.max(0, waiting.findIndex((w) => w.id === r.id)) : 0
                }));
        });
    }

    // 同時相容舊版參數 join(account, cafeId, partySize) 與新版 join(cafeId, { account, name, phone, partySize })
    function join(arg1, arg2, arg3) {
        let cafeId, account, name, phone, partySize;
        if (typeof arg2 === "object" && arg2 !== null) {
            cafeId = arg1;
            account = arg2.account;
            name = arg2.name;
            phone = arg2.phone;
            partySize = Number(arg2.partySize);
        } else {
            account = arg1;
            cafeId = arg2;
            partySize = Number(arg3);
        }

        return change((db) => {
            const s = store(db, cafeId);
            const member = db.customers[account] || { name: name || "咖啡廳會員", phone: phone || "0900000010" };
            const finalName = (name || member.name || "").trim();
            const finalPhone = (phone || member.phone || "").trim();

            if (!finalName || !/^09\d{8}$/.test(finalPhone)) {
                fail("請填寫聯絡姓名與 09 開頭的 10 碼手機號碼。");
            }
            if (!Number.isInteger(partySize) || partySize < 1 || partySize > s.capacity) {
                fail(`登記人數不可超過店家總座位（${s.capacity} 席），且須為正整數。`);
            }
            if (s.records.some((r) => (r.account === account || r.customerAccount === account) && r.status === "waiting")) {
                fail("你已登記這間店家，請至「我的候位」查看。");
            }

            const now = Date.now();
            const seq = String(s.records.length + 1).padStart(2, "0");
            const record = {
                id: `Q${seq}`,
                cafeId,
                account,
                customerAccount: account,
                name: finalName,
                phone: finalPhone,
                partySize,
                joinedAt: now,
                status: "waiting",
                contacted: false,
                completedAt: null
            };
            s.records.push(record);
            return record;
        });
    }

    // 同時相容 cancel(account, id) 與 cancel(cafeId, recordId, account)
    function cancel(arg1, arg2, arg3) {
        const targetId = arg3 ? arg2 : arg2;
        const targetAcc = arg3 ? arg3 : arg1;
        return change((db) => {
            const record = Object.values(db.stores)
                .flatMap((s) => s.records)
                .find((r) => r.id === targetId && (!targetAcc || r.account === targetAcc || r.customerAccount === targetAcc));
            if (!record || record.status !== "waiting") {
                fail("這筆候位已完成或取消，請重新整理。");
            }
            record.status = "cancelled";
        });
    }

    function setSeats(cafeId, capacity, available) {
        return change((db) => {
            const s = store(db, cafeId);
            const cap = Number(capacity);
            const avail = Number(available);
            if (!Number.isInteger(cap) || cap < 1 || cap > 500 || !Number.isInteger(avail) || avail < 0 || avail > cap) {
                fail("剩餘座位須為 0 到總座位之間的整數，總座位須介於 1 到 500 席。");
            }
            s.capacity = cap;
            s.available = avail;
        });
    }

    function contact(cafeId, id) {
        return change((db) => {
            const r = store(db, cafeId).records.find((item) => item.id === id && item.status === "waiting");
            if (!r) fail("這筆候位已完成或取消。");
            r.contacted = true;
        });
    }

    function seat(cafeId, id) {
        return change((db) => {
            const s = store(db, cafeId);
            const r = s.records.find((item) => item.id === id && item.status === "waiting");
            if (!r) fail("這筆候位已完成或取消，不會重複扣除座位。");
            if (r.partySize > s.available) fail("剩餘座位不足，請先更新實際空位。");
            r.status = "completed";
            r.completedAt = Date.now();
            s.available -= r.partySize;
        });
    }

    window.CafeHunterDemo = {
        key,
        cafes,
        read,
        profile,
        updateProfile,
        setProfile: updateProfile,
        bookings,
        reset() {
            const db = initial();
            safeSetItem(key, JSON.stringify(db));
            return db;
        },
        join,
        cancel,
        setSeats,
        contact,
        seat
    };
})();