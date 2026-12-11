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
    const steppers = cafeId ? [...storeHtml.matchAll(/class="stepper-btn" data-target="([^"]+)" data-delta="([^"]+)"/g)].map((match) => {
        const button = new Element();
        button.dataset = { target: match[1], delta: match[2] };
        return button;
    }) : [];
    for (const selector of ["#profile-form button", "[data-action='clear']", "section:not([hidden]) h1"]) nodes.set(selector, new Element());
    if (!cafeId) nodes.get("#party-size").value = "2";
    const data = sharedData || new Map(saved === undefined ? [] : [[key, saved]]);
    const listeners = {};
    const redirects = [];
    const location = { hash: "", replace(url) { redirects.push(url); } };
    const context = vm.createContext({
        document: {
            querySelector(selector) { assert.ok(nodes.has(selector), `Unknown selector ${selector}`); return nodes.get(selector); },
            querySelectorAll(selector) { return selector === ".stepper-btn" ? steppers : []; },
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
        focus() { listeners.focus?.(); },
        step(target, delta) { steppers.find((button) => button.dataset.target === target && Number(button.dataset.delta) === delta).fire("click"); },
        action(action, id) { const target = { dataset: { action, id } }; nodes.get("#queue-rows").fire("click", { target: { closest() { return target; } } }); },
        go(hash) { location.hash = hash; listeners.hashchange(); },
        tag(name) { nodes.get("#tags").children.find((button) => button.textContent === name).fire("click"); },
        fire: (id, event = "click") => nodes.get(id).fire(event),
        reload: () => start({ saved: data.get(key) })
    };
}
// Seat edits stay local until the form is submitted, including across refresh events.
const seatStore = start({ cafeId: "annyoung" });
const seatCustomer = start({ sharedData: seatStore.data });
const savedSeats = seatStore.data.get(key);
seatStore.step("capacity", 1);
seatStore.step("available", -1);
assert.equal(Number(seatStore.get("#capacity").value), 25);
assert.equal(Number(seatStore.get("#available").value), 1);
assert.equal(seatStore.data.get(key), savedSeats);
assert.equal(Number(seatStore.get("#capacity-count").textContent), 24);
assert.equal(Number(seatStore.get("#available-count").textContent), 2);
seatStore.get("#available").value = "0"; seatStore.fire("#available", "input");
seatStore.step("available", 1);
assert.equal(Number(seatStore.get("#available").value), 1);
seatStore.get("#capacity").value = "30"; seatStore.fire("#capacity", "input");
seatStore.sync(); seatStore.focus(); seatStore.fire("#completed-tab"); seatStore.fire("#search", "input");
assert.equal(Number(seatStore.get("#capacity").value), 30);
assert.equal(Number(seatStore.get("#available").value), 1);
assert.equal(seatStore.data.get(key), savedSeats);
assert.equal(seatCustomer.demo.read().stores.annyoung.capacity, 24);
seatStore.get("#available").value = "31"; seatStore.fire("#available", "input");
seatStore.fire("#seat-form", "submit");
assert.equal(seatStore.data.get(key), savedSeats);
seatStore.get("#available").value = "0"; seatStore.fire("#available", "input");
seatStore.fire("#seat-form", "submit"); seatCustomer.sync();
assert.equal(seatCustomer.demo.read().stores.annyoung.capacity, 30);
assert.equal(seatCustomer.demo.read().stores.annyoung.available, 0);
assert.equal(Number(seatStore.get("#capacity-count").textContent), 30);
assert.equal(Number(seatStore.get("#available-count").textContent), 0);
seatCustomer.demo.setSeats("annyoung", 24, 2); seatStore.sync();
assert.equal(Number(seatStore.get("#capacity").value), 24);
assert.equal(Number(seatStore.get("#available").value), 2);
console.log("PASS: seat drafts, steppers from zero, refresh preservation, validation and submit-only synchronization.");

