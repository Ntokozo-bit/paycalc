"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM, VirtualConsole } = require("jsdom");
const root = path.resolve(__dirname, "..");
const read = name => fs.readFileSync(path.join(root, name), "utf8");
const scripts = ["holiday-pay.js", "day-choices.js", "calendar-date.js", "core.js", "direct-date-edit.js", "app.js"];
const errors = [];
function boot(seed = {}, coreSource, today = [2026, 9, 5, 12]) {
    const dom = new JSDOM(read("index.html"), {
        url: "http://localhost:8765", runScripts: "outside-only", pretendToBeVisual: true,
        virtualConsole: new VirtualConsole().on("jsdomError", error => errors.push(error))
    });
    const w = dom.window;
    const RealDate = w.Date;
    w.Date = class extends RealDate {
        constructor(...args) { super(...(args.length ? args : today)); }
        static now() { return new RealDate(...today).getTime(); }
    };
    const observers = [];
    const NativeObserver = w.MutationObserver;
    w.MutationObserver = class extends NativeObserver {
        constructor(callback) { super(callback); observers.push(this); }
    };
    const close = w.close.bind(w);
    w.close = () => { observers.forEach(observer => observer.disconnect()); close(); };
    w.alerts = [];
    w.alert = text => w.alerts.push(text);
    w.confirm = () => true;
    w.scrollTo = () => {};
    w.matchMedia = () => ({ matches: false, addEventListener() {} });
    for (const [key, value] of Object.entries(seed)) w.localStorage.setItem(key, JSON.stringify(value));
    for (const name of scripts) w.eval(name === "core.js" && coreSource ? coreSource : read(name));
    return dom;
}
const SETTINGS = "paycalc_settings_v2";
const ENTRIES = "paycalc_entries_v2";
const HISTORY = "paycalc_history_v1";
const settings = { hourly: 100, otThreshold: 9, defaultBreak: 60 };
const day = { id: "existing", dateISO: "2026-10-05", start: "08:00", end: "20:00", breakMin: 60, applyOvertime: true };

const snapshot = w => Object.fromEntries(Array.from({ length: w.localStorage.length }, (_, i) => {
    const key = w.localStorage.key(i);
    return [key, JSON.parse(w.localStorage.getItem(key))];
}));
const storedRows = w => [...JSON.parse(w.localStorage.getItem(ENTRIES) || "[]"),
    ...JSON.parse(w.localStorage.getItem(HISTORY) || "[]").flatMap(cycle => cycle.entries)];
