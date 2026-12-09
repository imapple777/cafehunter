(() => {
    const list = document.querySelector("#store-options");
    for (const cafe of window.CafeHunterDemo.cafes) {
        const button = document.createElement("button");
        button.type = "button"; button.className = "role-card";
        const name = document.createElement("strong"); name.textContent = cafe.name;
        const label = document.createElement("span"); label.textContent = "進入管理";
        button.append(name, label);
        button.addEventListener("click", () => {
            try { sessionStorage.setItem("cafehunter.storePreview", cafe.id); window.location.assign("store-dashboard.html"); }
            catch { document.querySelector("#login-status").textContent = "無法儲存展示登入狀態，請檢查瀏覽器儲存設定。"; }
        });
        list.append(button);
    }
})();