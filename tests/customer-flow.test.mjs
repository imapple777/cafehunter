import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

// Minimal event/DOM adapter: these tests exercise state and navigation, not visual layout.
const source = await readFile(new URL("../web/customer.js", import.meta.url), "utf8");
const html = await readFile(new URL("../web/customer.html", import.meta.url), "utf8");
const key = "cafehunter.classroom.v2";
const catalogSource = await readFile(new URL("../web/cafe-catalog.js", import.meta.url), "utf8");
const sharedSource = await readFile(new URL("../web/demo-data.js", import.meta.url), "utf8");
const storeSource = await readFile(new URL("../web/store-dashboard.js", import.meta.url), "utf8");
const storeHtml = await readFile(new URL("../web/store-dashboard.html", import.meta.url), "utf8");
function start({ saved, signedIn = true, failWrites = false, sharedData, cafeId } = {}) {
    class Element {
        constructor() {
            this.dataset = {}; this.value = ""; this.textContent = ""; this.children = []; this.attributes = {}; this.listeners = {};
            this.style = { setProperty() {} }; this.classList = { toggle() {} };
        }
        append(...children) { this.children.push(...children); }
        replaceChildren(...children) { this.children = children; }
        setAttribute(key, value) { this.attributes[key] = String(value); }
        getAttribute(key) { return this.attributes[key]; }
        removeAttribute(key) { delete this.attributes[key]; }
        setCustomValidity(value) { this.validationMessage = value; }
        addEventListener(name, callback) { this.listeners[name] = callback; }
        fire(name, event = {}) { this.listeners[name]?.({ preventDefault() {}, ...event }); }
        showModal() {}
        querySelectorAll() { return this.children; }
        focus() {}
    }
    const nodes = new Map([...(cafeId ? storeHtml : html).matchAll(/id="([^"]+)"/g)].map((match) => [`#${match[1]}`, new Element()]));
    for (const selector of ["#profile-form button", "[data-action='clear']", "section:not([hidden]) h1"]) nodes.set(selector, new Element());
    if (!cafeId) nodes.get("#party-size").value = "2";
    const data = sharedData || new Map(saved === undefined ? [] : [[key, saved]]);
    const listeners = {};
    const redirects = [];
    const location = { hash: "", replace(url) { redirects.push(url); } };
    const context = vm.createContext({
        document: {
            querySelector(selector) { assert.ok(nodes.has(selector), `Unknown selector ${selector}`); return nodes.get(selector); },
            querySelectorAll() { return []; },
            createElement() { return new Element(); }, createTextNode(value) { return value; }
        },
        sessionStorage: { getItem() { return signedIn ? (cafeId || "customer@example.com") : null; }, removeItem() {} },
        localStorage: { getItem(k) { return data.get(k) ?? null; }, setItem(k, value) { if (failWrites) throw new Error("storage unavailable"); data.set(k, value); } },
        window: { location, addEventListener(name, callback) { listeners[name] = callback; }, scrollTo() {} },
        Intl, Date
    });
    vm.runInContext(catalogSource, context);
    vm.runInContext(sharedSource, context);
    vm.runInContext(cafeId ? storeSource : source, context);
    const demo = context.window.CafeHunterDemo;
    return {
        data, redirects, demo, get: (id) => nodes.get(id), state: () => ({ profile: demo.read().customers["customer@example.com"], bookings: demo.bookings("customer@example.com") }),
        sync() { listeners.storage?.({key}); },
        action(action, id) { const target = { dataset: { action, id } }; nodes.get("#queue-rows").fire("click", { target: { closest() { return target; } } }); },
        go(hash) { location.hash = hash; listeners.hashchange(); },
        tag(name) { nodes.get("#tags").children.find((button) => button.textContent === name).fire("click"); },
        fire: (id, event = "click") => nodes.get(id).fire(event),
        reload: () => start({ saved: data.get(key) })
    };
}
const app = start();
assert.equal(app.get("#cafe-list").children.length, 12);
app.get("#search").value = "未央"; app.fire("#search", "input");
assert.equal(app.get("#cafe-list").children.length, 1);
app.tag("貓咪出沒"); assert.equal(app.get("#cafe-list").children.length, 0);
assert.equal(app.get("#search-empty").hidden, false);
app.tag("安靜"); assert.equal(app.get("#cafe-list").children.length, 1);
app.fire("#clear-filters"); assert.equal(app.get("#cafe-list").children.length, 12);
app.go("#profile"); app.get("#member-name").value = "測試顧客"; app.get("#member-phone").value = "0900000022"; app.fire("#profile-form", "submit");
app.go("#cafe/weiyang"); assert.equal(app.get("#join-form").hidden, false);
assert.equal(app.get("#contact-name").value, "測試顧客"); assert.equal(app.get("#contact-phone").value, "0900000022");
for (const size of ["25", "0", "-2", "1.5", ""]) {
    app.get("#party-size").value = size; app.fire("#party-size", "input"); app.fire("#join-form", "submit");
    assert.ok(app.get("#party-size").validationMessage); assert.equal(app.state().bookings.length, 0);
}
app.get("#party-size").value = "24"; app.fire("#join-form", "submit");
assert.equal(app.state().bookings.length, 1); const booking = app.state().bookings[0];
assert.equal(booking.partySize, 24); assert.equal(booking.ahead, 2); assert.equal(booking.phone, "0900000022");
app.go(`#queue/${booking.id}`); assert.equal(app.get("#ticket-ahead").textContent, 2);
app.go("#cafe/weiyang"); app.fire("#join-form", "submit"); assert.equal(app.state().bookings.length, 1);
app.go("#profile"); app.get("#member-name").value = "新名字"; app.fire("#profile-form", "submit");
assert.equal(app.state().profile.name, "新名字"); assert.equal(app.state().bookings[0].name, "測試顧客");
const restored = app.reload(); restored.go("#bookings"); assert.equal(restored.get("#booking-list").children.length, 1);
restored.go("#cafe/annyoung"); assert.equal(restored.get("#join-form").hidden, true);
restored.get("#party-size").value = "2"; restored.fire("#join-form", "submit"); assert.equal(restored.state().bookings.length, 1);
restored.fire("#simulate-full"); assert.equal(restored.get("#join-form").hidden, false);
restored.fire("#join-form", "submit"); assert.equal(restored.state().bookings.length, 2);
restored.go("#cafe/annyoung"); restored.fire("#simulate-open"); assert.equal(restored.get("#join-form").hidden, true); assert.equal(restored.state().bookings.length, 2);
restored.go(`#queue/${booking.id}`); restored.fire("#cancel-booking"); assert.equal(restored.state().bookings.length, 1);
restored.go(`#queue/${booking.id}`); assert.equal(restored.get("#not-found-view").hidden, false);
restored.go("#cafe/unknown"); assert.equal(restored.get("#not-found-view").hidden, false);
assert.equal(start({ signedIn: false }).redirects[0], "/login/customer");
const broken = start({ saved: "{corrupt" }); broken.go("#cafe/weiyang"); broken.fire("#join-form", "submit"); assert.equal(broken.data.get(key), "{corrupt");
const blocked = start({ saved: app.data.get(key), failWrites: true }); blocked.go("#cafe/more"); blocked.fire("#join-form", "submit"); assert.equal(blocked.state().bookings.length, 1);
const loginSource = await readFile(new URL("../web/login-preview.js", import.meta.url), "utf8");
for (const role of ["customer", "store"]) {
    let submit;
    const writes = [], destinations = [];
    const status = {}, button = { disabled: true };
    const form = {
        dataset: { role },
        querySelector(selector) { return selector === "#email" ? { value: " TEST@Example.com " } : selector === "button" ? button : status; },
        addEventListener(event, callback) { submit = callback; }
    };
    vm.runInNewContext(loginSource, {
        document: { querySelector() { return form; } },
        sessionStorage: { setItem(...args) { writes.push(args); } },
        window: { location: { assign(url) { destinations.push(url); } } }
    });
    assert.equal(button.disabled, false);
    submit({ preventDefault() {} });
    assert.deepEqual(writes, [[`cafehunter.${role}Preview`, "test@example.com"]]);
    assert.deepEqual(destinations, [`/${role}`]);
}
console.log("PASS: search, combined tags, empty results, profile autofill, party limits, queue ticket, duplicate protection, profile snapshots, persistence, seat scenarios, cancellation, route guard, invalid routes and storage failures.");

// Two independently loaded pages sharing browser storage.
const customer = start();
customer.demo.profile("ahead@example.com");
const first = customer.demo.join("ahead@example.com", "weiyang", 1);
const storePage = start({ sharedData: customer.data, cafeId: "weiyang" });
const otherStore = start({ sharedData: customer.data, cafeId: "apricot" });
assert.match(storePage.get("#store-name").textContent, /未央咖啡店/);
customer.go("#cafe/weiyang"); customer.get("#party-size").value = "2"; customer.fire("#join-form", "submit");
const record = customer.state().bookings[0];
storePage.sync(); otherStore.sync();
assert.equal(storePage.get("#queue-rows").children.length, 4);
assert.equal(otherStore.get("#queue-rows").children.length, 0);
assert.equal(storePage.demo.read().stores.weiyang.records.find((r) => r.id === record.id).phone, customer.state().profile.phone);
storePage.action("contact", record.id); customer.sync(); customer.go(`#queue/${record.id}`);
assert.match(customer.get("#ticket-message").textContent, /已標記聯絡/);
assert.equal(customer.get("#ticket-ahead").textContent, 3);
assert.throws(() => customer.demo.seat("weiyang", record.id), /座位不足/);
storePage.get("#capacity").value = "24"; storePage.get("#available").value = "10"; storePage.fire("#seat-form", "submit");
storePage.action("seat", first.id); storePage.get("#seat-dialog").returnValue = "confirm"; storePage.fire("#seat-dialog", "close");
customer.sync(); assert.equal(customer.get("#ticket-ahead").textContent, 2);
storePage.action("seat", record.id); storePage.get("#seat-dialog").returnValue = "confirm"; storePage.fire("#seat-dialog", "close");
customer.sync(); assert.match(customer.get("#ticket-title").textContent, /已入座/); assert.equal(customer.get("#cancel-booking").hidden, true);
storePage.fire("#completed-tab"); assert.equal(storePage.get("#queue-rows").children.length, 2);
assert.equal(storePage.demo.read().stores.weiyang.available, 7);
assert.throws(() => customer.demo.seat("weiyang", record.id), /重複/);
customer.go("#cafe/apricot"); customer.fire("#simulate-full"); customer.get("#party-size").value = "2"; customer.fire("#join-form", "submit");
const cancelled = customer.state().bookings.find((b) => b.cafeId === "apricot");
otherStore.sync(); assert.equal(otherStore.get("#queue-rows").children.length, 1);
customer.go(`#queue/${cancelled.id}`); customer.fire("#cancel-booking"); otherStore.sync(); assert.equal(otherStore.get("#queue-rows").children.length, 0);
assert.equal(start({ sharedData: customer.data, cafeId: "weiyang" }).get("#completed-count").textContent, 2);
customer.go("#cafe/more"); customer.fire("#join-form", "submit");
const beforeReset = customer.demo.read();
customer.demo.reset();
const afterReset = customer.demo.read();
assert.deepEqual(afterReset.customers, beforeReset.customers);
assert.equal(Object.values(afterReset.stores).reduce((sum, s) => sum + s.records.length, 0), 9);
assert.equal(afterReset.stores.weiyang.capacity, 24); assert.equal(afterReset.stores.weiyang.available, 0);
assert.equal(afterReset.stores.apricot.available, 4);
storePage.sync(); assert.equal(storePage.get("#completed-count").textContent, 0);
customer.sync(); customer.go("#bookings"); assert.equal(customer.get("#booking-list").children.length, 0);
customer.demo.profile("customer@example.com"); assert.equal(customer.demo.bookings("customer@example.com").length, 0);
customer.go("#cafe/weiyang"); customer.fire("#join-form", "submit"); assert.equal(customer.state().bookings.length, 1);
assert.equal(customer.demo.cafes.length, 12);
for (const cafe of customer.demo.cafes) {
    assert.match(cafe.mapsUrl, /^https:\/\/maps\.app\.goo\.gl\//);
    customer.go(`#cafe/${cafe.id}`); assert.equal(customer.get("#detail-maps").href, cafe.mapsUrl);
    assert.equal(customer.get("#detail-name").textContent, cafe.name);
}
console.log("PASS: Excel catalog, Maps targets, store isolation, live queue position, contact and seating sync, reset of all records and seats, member preservation and new bookings after reset.");

const resetSource = await readFile(new URL("../web/demo-reset.js", import.meta.url), "utf8");
let resetClick, resetCount = 0, reloadCount = 0, approved = false;
const resetContext = {
 document: { querySelector() { return { addEventListener(event, callback) { resetClick = callback; } }; } },
 window: { confirm() { return approved; }, CafeHunterDemo: { reset() { resetCount++; } }, location: { pathname: "/customer", hash: "#bookings", reload() { reloadCount++; } } }
};
vm.runInNewContext(resetSource, resetContext);
resetClick(); assert.equal(resetCount, 0); assert.equal(reloadCount, 0);
approved = true; resetClick(); assert.equal(resetCount, 1); assert.equal(reloadCount, 1); assert.equal(resetContext.window.location.hash, "#discover");
console.log("PASS: reset cancellation leaves data unchanged; confirmation resets once and refreshes the current page.");

const seeded = start();
assert.equal(seeded.demo.read().stores.weiyang.records.length, 2);
assert.equal(seeded.demo.read().stores.more.records.length, 3);
assert.equal(seeded.demo.read().stores.chamber.records.length, 4);
seeded.go("#cafe/weiyang"); seeded.fire("#join-form", "submit");
assert.equal(seeded.state().bookings[0].ahead, 2);
const seedId = seeded.demo.read().stores.weiyang.records[0].id;
seeded.demo.setSeats("weiyang", 24, 3); seeded.demo.seat("weiyang", seedId);
seeded.sync(); seeded.go(`#queue/${seeded.state().bookings[0].id}`);
assert.equal(seeded.get("#ticket-ahead").textContent, 1);
for (const cafe of seeded.demo.cafes) { assert.ok(cafe.address.includes("臺北市")); seeded.go(`#cafe/${cafe.id}`); assert.equal(seeded.get("#detail-location").textContent, cafe.address); }
assert.equal(seeded.demo.cafes[0].address, "106臺北市大安區群賢里四維路208巷10號");
assert.equal(seeded.demo.cafes[11].address, "100臺北市中正區梅花里忠孝東路二段39巷2弄18號1樓");
assert.ok(!source.includes("依組員清單排序"));
const upgradeData = JSON.parse(customer.data.get(key)); delete upgradeData.sampleQueueVersion;
for (const s of Object.values(upgradeData.stores)) { s.records = s.records.filter((r) => !r.id.startsWith("DEMO-")); }
const upgraded = start({ saved: JSON.stringify(upgradeData) });
assert.equal(upgraded.demo.read().stores.weiyang.records.length, 3);
assert.equal(upgraded.state().bookings[0].ahead, 2);
upgraded.demo.read(); assert.equal(upgraded.demo.read().stores.weiyang.records.length, 3);
console.log("PASS: all 12 addresses, removed sorting label, 2/3/4 seeded groups, seating updates queue position, one-time upgrade preserves user bookings without duplicate seeds.");