const rowById = (w, id) => storedRows(w).find(row => row.id === id);
const rowByDate = (w, date) => storedRows(w).find(row => {
    const value = w.WorkPayDates.toDate(row.dateISO);
    const key = [value.getFullYear(), String(value.getMonth() + 1).padStart(2, "0"), String(value.getDate()).padStart(2, "0")].join("-");
    return key === date;
});
const text = (w, id) => w.document.getElementById(id).textContent;
const money = (w, id = "allTimeMoney") => Number(text(w, id).replace(/[^0-9.-]/g, ""));
const field = (w, id, value) => {
    const input = w.document.getElementById(id);
    if (typeof value === "boolean") input.checked = value;
    else input.value = value;
    input.dispatchEvent(new w.Event("change", { bubbles: true }));
};
const submit = (w, id) => w.document.getElementById(id).dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true }));
const edit = (w, date) => w.document.dispatchEvent(new w.CustomEvent("workpay:edit-date", { detail: { date } }));
const verify = (name, callback) => { callback(); console.log("PASS " + name); };
async function run() {
    require("./holiday-pay.test.js");
    require("./static-integrity.test.js");
    verify("calendar dates reject impossible dates and keep the first shift in its pay cycle", () => {
        const archived = { ...day, id: "closed-sunday", dateISO: "2026-12-13", start: "08:00", end: "16:00", breakMin: 0 };
        const first = { ...archived, id: "cycle-first-day", dateISO: "2026-12-21" };
        const cycle = { key: "2026-11-21_2026-12-20", startISO: "2026-11-21", endISO: "2026-12-20", entries: [archived] };
        const dom = boot({ [SETTINGS]: { ...settings, cycleStartDay: 21 }, [ENTRIES]: [first], [HISTORY]: [cycle] }, undefined, [2026, 11, 21, 12]);
        const w = dom.window;
        assert.equal(w.WorkPayDates.key("2024-02-29"), "2024-02-29");
        assert.equal(w.WorkPayDates.key("2026-02-29"), "");
        assert.equal(w.WorkPayDates.key("2026-04-31"), "");
        assert.equal(rowByDate(w, "2026-12-21").id, "cycle-first-day");
        const calendar = w.document.querySelector('#cycleCalendar [data-date="2026-12-21"]');
        assert.match(calendar.textContent, /800/);
        assert.equal(money(w), 2400);
        const persisted = snapshot(w);
        assert.equal(persisted[ENTRIES][0].dateISO, "2026-12-21");
        assert.equal(persisted[HISTORY][0].startISO, "2026-11-21");
        assert.equal(persisted[HISTORY][0].endISO, "2026-12-20");
        w.close();
    });
    verify("saved active and historical days survive startup and repeated reloads", () => {
        const history = [{ key: "old", startISO: "2026-08-21", endISO: "2026-09-20", entries: [{ ...day, id: "past", dateISO: "2026-09-01", overrides: { useGlobal: false, hourly: 70, otThreshold: 9, otMultiplier: 1.5 } }] }];
        let dom = boot({ [SETTINGS]: settings, [ENTRIES]: [day], [HISTORY]: history }, process.env.WORKPAY_TEST_CORE ? fs.readFileSync(process.env.WORKPAY_TEST_CORE, "utf8") : undefined);
        for (let i = 0; i < 3; i++) {
            const w = dom.window;
            assert.equal(rowById(w, "existing").start, "08:00");
            assert.equal(rowById(w, "past").overrides.hourly, 70);
            const saved = snapshot(w); w.close(); dom = boot(saved);
        }
        dom.window.close();
    });
    verify("normal pay and overtime hours are separated, including minutes", () => {
        const dom = boot({ [SETTINGS]: settings, [ENTRIES]: [day] }); const w = dom.window;
        assert.equal(money(w), 1200); // Nine normal hours and two overtime hours.
        assert.equal(text(w, "allTimeNormalHours"), "9.00h");
        assert.equal(text(w, "allTimeOvertimeHours"), "2.00h");
        edit(w, "2026-10-05"); field(w, "ed_end", "18:15"); submit(w, "editForm");
        assert.equal(money(w), 937.5); assert.equal(text(w, "allTimeOvertimeHours"), "0.25h");
        edit(w, "2026-10-05"); field(w, "ed_end", "18:00"); submit(w, "editForm");
        assert.equal(money(w), 900); assert.equal(text(w, "allTimeOvertimeHours"), "0.00h");
        w.close();
    });
    verify("zero-minute break is respected by Fast Entry", () => {
        const dom = boot({ [SETTINGS]: settings }); const w = dom.window;
        field(w, "qa_start", "08:00"); field(w, "qa_end", "18:00"); field(w, "qa_break", "0"); submit(w, "quickAddForm");
        assert.equal(rowByDate(w, "2026-10-05").breakMin, 0);
        assert.equal(text(w, "allTimeHours"), "10.00h"); assert.equal(money(w), 1050);
        w.close();
    });
    verify("Equal worked times require confirmation and Cancel preserves current and archived data", () => {
        const dom = boot({ [SETTINGS]: { ...settings, defaultBreak: 0, otThreshold: 8 },
            [ENTRIES]: [{ ...day, dateISO: "2026-08-06", id: "old" }] });
        const w = dom.window;
        let prompts = 0;
        w.confirm = message => { assert.match(message, /24-hour shift/); prompts++; return false; };
        const before = snapshot(w);
        field(w, "qa_start", "08:00"); field(w, "qa_end", "08:00"); submit(w, "quickAddForm");
        assert.equal(prompts, 1); assert.deepEqual(snapshot(w), before);
        for (const date of ["2026-10-05", "2026-08-06"]) {
            edit(w, date);
            field(w, "ed_start", "08:00"); field(w, "ed_end", "08:00"); submit(w, "editForm");
            assert.deepEqual(snapshot(w), before);
            assert.equal(w.document.getElementById("editSheet").getAttribute("aria-hidden"), "false");
        }
        assert.equal(prompts, 3);
        edit(w, "2026-10-05");
        field(w, "ed_start", "20:00"); field(w, "ed_end", "04:00"); submit(w, "editForm");
        assert.equal(prompts, 3); assert.equal(rowByDate(w, "2026-10-05").end, "04:00");
        edit(w, "2026-10-06"); field(w, "ed_start", "08:00"); field(w, "ed_end", "08:00");
        w.confirm = message => { assert.match(message, /24-hour shift/); return true; };
        submit(w, "editForm"); assert.equal(rowByDate(w, "2026-10-06").end, "08:00");
        w.close();
    });
    verify("holiday pay defaults to double all worked hours with no normal OT", () => {
        const dom = boot({ [SETTINGS]: settings }); const w = dom.window;
        assert.equal(money(w), 0);
        edit(w, "2026-09-24"); field(w, "ed_dayChoice", "times");
        field(w, "ed_start", "08:00"); field(w, "ed_end", "20:00"); field(w, "ed_break", "60"); submit(w, "editForm");
        assert.equal(money(w), 2200); assert.equal(text(w, "allTimeOvertimeHours"), "0.00h");
        assert.match(text(w, "entryList"), /2.00× every worked hour/);
        let saved = snapshot(w); w.close(); const reloaded = boot(saved);
        assert.equal(money(reloaded.window), 2200); reloaded.window.close();
    });
    verify("unworked holiday pay switch persists and holiday identity stays detected", () => {
        const dom = boot({ [SETTINGS]: settings }); const w = dom.window;
        edit(w, "2026-09-24"); field(w, "ed_dayChoice", "not-working"); submit(w, "editForm");
        assert.equal(money(w), 0); assert.equal(rowByDate(w, "2026-09-24").isHoliday, true);
        const saved = snapshot(w); w.close(); const reload = boot(saved); const next = reload.window;
        assert.equal(money(next), 0); edit(next, "2026-09-24");
        assert.equal(next.document.getElementById("ed_holidayPayEnabled").checked, false);
        field(next, "ed_dayChoice", "paid-holiday"); submit(next, "editForm"); assert.equal(money(next), 900);
        next.close();
    });
    verify("SA daily-wage mode can be selected in Settings", () => {
        const dom = boot({ [SETTINGS]: { ...settings, holidayPayMode: "daily-wage" } }); const w = dom.window;
        edit(w, "2026-09-24"); field(w, "ed_dayChoice", "times");
        field(w, "ed_start", "08:00"); field(w, "ed_end", "20:00"); field(w, "ed_break", "60"); submit(w, "editForm");
        assert.equal(money(w), 2000);
        w.document.getElementById("openSettingsBtn").click(); field(w, "s_holidayPayMode", "all-hours"); submit(w, "settingsForm");
        assert.equal(money(w), 2200); w.close();
    });
    verify("blank daily-wage overrides fall back to normal hours", () => {
        const dom = boot({ [SETTINGS]: settings, [ENTRIES]: [{ ...day, id: "blank-overrides", dateISO: "2026-09-24", isHoliday: true, holidayWorked: false, holidayWasOrdinaryWorkday: true, overrides: { useGlobal: false, hourly: null, otThreshold: null, ordinaryDailyHours: null } }] });
        assert.equal(money(dom.window), 900); dom.window.close();
    });
    verify("historical holiday editing saves preference and freezes the chosen formula", () => {
        const dom = boot({ [SETTINGS]: settings, [ENTRIES]: [{ ...day, id: "historic-holiday", dateISO: "2026-08-10", isHoliday: true, holidayWorked: true, holidayWasOrdinaryWorkday: true, holidayPayEnabled: true }] }); const w = dom.window;
        assert.equal(rowById(w, "historic-holiday").overrides.holidayPayMode, "all-hours");
        edit(w, "2026-08-10"); field(w, "ed_holidayWorked", false); field(w, "ed_dayChoice", "not-working"); submit(w, "editForm");
        assert.equal(rowById(w, "historic-holiday").holidayPayEnabled, false);
        const saved = snapshot(w); w.close(); const reload = boot(saved);
        assert.equal(rowById(reload.window, "historic-holiday").holidayPayEnabled, false); reload.window.close();
    });
    verify("unchanged-date archived edits stay in original cycle after either start-day change", () => {
        for (const [oldStart, newStart, date] of [[21, 24, "2026-12-19"], [24, 21, "2026-12-22"]]) {
            const fixture = { id: "archived", dateISO: date, start: "22:00", end: "06:00", breakMin: 0, applyOvertime: false };
            let dom = boot({ [SETTINGS]: { ...settings, hourly: 100, otThreshold: 8, cycleStartDay: oldStart },
                [ENTRIES]: [fixture] }, undefined, [2026, 11, 28, 12]);
            const w = dom.window;
            const before = snapshot(w)[HISTORY][0];
            assert.equal(before.entries[0].overrides.hourly, 100);
            w.document.getElementById("openSettingsBtn").click();
            field(w, "s_cycleStart", String(newStart)); field(w, "s_hourly", "150"); submit(w, "settingsForm");
            assert.equal(money(w), 800);
            assert.deepEqual(snapshot(w)[HISTORY][0], before);
            edit(w, date); submit(w, "editForm");
            let after = snapshot(w);
            assert.equal(after[ENTRIES].length, 0);
            assert.equal(after[HISTORY].length, 1);
            assert.equal(after[HISTORY][0].key, before.key);
            assert.equal(after[HISTORY][0].startISO, before.startISO);
            assert.equal(after[HISTORY][0].endISO, before.endISO);
            assert.equal(after[HISTORY][0].archivedAt, before.archivedAt);
            assert.equal(after[HISTORY][0].entries[0].id, fixture.id);
            assert.equal(money(w), 800);
            edit(w, date); field(w, "ed_end", "05:30");
            const saved = snapshot(w), originalSet = w.Storage.prototype.setItem;
            let once = true;
            w.Storage.prototype.setItem = function(key, value) {
                if (key === HISTORY && once) { once = false; throw new Error("Quota exceeded"); }
                return originalSet.call(this, key, value);
            };
            submit(w, "editForm");
            assert.deepEqual(snapshot(w), saved); assert.equal(money(w), 800);
            assert.equal(w.document.getElementById("editSheet").getAttribute("aria-hidden"), "false");
            w.Storage.prototype.setItem = originalSet;
            submit(w, "editForm");
            after = snapshot(w);
            assert.equal(after[HISTORY][0].key, before.key);
            assert.equal(after[HISTORY][0].entries[0].overrides.hourly, 100);
            assert.equal(after[HISTORY][0].entries[0].overrides.ordinaryDailyHours, 8);
            assert.equal(money(w), 750);
            w.close();
            dom = boot(after, undefined, [2026, 11, 28, 12]);
            assert.equal(money(dom.window), 750);
            assert.equal(snapshot(dom.window)[HISTORY][0].key, before.key);
            // Moving the date deliberately still uses the normal active/current-cycle route.
            edit(dom.window, date); field(dom.window, "ed_date", "2026-12-28"); submit(dom.window, "editForm");
            const moved = snapshot(dom.window);
            assert.equal(moved[ENTRIES].length, 1);
            assert.equal(moved[ENTRIES][0].id, fixture.id);
            assert.equal(moved[ENTRIES][0].dateISO, "2026-12-28");
            assert.equal(moved[HISTORY][0].entries.length, 0);
            assert.equal(money(dom.window), 750); dom.window.close();
        }
    });
    async function verifyHistoricalNormalDay() {
        const date = "2026-12-19", fixture = { id: "archived-normal", dateISO: date, start: "22:00", end: "06:00", breakMin: 0, applyOvertime: false };
        const template = Array.from({ length: 7 }, () => ({ start: "08:00", end: "16:00" }));
        const dom = boot({ [SETTINGS]: { ...settings, hourly: 100, otThreshold: 8, defaultBreak: 0, cycleStartDay: 21, weekTemplate: template },
            [ENTRIES]: [fixture] }, undefined, [2026, 11, 28, 12]), w = dom.window;
        const original = snapshot(w)[HISTORY][0];
        w.document.getElementById("openSettingsBtn").click(); field(w, "s_cycleStart", "24"); field(w, "s_hourly", "150"); submit(w, "settingsForm");
        edit(w, date); w.document.getElementById("ed_normalDay").click();
        await new Promise(resolve => setTimeout(resolve, 500));
        const saved = snapshot(w);
        assert.equal(saved[ENTRIES].length, 0);
        assert.equal(saved[HISTORY][0].key, original.key);
        assert.equal(saved[HISTORY][0].entries[0].start, "08:00");
        assert.equal(saved[HISTORY][0].entries[0].overrides.useGlobal, false);
        assert.equal(saved[HISTORY][0].entries[0].overrides.hourly, 150);
        assert.equal(money(w), 1200); // Explicit normal-day shortcut selects current global rate then freezes it.
        edit(w, date);
        assert.equal(w.document.getElementById("ed_normalDay").getAttribute("aria-pressed"), "true");
        w.document.getElementById("ed_normalDay").click();
        const restored = snapshot(w);
        assert.deepEqual(restored[HISTORY][0].entries, original.entries);
        assert.equal(restored[HISTORY][0].key, original.key);
        assert.equal(money(w), 800);
        w.close(); console.log("PASS archived Normal Day stays in original cycle and cancel restores frozen shift");
    }
    await verifyHistoricalNormalDay();
    verify("failed edit keeps stored data, totals and editor intact", () => {
        const dom = boot({ [SETTINGS]: settings, [ENTRIES]: [day] }); const w = dom.window;
        edit(w, "2026-10-05"); field(w, "ed_end", "21:00");
        const previous = snapshot(w); const originalSet = w.Storage.prototype.setItem;
        let once = true;
        w.Storage.prototype.setItem = function(key, value) {
            if (key === ENTRIES && once) { once = false; throw new Error("Quota exceeded"); }
            return originalSet.call(this, key, value);
        };
        submit(w, "editForm"); assert.deepEqual(snapshot(w), previous);
        assert.equal(money(w), 1200); assert.equal(w.document.getElementById("editSheet").getAttribute("aria-hidden"), "false");
        assert.equal(w.alerts.length, 1); w.Storage.prototype.setItem = originalSet;
        submit(w, "editForm"); assert.equal(rowById(w, "existing").end, "21:00"); assert.equal(money(w), 1350);
        w.close();
    });
    verify("viewing any month creates no holiday entries or money", () => {
        const dom = boot({ [SETTINGS]: settings }); const w = dom.window;
        for (const month of ["2026-10", "2026-12", "2027-01"]) {
            field(w, "monthPicker", month);
            assert.equal(storedRows(w).length, 0); assert.equal(money(w), 0);
        }
        edit(w, "2026-12-25"); assert.equal(w.document.getElementById("ed_dayChoice").value, "not-working");
        assert.equal(storedRows(w).length, 0); w.close();
    });
    verify("Not working covers ordinary dates, Sundays and holidays after a contract ends", () => {
        const dom = boot({ [SETTINGS]: settings, [ENTRIES]: [day] }); const w = dom.window;
        for (const date of ["2026-10-05", "2026-10-04", "2026-12-25", "2027-01-01"]) {
            edit(w, date); field(w, "ed_dayChoice", "not-working"); submit(w, "editForm");
            assert.equal(rowByDate(w, date).notWorking, true);
            assert.equal(rowByDate(w, date).start, ""); assert.equal(money(w), 0);
        }
        const saved = snapshot(w); w.close(); const reload = boot(saved);
        assert.equal(money(reload.window), 0); edit(reload.window, "2027-01-01");
        assert.equal(reload.window.document.getElementById("ed_dayChoice").value, "not-working");
        reload.window.close();
    });
    verify("historical ordinary day can be marked Not working and survive reload", () => {
        const dom = boot({ [SETTINGS]: settings, [ENTRIES]: [{ ...day, id: "old-work", dateISO: "2026-09-01" }] }); const w = dom.window;
        edit(w, "2026-09-01"); field(w, "ed_dayChoice", "not-working"); submit(w, "editForm");
        assert.equal(rowById(w, "old-work").notWorking, true); assert.equal(money(w), 0);
        const saved = snapshot(w); w.close(); const reload = boot(saved);
        assert.equal(money(reload.window), 0); assert.equal(rowById(reload.window, "old-work").dayChoice, "not-working"); reload.window.close();
    });
    verify("normal shift and actual worked times can replace an unpaid holiday", () => {
        const dom = boot({ [SETTINGS]: settings }); const w = dom.window;
        edit(w, "2026-09-24"); field(w, "ed_dayChoice", "not-working"); submit(w, "editForm");
        edit(w, "2026-09-24"); field(w, "ed_dayChoice", "normal"); submit(w, "editForm");
        assert.equal(rowByDate(w, "2026-09-24").holidayWorked, true);
        assert.equal(rowByDate(w, "2026-09-24").start, "08:00");
        assert.equal(money(w), 1800); // Eight worked hours, with a nine-hour daily minimum.
        edit(w, "2026-09-24"); field(w, "ed_dayChoice", "times");
        field(w, "ed_end", "20:15"); submit(w, "editForm");
        assert.equal(money(w), 2250); assert.equal(text(w, "allTimeOvertimeHours"), "0.00h"); w.close();
    });
    verify("normal day shortcut in both forms uses the template without overtime", () => {
        const dom = boot({ [SETTINGS]: settings }); const w = dom.window;
        field(w, "qa_dayChoice", "normal"); submit(w, "quickAddForm"); assert.equal(money(w), 800);
        assert.equal(rowByDate(w, "2026-10-05").applyOvertime, false);
        edit(w, "2026-10-06"); field(w, "ed_dayChoice", "normal"); submit(w, "editForm");
        assert.equal(money(w), 1600); assert.equal(text(w, "allTimeOvertimeHours"), "0.00h"); w.close();
    });
    verify("Fast Entry can manually add an unpaid or paid holiday", () => {
        const dom = boot({ [SETTINGS]: settings }); const w = dom.window;
        field(w, "qa_editDate", true); field(w, "qa_date", "2026-12-25");
        field(w, "qa_dayChoice", "not-working"); submit(w, "quickAddForm"); assert.equal(money(w), 0);
        field(w, "qa_date", "2026-12-25"); field(w, "qa_dayChoice", "paid-holiday"); submit(w, "quickAddForm");
        assert.equal(money(w), 900); assert.equal(rowByDate(w, "2026-12-25").holidayWorked, false); w.close();
    });
    verify("Auto-Fill skips holidays and preserves manual unpaid choices", () => {
        const dom = boot({ [SETTINGS]: settings }); const w = dom.window;
        edit(w, "2026-10-05"); field(w, "ed_dayChoice", "not-working"); submit(w, "editForm");
        w.document.getElementById("autoFillCycleBtn").click();
        assert.equal(rowByDate(w, "2026-09-24"), undefined);
        assert.equal(rowByDate(w, "2026-10-05").notWorking, true);
        assert.ok(rowByDate(w, "2026-10-02").start);
        assert.equal(rowByDate(w, "2026-10-06"), undefined); w.close();
    });
    verify("Previously saved incomplete Sunday is flagged without changing totals or paid days off", () => {
        const day = { dateISO: "2026-12-06", start: "07:00", end: "", breakMin: 0 };
        const kept = { ...day, id: "incomplete" };
        const paid = { ...day, id: "paid", dateISO: "2026-12-13", start: "", paidOff: true };
        const short = { ...day, id: "short", dateISO: "2026-12-20", end: "09:00" };
        const dom = boot({ [SETTINGS]: { ...settings, otThreshold: 8 }, [ENTRIES]: [kept, paid, short] }, undefined, [2026, 11, 18, 12]);
        const w = dom.window;
        assert.equal(money(w, "cycleTotal"), 2400);
        assert.match(text(w, "cycleReviewNotice"), /Review 1 saved shift/);
        const notices = [...w.document.querySelectorAll("#entryList .entry-review:not([hidden])")];
        assert.equal(notices.length, 1);
        assert.match(notices[0].textContent, /Missing end time/);
        assert.deepEqual(JSON.parse(w.localStorage.getItem(ENTRIES)), [kept, paid, short]);
        w.close();
    });
    verify("overnight review warns only when special-day pay could differ, without changing records", () => {
        const cases = [
            ["2026-12-24", "22:00", "06:00", 60, true, 700],
            ["2026-12-24", "18:00", "01:00", 0, false, 700],
            ["2026-12-24", "20:10", "04:10", 30, true, 750],
            ["2026-12-29", "22:00", "06:00", 0, false, 800],
            ["2027-01-02", "20:00", "04:00", 0, true, 800],
            ["2027-01-03", "20:00", "04:00", 0, false, 1600],
            ["2027-01-03", "22:00", "06:00", 0, true, 1600],
            ["2027-01-02", "20:00", "00:00", 0, false, 400],
            ["2026-12-24", "22:00", "06:00", 480, false, 0],
            ["2026-12-25", "22:00", "06:00", 0, true, 1600],
            ["2026-12-26", "22:00", "06:00", 0, true, 1600],
        ];
        for (const [dateISO, start, end, breakMin, expected, amount] of cases) {
            const holiday = dateISO === "2026-12-25" || dateISO === "2026-12-26";
            const row = { id: "test-overnight", dateISO, start, end, breakMin,
                isHoliday: holiday, holidayWorked: holiday, holidayWasOrdinaryWorkday: true };
            const seed = { [SETTINGS]: { ...settings, otThreshold: 8, cycleStartDay: 21,
                sundayMultiplier: 2, holidayMultiplier: 2, holidayPayMode: "all-hours" }, [ENTRIES]: [row] };
            const dom = boot(seed, undefined, [2027, 0, 4, 12]);
            const w = dom.window;
            const notice = w.document.querySelector("#entryList .entry-review");
            assert.equal(!notice.hidden, expected, dateISO + " " + start + " " + end);
            assert.equal(!w.document.getElementById("cycleReviewNotice").hidden, expected);
            assert.equal(money(w), amount, dateISO + " " + start + " " + end);
            assert.deepEqual(JSON.parse(w.localStorage.getItem(ENTRIES)), [row]);
            const saved = snapshot(w);
            w.close();
            const reload = boot(saved, undefined, [2027, 0, 4, 12]);
            assert.equal(!reload.window.document.querySelector("#entryList .entry-review").hidden, expected);
            assert.equal(money(reload.window), amount);
            reload.window.close();
        }
    });
    verify("overnight review respects manual holidays and excludes unpaid or leave rows", () => {
        const rows = [
            { id: "marker-cross", dateISO: "2026-11-03", start: "22:00", end: "06:00", breakMin: 0 },
            { id: "manual-cross", dateISO: "2026-11-10", start: "22:00", end: "06:00", breakMin: 0 },
            { id: "manual-holiday", dateISO: "2026-11-11", isHoliday: true, holidayWorked: false, notWorking: true },
            { id: "unpaid", dateISO: "2026-11-07", notWorking: true, start: "22:00", end: "06:00" },
            { id: "leave", dateISO: "2026-11-14", paidOff: true, start: "22:00", end: "06:00" },
            { id: "missing", dateISO: "2026-11-15", start: "22:00", end: "" }
        ];
        const dom = boot({ [SETTINGS]: { ...settings, otThreshold: 8, cycleStartDay: 21 }, [ENTRIES]: rows }, undefined, [2026, 10, 16, 12]);
        const w = dom.window;
        assert.match(text(w, "cycleReviewNotice"), /Review 3 saved shifts with missing times or overnight special-day pay/);
        assert.equal(w.document.querySelectorAll("#entryList .entry-review:not([hidden])").length, 3);
        assert.equal(rowByDate(w, "2026-11-04"), undefined);
        assert.deepEqual(JSON.parse(w.localStorage.getItem(ENTRIES)), rows);
        const saved = snapshot(w), amount = money(w);
        w.close();
        const archived = boot(saved, undefined, [2026, 10, 22, 12]);
        assert.equal(money(archived.window), amount);
        archived.window.document.getElementById("prevMonthBtn").click();
        assert.match(text(archived.window, "cycleReviewNotice"), /Review 3 saved shifts/);
        assert.equal(rowByDate(archived.window, "2026-11-04"), undefined);
        archived.window.close();
    });
    verify("CSV exports the same review warnings for active and archived shifts without changing stored data", () => {
        const row = (date, start = "22:00", end = "06:00", extra = {}) =>
            ({ id: date, dateISO: date, start, end, breakMin: 0, ...extra });
        const rows = [row("2026-12-24"), row("2026-12-29"), row("2026-12-30", "07:00", ""),
            row("2027-01-02", "22:00", "06:00", { paidOff: true }), row("2027-01-03", "", "", { notWorking: true })];
        const archive = { key: "2026-11-21_2026-12-20", startISO: "2026-11-21", endISO: "2026-12-20",
            entries: [row("2026-12-19"), row("2026-12-15", "", "16:00"),
                row("2026-12-16", "", "", { isHoliday: true, holidayWorked: false })] };
        const dom = boot({ [SETTINGS]: { ...settings, otThreshold: 8, cycleStartDay: 21 },
            [ENTRIES]: rows, [HISTORY]: [archive] }, undefined, [2027, 0, 4, 12]);
        const w = dom.window, before = snapshot(w), amount = money(w);
        let exported, filename;
        w.Blob = class { constructor(parts) { exported = parts.join(""); } };
        w.URL.createObjectURL = () => "blob:synthetic";
        w.URL.revokeObjectURL = () => {};
        w.HTMLAnchorElement.prototype.click = function() { filename = this.download; };
        w.document.getElementById("fabExport").click();
        assert.equal(filename, "workpay-timesheet.csv");
        const csv = exported.split("\n").map(line => line.slice(1, -1).split('","'));
        assert.deepEqual(csv[0].slice(-4), ["SpecialType", "DayPay", "Review", "Archived Cycle"]);
        assert.equal(csv.length, 9);
        assert.ok(csv.every(line => line.length === 20));
        const byDate = Object.fromEntries(csv.slice(1).map(line => [line[1], line[18]]));
        assert.match(byDate["2026-12-19"], /Overnight shift/);
        assert.match(byDate["2026-12-24"], /Overnight shift/);
        assert.equal(byDate["2026-12-15"], "Missing start time");
        assert.equal(byDate["2026-12-30"], "Missing end time");
        for (const date of ["2026-12-29", "2027-01-02", "2027-01-03", "2026-12-16"]) assert.equal(byDate[date], "");
        assert.deepEqual(snapshot(w), before);
        assert.equal(money(w), amount);
        w.close();
    });
    verify("day and night markers classify clock intervals only, without changing stored records or pay", () => {
        const r = (date, start, end, more = {}) => ({ id: date, dateISO: date, start, end, breakMin: 0, applyOvertime: false, ...more });
        const sample = [
            [r("2026-12-21", "06:00", "18:00"), "day"],
            [r("2026-12-22", "18:00", "06:00"), "night"],
            [r("2026-12-23", "07:00", "19:00"), "day"],
            [r("2026-12-24", "22:00", "06:00"), "night"],
            [r("2026-12-25", "18:00", "06:00", { isHoliday: true, holidayWorked: true }), "night"],
            [r("2026-12-26", "", "", { isHoliday: true, holidayWorked: false }), ""],
            [r("2026-12-27", "06:00", "18:00"), "day"],
            [r("2026-12-28", "12:00", "00:00"), "mixed"],
            [r("2026-12-29", "07:00", ""), ""],
            [r("2026-12-30", "18:00", "06:00", { paidOff: true }), ""],
            [r("2026-12-31", "18:00", "06:00", { notWorking: true }), ""],
            [r("2027-01-02", "00:00", "06:00"), "night"],
            [r("2027-01-03", "18:00", "23:00"), "night"],
            [r("2027-01-04", "17:00", "05:00"), "night"],
            [r("2027-01-05", "08:00", "08:00"), "mixed"],
            [r("2027-01-06", "18:00", "19:00", { breakMin: 60 }), ""]
        ];
        const rows = sample.map(([row]) => row);
        const old = r("2026-12-15", "18:00", "06:00");
        const archive = { key: "2026-11-21_2026-12-20", startISO: "2026-11-21", endISO: "2026-12-20", entries: [old] };
        const dom = boot({ [SETTINGS]: { ...settings, hourly: 100, otThreshold: 8, cycleStartDay: 21 },
            [ENTRIES]: rows, [HISTORY]: [archive] }, undefined, [2027, 0, 6, 12]), w = dom.window;
        const before = snapshot(w), amount = money(w);
        for (const [row, kind] of sample) {
            const button = w.document.querySelector('#cycleCalendar [data-date="' + row.dateISO + '"]');
            assert.equal(button.querySelectorAll(".shift-mark").length, kind ? 1 : 0, row.dateISO);
            if (kind) {
                assert.ok(button.classList.contains("shift-" + kind), row.dateISO);
                assert.match(button.getAttribute("aria-label"), new RegExp(kind + " shift", "i"));
            }
        }
        assert.ok(w.document.querySelector('#cycleCalendar [data-date="2026-12-25"]').classList.contains("is-holiday"));
        assert.ok(w.document.querySelector('#cycleCalendar [data-date="2026-12-27"]').classList.contains("is-sunday"));
        assert.deepEqual(snapshot(w), before); assert.equal(money(w), amount);
        field(w, "monthPicker", "2026-12");
        assert.ok(w.document.querySelector('#cycleCalendar [data-date="2026-12-15"]').classList.contains("shift-night"));
        field(w, "monthPicker", "2027-01");
        edit(w, "2026-12-21"); field(w, "ed_start", "18:00"); field(w, "ed_end", "06:00"); submit(w, "editForm");
        assert.ok(w.document.querySelector('#cycleCalendar [data-date="2026-12-21"]').classList.contains("shift-night"));
        assert.equal(money(w), amount);
        const saved = snapshot(w); w.close();
        const reload = boot(saved, undefined, [2027, 0, 6, 12]);
        assert.ok(reload.window.document.querySelector('#cycleCalendar [data-date="2026-12-21"]').classList.contains("shift-night"));
        assert.deepEqual(snapshot(reload.window), saved); assert.equal(money(reload.window), amount);
        reload.window.close();
    });
    verify("reporting separates archived periods from current calendar grouping without changing totals", () => {
        for (const [oldStart, newStart, date, viewedMonth, expectedCycle] of [
            [21, 24, "2026-12-19", "2026-12", 800], [24, 21, "2026-12-22", "2027-01", 2000]
        ]) {
            const fixture = date => ({ id: date, dateISO: date, start: "08:00", end: "16:00", breakMin: 0, applyOvertime: false });
            const dom = boot({ [SETTINGS]: { ...settings, hourly: 100, otThreshold: 8, cycleStartDay: oldStart },
                [ENTRIES]: [fixture(date), fixture("2026-12-28")] }, undefined, [2026, 11, 30, 12]), w = dom.window;
            const before = snapshot(w)[HISTORY][0], notice = w.document.getElementById("cycleArchiveNotice");
            assert.equal(notice.hidden, true);
            function csv() {
                let exported;
                w.Blob = class { constructor(parts) { exported = parts.join(""); } };
                w.URL.createObjectURL = () => "blob:synthetic";
                w.URL.revokeObjectURL = () => {};
                w.HTMLAnchorElement.prototype.click = function() {};
                w.document.getElementById("fabExport").click();
                return exported.split("\n").map(line => line.slice(1, -1).split('","'));
            }
            const originalCsv = csv();
            const originalRow = originalCsv.find(row => row[1] === date);
            assert.equal(originalRow[0], originalRow[19]);
            w.document.getElementById("openSettingsBtn").click(); field(w, "s_cycleStart", String(newStart));
            field(w, "s_hourly", "150"); submit(w, "settingsForm"); field(w, "monthPicker", viewedMonth);
            assert.equal(money(w), 2000); assert.equal(money(w, "cycleTotal"), expectedCycle);
            const saved = snapshot(w);
            assert.deepEqual(saved[HISTORY][0], before);
            assert.equal(notice.hidden, false);
            assert.match(notice.textContent, /1 archived entry/);
            assert.match(notice.textContent, /800/);
            assert.equal(w.document.querySelectorAll("#entryList .entry-archive:not([hidden])").length, 1);
            const rows = csv(), archived = rows.find(row => row[1] === date), active = rows.find(row => row[1] === "2026-12-28");
            assert.equal(rows.length, 3);
            assert.equal(rows[0][19], "Archived Cycle");
            assert.equal(archived[0], text(w, "cycleTitle")); assert.notEqual(archived[0], archived[19]);
            assert.equal(archived[19], originalRow[19]); assert.equal(archived[17], "800.00");
            assert.equal(active[19], ""); assert.equal(active[17], "1200.00");
            assert.deepEqual(snapshot(w), saved);
            w.document.getElementById("openSettingsBtn").click(); field(w, "s_cycleStart", String(oldStart)); submit(w, "settingsForm");
            field(w, "monthPicker", "2026-12"); assert.equal(notice.hidden, true);
            assert.equal(w.document.querySelectorAll("#entryList .entry-archive:not([hidden])").length, 0);
            assert.equal(csv().find(row => row[1] === date)[0], originalRow[19]);
            assert.equal(money(w), 2000); w.close();
        }
    });
    verify("Auto-Fill respects a past cutoff and recovers after a template correction", () => {
        const template = Array.from({ length: 7 }, (_, i) =>
            i === 5 ? { start: "07:00", end: "" }
                : i >= 1 && i <= 4 ? { start: "08:00", end: "16:00" } : { start: "", end: "" });
        const config = { ...settings, otThreshold: 8, defaultBreak: 0, cycleStartDay: 21, weekTemplate: template };
        const noPay = { id: "day-off", dateISO: "2026-12-09", notWorking: true, dayChoice: "not-working" };
        const dom = boot({ [SETTINGS]: config, [ENTRIES]: [noPay] }, undefined, [2026, 11, 18, 12]);
        const w = dom.window;
        const fill = () => w.document.getElementById("autoFillCycleBtn").click();
        let confirmations = [];
        w.confirm = text => { confirmations.push(text); return true; };
        field(w, "autoFillThrough", "2026-12-11");
        w.document.getElementById("autoFillThrough").dispatchEvent(new w.Event("input"));
        const dates = w.document.getElementById("autoFillDatesDisclosure");
        assert.equal(dates.open, true);
        assert.equal(dates.hidden, false);
        assert.match(text(w, "autoFillDates"), /\b(?:8 Dec|Dec 8)\b/);
        assert.doesNotMatch(text(w, "autoFillDates"), /\b(?:9 Dec|Dec 9|14 Dec|Dec 14)\b/);
        fill();
        assert.match(confirmations[0], /Skipped Friday/);
        assert.equal(rowByDate(w, "2026-12-09").notWorking, true);
        assert.equal(rowByDate(w, "2026-12-11"), undefined);
        assert.equal(rowByDate(w, "2026-12-14"), undefined);
        w.document.getElementById("openSettingsBtn").click();
        field(w, "w5_end", "15:00"); submit(w, "settingsForm");
        field(w, "autoFillThrough", "2026-12-11"); fill();
        assert.equal(rowByDate(w, "2026-12-11").end, "15:00");
        assert.equal(rowByDate(w, "2026-12-14"), undefined);
        fill();
        assert.equal(confirmations.length, 2);
        field(w, "autoFillThrough", "2026-12-19"); fill();
        assert.match(text(w, "autoFillPreview"), /no later than today/);
        assert.equal(dates.hidden, true);
        assert.equal(confirmations.length, 2);
        w.close();
    });
    verify("special election holiday is informational and pay changes only after editing", () => {
        const date = "2026-11-04";
        const today = [2026, 10, 5, 12];
        const template = Array.from({ length: 7 }, (_, index) =>
            index === 3 ? { start: "08:00", end: "16:00" } : { start: "", end: "" });
        const config = { ...settings, otThreshold: 8, defaultBreak: 0, weekTemplate: template };
        const dom = boot({ [SETTINGS]: config }, undefined, today);
        const w = dom.window;
        const cell = d => w.document.querySelector(`#cycleCalendar [data-date="${d}"]`);
        assert.match(cell(date).getAttribute("aria-label"), /election public holiday/);
        assert.equal(cell(date).classList.contains("is-holiday"), true);
        assert.equal(storedRows(w).length, 0);
        assert.equal(money(w), 0);
        w.document.getElementById("autoFillCycleBtn").click();
        assert.equal(rowByDate(w, date), undefined);
        assert.ok(rowByDate(w, "2026-10-28").start);
        assert.equal(rowByDate(w, "2026-11-11"), undefined);
        cell(date).click();
        assert.equal(w.document.getElementById("ed_date").value, date);
        assert.equal(w.document.getElementById("ed_holiday").checked, false);
        assert.equal(w.document.getElementById("ed_holiday").disabled, false);
        field(w, "ed_holiday", true); field(w, "ed_holidayWorked", true);
        field(w, "ed_dayChoice", "times"); field(w, "ed_start", "08:00"); field(w, "ed_end", "16:00");
        const before = money(w);
        submit(w, "editForm");
        assert.equal(rowByDate(w, date).isHoliday, true);
        assert.equal(money(w) - before, 1600);
        field(w, "monthPicker", "2027-11");
        assert.equal(cell("2027-11-04").classList.contains("is-holiday"), false);
        w.close();
    });
    verify("special holiday marker preserves active and archived pay on reload", () => {
        const oldCore = process.env.WORKPAY_BASELINE_CORE;
        const date = "2026-11-04";
        for (const today of [[2026, 10, 5, 12], [2026, 10, 25, 12]]) {
            for (const row of [
                { ...day, id: "unchanged", dateISO: date, start: "08:00", end: "16:00" },
                { ...day, id: "unchanged", dateISO: date, start: "", end: "", paidOff: true }
            ]) {
                const base = boot({ [SETTINGS]: settings, [ENTRIES]: [row] },
                    oldCore ? fs.readFileSync(oldCore, "utf8") : undefined, today);
                const saved = snapshot(base.window);
                const expected = money(base.window);
                assert.ok(expected > 0);
                base.window.close();
                const updated = boot(saved, undefined, today);
                assert.deepEqual(snapshot(updated.window), saved);
                assert.equal(money(updated.window), expected);
                assert.equal(!!rowById(updated.window, "unchanged").isHoliday, false);
                updated.window.close();
            }
        }
    });
    verify("paid off day uses Normal Paid Hours without overtime or a Sunday premium", () => {
        const template = Array.from({ length: 7 }, () => ({ start: "08:00", end: "20:00" }));
        const dom = boot({ [SETTINGS]: { ...settings, weekTemplate: template } }); const w = dom.window;
        edit(w, "2026-10-04"); field(w, "ed_dayChoice", "paid-off"); submit(w, "editForm");
        assert.equal(money(w), 900);
        assert.match(text(w, "entryList"), /Paid off base day \(9\.00h\)/);
        assert.equal(text(w, "allTimeHours"), "0.00h");
        assert.equal(text(w, "allTimeOvertimeHours"), "0.00h");
        w.close();
    });
    verify("ordinary overtime can be toggled and zero extra time adds no OT", () => {
        const dom = boot({ [SETTINGS]: settings, [ENTRIES]: [day] }); const w = dom.window;
        edit(w, "2026-10-05"); field(w, "ed_applyOt", false); submit(w, "editForm");
        assert.equal(money(w), 1100); assert.equal(text(w, "allTimeOvertimeHours"), "0.00h");
        edit(w, "2026-10-05"); field(w, "ed_dayChoice", "times"); field(w, "ed_end", "18:00"); submit(w, "editForm");
        assert.equal(money(w), 900); assert.equal(text(w, "allTimeOvertimeHours"), "0.00h"); w.close();
    });
    verify("stale Fast Entry refuses newer active or archive data and preserves the form", () => {
        for (const key of [ENTRIES, HISTORY]) {
            const dom = boot({ [SETTINGS]: settings }); const w = dom.window;
            const external = { ...day, id: "other-window", dateISO: key === HISTORY ? "2026-09-01" : "2026-10-06" };
            const value = key === ENTRIES ? [external] : [{ key: "old", startISO: "2026-08-21", endISO: "2026-09-20", entries: [external] }];
            field(w, "qa_start", "08:00"); field(w, "qa_end", "16:00"); field(w, "qa_break", "0");
            w.localStorage.setItem(key, JSON.stringify(value));
            const before = snapshot(w);
            submit(w, "quickAddForm");
            assert.deepEqual(snapshot(w), before);
            assert.equal(w.document.getElementById("qa_start").value, "08:00");
            assert.equal(w.document.getElementById("qa_end").value, "16:00");
            assert.match(w.alerts.at(-1), /another window/);
            assert.equal(w.document.getElementById("storageChangedNotice").hidden, false);
            w.document.getElementById("fabExport").click();
            assert.match(w.alerts.at(-1), /another window/);
            w.close();
        }
    });
    verify("stale edit and settings forms cannot modify newer records or settings", () => {
        for (const isHistory of [false, true]) {
            const old = { ...day, dateISO: isHistory ? "2026-09-01" : "2026-10-05" };
            const key = isHistory ? HISTORY : ENTRIES;
            const cycle = row => ({ key: "old", startISO: "2026-08-21", endISO: "2026-09-20", entries: [row] });
            const dom = boot({ [SETTINGS]: settings, [key]: isHistory ? [cycle(old)] : [old] }); const w = dom.window;
            edit(w, old.dateISO); field(w, "ed_end", "16:00");
            const newer = { ...rowById(w, old.id), end: "17:00" };
            w.localStorage.setItem(key, JSON.stringify(isHistory ? [cycle(newer)] : [newer]));
            const before = snapshot(w);
            submit(w, "editForm"); assert.deepEqual(snapshot(w), before);
            assert.equal(w.document.getElementById("editSheet").getAttribute("aria-hidden"), "false");
            assert.equal(w.document.getElementById("ed_end").value, "16:00");
            assert.match(w.alerts.at(-1), /another window/);
            w.document.getElementById("ed_normalDay").click(); assert.deepEqual(snapshot(w), before);
            w.close();
        }
        const dom = boot({ [SETTINGS]: settings }); const w = dom.window;
        w.document.getElementById("openSettingsBtn").click(); field(w, "s_hourly", "150");
        w.localStorage.setItem(SETTINGS, JSON.stringify({ ...snapshot(w)[SETTINGS], hourly: 200 }));
        const before = snapshot(w);
        submit(w, "settingsForm"); assert.deepEqual(snapshot(w), before);
        assert.equal(w.document.getElementById("settingsSheet").getAttribute("aria-hidden"), "false");
        assert.equal(w.document.getElementById("s_hourly").value, "150");
        w.document.getElementById("autoFillCycleBtn").click(); assert.deepEqual(snapshot(w), before);
        assert.match(w.alerts.at(-1), /another window/);
        w.close();
    });
    verify("a newer save during confirmation blocks deletion, Auto-Fill and implicit archiving", () => {
        const fixture = { ...day, dateISO: "2026-12-19" };
        const today = [2026, 11, 20, 12];
        for (const operation of ["remove", "auto-fill", "archive"]) {
            const dom = boot({ [SETTINGS]: { ...settings, weekTemplate: Array.from({ length: 7 }, () => ({ start: "08:00", end: "16:00" })) }, [ENTRIES]: [fixture] }, undefined, today);
            const w = dom.window;
            let serverSnapshot;
            const change = () => {
                w.localStorage.setItem(ENTRIES, JSON.stringify([...storedRows(w), { ...fixture, id: "newer", dateISO: "2026-12-20" }]));
                serverSnapshot = snapshot(w);
                return true;
            };
            w.confirm = change;
            if (operation === "remove") {
                w.document.querySelector("#entryList .remove").click();
            } else if (operation === "auto-fill") {
                w.document.getElementById("openSettingsBtn").click();
                w.document.getElementById("autoFillCycleBtn").click();
            } else {
                change();
                const PriorDate = w.Date;
                w.Date = class extends PriorDate {
                    constructor(...args) { super(...(args.length ? args : [2026, 11, 21, 12])); }
                    static now() { return new PriorDate(2026, 11, 21, 12).getTime(); }
                };
                w.document.getElementById("calendarTodayBtn").click();
            }
            assert.ok(serverSnapshot, operation);
            assert.deepEqual(snapshot(w), serverSnapshot, operation);
            assert.equal(w.document.getElementById("storageChangedNotice").hidden, false);
            w.close();
        }
    });
    // The shortcut deliberately waits before submitting. Recheck after that delay.
    {
        const dom = boot({ [SETTINGS]: settings }); const w = dom.window;
        edit(w, "2026-10-05"); w.document.getElementById("ed_normalDay").click();
        w.localStorage.setItem(ENTRIES, JSON.stringify([{ ...day, id: "another-tab", dateISO: "2026-10-06" }]));
        const before = snapshot(w);
        await new Promise(resolve => setTimeout(resolve, 500));
        assert.deepEqual(snapshot(w), before);
        assert.equal(w.document.getElementById("editSheet").getAttribute("aria-hidden"), "false");
        assert.match(w.alerts.at(-1), /another window/);
        w.close(); console.log("PASS delayed Normal Day does not replace newer window data");
    }
    const dom = boot({ [SETTINGS]: settings }); const w = dom.window;
    edit(w, "2026-10-05"); w.document.getElementById("ed_normalDay").click();
    await new Promise(resolve => setTimeout(resolve, 500));
    assert.equal(rowByDate(w, "2026-10-05").applyOvertime, false);
    assert.equal(text(w, "allTimeOvertimeHours"), "0.00h"); assert.equal(money(w), 800);
    edit(w, "2026-10-05"); w.document.getElementById("ed_normalDay").click();
    assert.equal(rowByDate(w, "2026-10-05"), undefined); assert.equal(money(w), 0);
    w.close(); console.log("PASS Save Normal Day and cancel retain normal pay without OT");
    await require("./service-worker.test.js")();
    assert.deepEqual(errors, []);
    console.log("All integration tests passed");
}
run().catch(error => { console.error(error); process.exitCode = 1; });
