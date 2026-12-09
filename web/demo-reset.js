(() => {
    const button = document.querySelector("#reset-demo");
    if (!button) return;
    button.addEventListener("click", () => {
        if (!window.confirm("重置所有店家的展示資料？\n\n將清除自行登記的候位、已完成、已取消的紀錄與聯絡標記，並恢復預設模擬座位及 2～4 組示範候位。會員姓名、電話、登入狀態與真實店家清單會保留。\n\n確認後無法復原。")) return;
        try {
            window.CafeHunterDemo.reset();
            // The storage event refreshes other tabs; reload the initiating page too.
            if (window.location.pathname === "/customer") window.location.hash = "#discover";
            window.location.reload();
        } catch {
            const status = document.querySelector("#feedback") || document.querySelector("#login-status");
            if (status) status.textContent = "重置失敗，資料未成功更新。請檢查瀏覽器儲存設定後再試。";
        }
    });
})();
