(() => {
    "use strict";
    const $ = (selector) => document.querySelector(selector);
    const demo = window.CafeHunterDemo;

    const FALLBACK_ACCOUNTS = [
        { account: "member01", name: "林小晴", phone: "0900000010", note: "常去大安區不限時咖啡廳" },
        { account: "member02", name: "陳宇軒", phone: "0900000022", note: "週末跑咖・甜點控" },
        { account: "member03", name: "張雅筑", phone: "0900000035", note: "需要插座與安靜環境" }
    ];

    function getAccounts() {
        try {
            if (demo && typeof demo.read === "function") {
                const state = demo.read();
                if (state && state.customers) {
                    const list = Object.entries(state.customers).map(([acc, info]) => ({
                        account: acc,
                        name: info.name || acc,
                        phone: info.phone || "0900000000",
                        note: "快速體驗會員"
                    }));
                    if (list.length > 0) return list;
                }
            }
        } catch { /* fallback */ }
        return FALLBACK_ACCOUNTS;
    }

    const accounts = getAccounts();
    const listEl = $("#demo-accounts");
    const messageEl = $("#message");

    function showError(msg) {
        if (messageEl) messageEl.textContent = msg;
    }

    function performLogin(accountId) {
        const cleanAcc = String(accountId || "").trim();
        if (!cleanAcc) {
            showError("請輸入會員帳號與密碼，或直接點擊下方快速體驗帳號。");
            return;
        }
        try {
            sessionStorage.setItem("cafehunter.customerAccount", cleanAcc);
        } catch { /* fallback */ }

        window.location.href = `customer.html?user=${encodeURIComponent(cleanAcc)}`;
    }

    if (listEl) {
        listEl.replaceChildren();
        for (const item of accounts) {
            const li = document.createElement("li");
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "demo-btn";
            btn.innerHTML = `<strong>${item.name}（${item.account}）</strong><span>${item.note}・一鍵登入</span>`;
            btn.addEventListener("click", () => {
                $("#account").value = item.account;
                $("#password").value = "123456";
                performLogin(item.account);
            });
            li.append(btn);
            listEl.append(li);
        }
    }

    $("#login-form").addEventListener("submit", (event) => {
        event.preventDefault();
        const acc = $("#account").value.trim();
        const pwd = $("#password").value.trim();
        if (!acc || !pwd) {
            showError("請輸入會員帳號與密碼。");
            return;
        }
        const matched = accounts.find((a) => a.account === acc || a.name === acc);
        performLogin(matched ? matched.account : "member01");
    });
})();