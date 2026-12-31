/* WorkPay Calculator
   - Pay-cycle calendar with tap-to-add/edit workflow
   - Completed cycle history stored separately
   - South African public holiday detection
   - Per-day overtime and rate overrides
*/
(function () {
    "use strict";

    const { calculatePublicHolidayPay } = window.WorkPayRules;
    const { parseKey: parseInputDate, toDate, key: ymd } = window.WorkPayDates;

    const STORE = {
        SETTINGS: "paycalc_settings_v2",
        ENTRIES: "paycalc_entries_v2",
        HISTORY: "paycalc_history_v1"
    };

    const el = {
        openHelpBtn: document.getElementById("openHelpBtn"),
        openSettingsBtn: document.getElementById("openSettingsBtn"),

        monthTotal: document.getElementById("monthTotal"),
        monthTotalLabel: document.getElementById("monthTotalLabel"),
        cycleTotal: document.getElementById("cycleTotal"),
        cycleWindow: document.getElementById("cycleWindow"),
        cycleTitle: document.getElementById("cycleTitle"),
        cycleReviewNotice: document.getElementById("cycleReviewNotice"),
        cycleArchiveNotice: document.getElementById("cycleArchiveNotice"),
        cycleSubtitle: document.getElementById("cycleSubtitle"),
        cycleWorkDays: document.getElementById("cycleWorkDays"),
        cycleHours: document.getElementById("cycleHours"),
        cycleAverage: document.getElementById("cycleAverage"),
        cycleProgressText: document.getElementById("cycleProgressText"),
        cycleProgressBar: document.getElementById("cycleProgressBar"),

        calendarTodayBtn: document.getElementById("calendarTodayBtn"),
        prevMonthBtn: document.getElementById("prevMonthBtn"),
        nextMonthBtn: document.getElementById("nextMonthBtn"),
        monthPicker: document.getElementById("monthPicker"),
        calendarRangeLabel: document.getElementById("calendarRangeLabel"),
        cycleCalendar: document.getElementById("cycleCalendar"),
        selectedDayPanel: document.getElementById("selectedDayPanel"),
        entryListTitle: document.getElementById("entryListTitle"),
        entryCount: document.getElementById("entryCount"),

        helpSheet: document.getElementById("helpSheet"),
        closeHelpBtn: document.getElementById("closeHelpBtn"),
        settingsSheet: document.getElementById("settingsSheet"),
        closeSettingsBtn: document.getElementById("closeSettingsBtn"),
        editSheet: document.getElementById("editSheet"),
        editSheetTitle: document.getElementById("editSheetTitle"),
        closeEditBtn: document.getElementById("closeEditBtn"),

        settingsForm: document.getElementById("settingsForm"),
        autoFillThrough: document.getElementById("autoFillThrough"),
        autoFillDatesDisclosure: document.getElementById("autoFillDatesDisclosure"),
        autoFillDates: document.getElementById("autoFillDates"),
        autoFillPreview: document.getElementById("autoFillPreview"),
        autoFillCycleBtn: document.getElementById("autoFillCycleBtn"),
        s_hourly: document.getElementById("s_hourly"),
        s_otThreshold: document.getElementById("s_otThreshold"),
        s_otMultiplier: document.getElementById("s_otMultiplier"),
        s_sunRegularMult: document.getElementById("s_sunRegularMult"),
        s_sunMult: document.getElementById("s_sunMult"),
        s_holMult: document.getElementById("s_holMult"),
        s_holidayPayMode: document.getElementById("s_holidayPayMode"),
        s_cycleStart: document.getElementById("s_cycleStart"),
        s_currency: document.getElementById("s_currency"),
        s_defaultBreak: document.getElementById("s_defaultBreak"),
        s_annualEarnings: document.getElementById("s_annualEarnings"),
        week: Array.from({ length: 7 }, (_, i) => ({
            start: document.getElementById(`w${i}_start`),
            end: document.getElementById(`w${i}_end`)
        })),

        qa_form: document.getElementById("quickAddForm"),
        qa_date: document.getElementById("qa_date"),
        qa_editDate: document.getElementById("qa_editDate"),
        qa_start: document.getElementById("qa_start"),
        qa_end: document.getElementById("qa_end"),
        qa_break: document.getElementById("qa_break"),
        qa_workTimeFields: document.getElementById("qa_workTimeFields"),
        qa_breakControl: document.getElementById("qa_breakControl"),
        qa_holiday: document.getElementById("qa_holiday"),
        qa_holidayChoice: document.getElementById("qa_holidayChoice"),
        qa_holidayWorked: document.getElementById("qa_holidayWorked"),
        qa_holidayPayEnabled: document.getElementById("qa_holidayPayEnabled"),
        qa_holidayPayControl: document.getElementById("qa_holidayPayControl"),
        qa_holidayHint: document.getElementById("qa_holidayHint"),
        qa_paidOffControl: document.getElementById("qa_paidOffControl"),
        qa_paidOff: document.getElementById("qa_paidOff"),
        qa_applyOtControl: document.getElementById("qa_applyOtControl"),
        qa_applyOt: document.getElementById("qa_applyOt"),

        list: document.getElementById("entryList"),
        tpl: document.getElementById("entryCardTpl"),
        fabExport: document.getElementById("fabExport"),

        allTimeMoney: document.getElementById("allTimeMoney"),
        allTimeHours: document.getElementById("allTimeHours"),
        allTimeNormalHours: document.getElementById("allTimeNormalHours"),
        allTimeOvertimeHours: document.getElementById("allTimeOvertimeHours"),
        allTimeSpecialHours: document.getElementById("allTimeSpecialHours"),
        allTimeDays: document.getElementById("allTimeDays"),
        allTimeEntries: document.getElementById("allTimeEntries"),
        allTimeAverageDay: document.getElementById("allTimeAverageDay"),
        allTimeAverageMonth: document.getElementById("allTimeAverageMonth"),

        editForm: document.getElementById("editForm"),
        ed_id: document.getElementById("ed_id"),
        ed_date: document.getElementById("ed_date"),
        ed_holiday: document.getElementById("ed_holiday"),
        ed_holidayChoice: document.getElementById("ed_holidayChoice"),
        ed_holidayWorked: document.getElementById("ed_holidayWorked"),
        ed_holidayPayEnabled: document.getElementById("ed_holidayPayEnabled"),
        ed_holidayPayControl: document.getElementById("ed_holidayPayControl"),
        ed_holidayHint: document.getElementById("ed_holidayHint"),
        ed_normalDay: document.getElementById("ed_normalDay"),
        ed_paidOffControl: document.getElementById("ed_paidOffControl"),
        ed_start: document.getElementById("ed_start"),
        ed_end: document.getElementById("ed_end"),
        ed_break: document.getElementById("ed_break"),
        ed_workTimeFields: document.getElementById("ed_workTimeFields"),
        ed_paidOff: document.getElementById("ed_paidOff"),
        ed_useGlobal: document.getElementById("ed_useGlobal"),
        ed_overrides: document.getElementById("ed_overrides"),
        ed_hourly: document.getElementById("ed_hourly"),
        ed_otTh: document.getElementById("ed_otTh"),
        ed_otMul: document.getElementById("ed_otMul"),
        ed_sunMul: document.getElementById("ed_sunMul"),
        ed_holMul: document.getElementById("ed_holMul"),
        ed_applyOtControl: document.getElementById("ed_applyOtControl"),
        ed_applyOt: document.getElementById("ed_applyOt"),
        ed_cancel: document.getElementById("ed_cancel"),
        ed_save: document.getElementById("ed_save")
    };

    const DEFAULT_SETTINGS = {
        hourly: 0,
        otThreshold: 9,
        otMultiplier: 1.5,
        sundayOrdinaryMultiplier: 1.5,
        sundayMultiplier: 2,
        holidayMultiplier: 2,
        holidayPayMode: "all-hours",
        cycleStartDay: 21,
        currency: "R",
        defaultBreak: 60,
        annualEarnings: 0,
        weekTemplate: [
            { start: "", end: "" },
            { start: "08:00", end: "17:00" },
            { start: "08:00", end: "17:00" },
            { start: "08:00", end: "17:00" },
            { start: "08:00", end: "17:00" },
            { start: "08:00", end: "17:00" },
            { start: "", end: "" }
        ]
    };

    // Compare the raw records this document loaded, not just storage events:
    // another tab may have written while this tab was suspended.
    const guardedKeys = Object.values(STORE);
    const staleMessage = "WorkPay data changed in another window. To protect the newer records, this action was stopped. Note any unsaved details, refresh this window, and review the latest data before trying again.";
    const storageNotice = document.getElementById("storageChangedNotice");
    function readStorageSnapshot() {
        try {
            return Object.fromEntries(guardedKeys.map(key => [key, localStorage.getItem(key)]));
        } catch { return null; }
    }

    let expectedStorage = readStorageSnapshot();

    function checkStorage(quiet = false) {
        const current = readStorageSnapshot();
        const matches = current && expectedStorage && guardedKeys.every(key => current[key] === expectedStorage[key]);
        storageNotice.hidden = !!matches;
        if (!matches && !quiet) {
            window.alert(current && expectedStorage ? staleMessage : "WorkPay could not check saved data. Your change was not saved. Check browser storage and try again.");
        }
        return !!matches;
    }

    // Other scripts share this check before replacing records or settings.
    // This protects against stale sequential saves, not simultaneous writes.
    window.WorkPayStorageGuard = Object.freeze({ check: checkStorage });
    window.addEventListener("storage", event => {
        if (event.key === null || guardedKeys.includes(event.key)) checkStorage(true);
    });
    window.addEventListener("focus", () => checkStorage(true));
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") checkStorage(true);
    });

    let settings = normalizeSettings(loadSettings());

    let selectedDate = null;
    let viewedMonthAnchor = startOfToday();

    const PUBLIC_HOLIDAY_CACHE = new Map();
    let storageFailureShown = false;
    const FIXED_PUBLIC_HOLIDAYS = [
        { month: 0, day: 1 },
        { month: 2, day: 21 },
        { month: 3, day: 27 },
        { month: 4, day: 1 },
        { month: 5, day: 16 },
        { month: 7, day: 9 },
        { month: 8, day: 24 },
        { month: 11, day: 16 },
        { month: 11, day: 25 },
        { month: 11, day: 26 }
    ];

    // Holiday lookup must be ready before normalizing any saved days.
    let entries = loadEntries();
    let history = loadHistory();

    function clamp(n, lo, hi) {
        const x = Number.isFinite(+n) ? +n : 0;
        if (Number.isFinite(lo) && x < lo) return lo;
        if (Number.isFinite(hi) && x > hi) return hi;
        return x;
    }

    function normalizeSettings(raw) {
        const source = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
        const template = Array.isArray(source.weekTemplate) ? source.weekTemplate : DEFAULT_SETTINGS.weekTemplate;
        return {
            hourly: clamp(source.hourly ?? DEFAULT_SETTINGS.hourly, 0, 1e9),
            otThreshold: clamp(source.otThreshold ?? DEFAULT_SETTINGS.otThreshold, 0, 24),
            otMultiplier: clamp(source.otMultiplier ?? DEFAULT_SETTINGS.otMultiplier, 1, 10),
            sundayOrdinaryMultiplier: clamp(
                source.sundayOrdinaryMultiplier ?? DEFAULT_SETTINGS.sundayOrdinaryMultiplier,
                1,
                10
            ),
            sundayMultiplier: clamp(source.sundayMultiplier ?? DEFAULT_SETTINGS.sundayMultiplier, 1, 10),
            holidayMultiplier: clamp(source.holidayMultiplier ?? DEFAULT_SETTINGS.holidayMultiplier, 1, 10),
            holidayPayMode: source.holidayPayMode === "daily-wage" ? "daily-wage" : "all-hours",
            cycleStartDay: clamp(source.cycleStartDay ?? DEFAULT_SETTINGS.cycleStartDay, 1, 28),
            currency: String(source.currency || DEFAULT_SETTINGS.currency).replace(/[<>]/g, "").slice(0, 4),
            defaultBreak: clamp(source.defaultBreak ?? DEFAULT_SETTINGS.defaultBreak, 0, 24 * 60),
            annualEarnings: clamp(source.annualEarnings ?? 0, 0, 1e12),
            weekTemplate: Array.from({ length: 7 }, (_, index) => {
                const day = template[index] && typeof template[index] === "object" ? template[index] : {};
                return {
                    start: parseTime(day.start) === null ? "" : day.start,
                    end: parseTime(day.end) === null ? "" : day.end
                };
            })
        };
    }

    function parseTime(hhmm) {
        if (typeof hhmm !== "string" || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
        const parts = hhmm.split(":").map(Number);
        const h = parts[0];
        const m = parts[1];
        if (h < 0 || h > 23 || m < 0 || m > 59) return null;
        return h * 60 + m;
    }

    function dateISO(dateStr) {
        return ymd(dateStr) || ymd(startOfToday());
    }

    function addDays(value, days) {
        const d = toDate(value);
        if (!d || !Number.isFinite(days)) return null;
        const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        copy.setDate(copy.getDate() + days);
        return copy;
    }

    function addMonths(value, months) {
        const d = toDate(value);
        if (!d || !Number.isFinite(months)) return null;
        return new Date(d.getFullYear(), d.getMonth() + months, 1);
    }

    function startOfToday() {
        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }

    function isSunday(value) {
        const d = toDate(value);
        return !!d && d.getDay() === 0;
    }

    function fmtMoney(n) {
        const value = Number.isFinite(+n) ? +n : 0;
        try {
            return new Intl.NumberFormat(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            }).format(value);
        } catch {
            return value.toFixed(2);
        }
    }

    function fmtCellMoney(n) {
        const text = fmtMoney(n);
        return text.endsWith(".00") ? text.slice(0, -3) : text;
    }

    function money(n) {
        return `${settings.currency || "R"} ${fmtMoney(n)}`;
    }

    function cellMoney(n) {
        const value = Number.isFinite(+n) ? +n : 0;
        const symbol = settings.currency || "R";
        const abs = Math.abs(value);
        if (abs >= 1000000) return `${symbol}${(value / 1000000).toFixed(1)}m`;
        if (abs >= 1000) return `${symbol}${Math.round(value / 1000)}k`;
        return `${symbol}${fmtCellMoney(Math.round(value))}`;
    }

    function formatDate(value, options) {
        const d = toDate(value);
        if (!d) return "";
        return d.toLocaleDateString(undefined, options);
    }

    function formatRange(start, end) {
        const a = toDate(start);
        const b = toDate(end);
        if (!a || !b) return "";
        const sameYear = a.getFullYear() === b.getFullYear();
        const startText = a.toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
            year: sameYear ? undefined : "numeric"
        });
        const endText = b.toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric"
        });
        return `${startText} to ${endText}`;
    }

    function make(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function calcEasterSunday(year) {
        const a = year % 19;
        const b = Math.floor(year / 100);
        const c = year % 100;
        const d = Math.floor(b / 4);
        const e = b % 4;
        const f = Math.floor((b + 8) / 25);
        const g = Math.floor((b - f + 1) / 3);
        const h = (19 * a + b - d - g + 15) % 30;
        const i = Math.floor(c / 4);
        const k = c % 4;
        const l = (32 + 2 * e + 2 * i - h - k) % 7;
        const m = Math.floor((a + 11 * h + 22 * l) / 451);
        const month = Math.floor((h + l - 7 * m + 114) / 31) - 1;
        const day = ((h + l - 7 * m + 114) % 31) + 1;
        return new Date(year, month, day);
    }

    function registerHoliday(set, date) {
        if (!(date instanceof Date) || Number.isNaN(date.getTime())) return;
        set.add(ymd(date));
        if (date.getDay() === 0) {
            const observed = addDays(date, 1);
            if (observed) set.add(ymd(observed));
        }
    }

    function computePublicHolidays(year) {
        if (PUBLIC_HOLIDAY_CACHE.has(year)) return PUBLIC_HOLIDAY_CACHE.get(year);
        const set = new Set();
        for (const fixed of FIXED_PUBLIC_HOLIDAYS) {
            registerHoliday(set, new Date(year, fixed.month, fixed.day));
        }
        const easter = calcEasterSunday(year);
        registerHoliday(set, addDays(easter, -2));
        registerHoliday(set, addDays(easter, 1));
        PUBLIC_HOLIDAY_CACHE.set(year, set);
        return set;
    }

    // One-off South African public holiday: https://www.gov.za/news/media-statements/president-cyril-ramaphosa-declares-election-day
    // This notice is separate from automatic pay classification. Edit the day to record holiday pay.
    function specialHolidayNotice(value) {
        return ymd(value) === "2026-11-04" ? "Local government election public holiday" : "";
    }

    function isAutoHoliday(value) {
        const d = toDate(value);
        if (!d) return false;
        return computePublicHolidays(d.getFullYear()).has(ymd(d));
    }

    function loadSettings() {
        try {
            return JSON.parse(localStorage.getItem(STORE.SETTINGS) || "null");
        } catch {
            return null;
        }
    }

    function persistJson(key, value) {
        if (!checkStorage()) return false;
        try {
            const serialized = JSON.stringify(value);
            localStorage.setItem(key, serialized);
            expectedStorage[key] = serialized;
            storageFailureShown = false;
            return true;
        } catch {
            if (!storageFailureShown) {
                storageFailureShown = true;
                window.alert("WorkPay could not save on this device. Free some browser storage, then download a backup before closing the app.");
            }
            return false;
        }
    }

    function saveSettings() {
        return persistJson(STORE.SETTINGS, settings);
    }

    function loadEntries() {
        try {
            return normalizeEntries(JSON.parse(localStorage.getItem(STORE.ENTRIES) || "[]"));
        } catch {
            return [];
        }
    }

    function loadHistory() {
        try {
            return normalizeHistory(JSON.parse(localStorage.getItem(STORE.HISTORY) || "[]"));
        } catch {
            return [];
        }
    }

    function persistEntryState(nextEntries, nextHistory = history, quiet = false) {
        if (!checkStorage(quiet)) return false;
        const previous = new Map();
        try {
            for (const key of [STORE.ENTRIES, STORE.HISTORY]) previous.set(key, localStorage.getItem(key));
            // Keep both halves of a cycle move together; never remove active rows first.
            const historyValue = JSON.stringify(nextHistory);
            const entriesValue = JSON.stringify(nextEntries);
            localStorage.setItem(STORE.HISTORY, historyValue);
            localStorage.setItem(STORE.ENTRIES, entriesValue);
            expectedStorage[STORE.HISTORY] = historyValue;
            expectedStorage[STORE.ENTRIES] = entriesValue;
        } catch {
            for (const [key, value] of previous) {
                try {
                    if (value === null) localStorage.removeItem(key);
                    else localStorage.setItem(key, value);
                } catch { /* Best-effort rollback when device storage is unavailable. */ }
            }
            window.alert("WorkPay could not save this change. Check browser storage and try again. Your changes are still open.");
            return false;
        }
        entries = nextEntries;
        history = nextHistory;
        return true;
    }

    function nextCreatedAt() {
        return Date.now() + Math.random();
    }

    function cryptoId() {
        try {
            const a = new Uint32Array(2);
            crypto.getRandomValues(a);
            return Array.from(a).map(x => x.toString(16).padStart(8, "0")).join("");
        } catch {
            return String(Date.now()) + Math.random().toString(16).slice(2);
        }
    }

    function usesOvertime(row) {
        return row.applyOvertime !== false;
    }

    function normalizeEntry(row, index) {
        const source = row && typeof row === "object" ? row : {};
        const date = toDate(source.dateISO) || startOfToday();
        const holiday = !!source.isHoliday || isAutoHoliday(date);
        const holidayWorked = holiday && (typeof source.holidayWorked === "boolean"
            ? source.holidayWorked
            : (!source.paidOff && !!source.start && !!source.end));
        const holidayWasOrdinaryWorkday = holiday && (typeof source.holidayWasOrdinaryWorkday === "boolean"
            ? source.holidayWasOrdinaryWorkday
            : (!!source.paidOff || scheduledHoursForDate(date) > 0));
        const overrides = source.overrides && typeof source.overrides === "object"
            ? { ...source.overrides, useGlobal: source.overrides.useGlobal !== false }
            : { useGlobal: true };
        if (overrides.useGlobal === false && !overrides.holidayPayMode) overrides.holidayPayMode = "daily-wage";
        if (overrides.useGlobal === false && overrides.otThreshold != null && Number.isFinite(+overrides.otThreshold)) {
            overrides.ordinaryDailyHours = clamp(overrides.otThreshold, 0, 24);
        }

        return {
            id: source.id || `${date.getTime()}_${index}`,
            dateISO: toDate(source.dateISO) ? source.dateISO : ymd(date),
            start: source.start || "",
            end: source.end || "",
            breakMin: clamp(source.breakMin ?? 0, 0, 24 * 60),
            isHoliday: !!source.isHoliday,
            holidayWorked,
            notWorking: !!source.notWorking,
            dayChoice: source.dayChoice || null,
            holidayPayEnabled: source.holidayPayEnabled !== false,
            holidayWasOrdinaryWorkday,
            paidOff: !holiday && !!source.paidOff,
            applyOvertime: usesOvertime(source),
            sundayWasUsual: typeof source.sundayWasUsual === "boolean" ? source.sundayWasUsual : undefined,
            createdAt: Number.isFinite(+source.createdAt) ? +source.createdAt : date.getTime() + index,
            overrides
        };
    }

    function normalizeEntries(rows) {
        return (Array.isArray(rows) ? rows : []).map((row, index) => normalizeEntry(row, index));
    }

    function normalizeHistory(raw) {
        const list = Array.isArray(raw) ? raw : [];
        return list.map((cycle, index) => {
            const entriesForCycle = normalizeEntries(cycle.entries || []).sort(compareEntriesAsc);
            const firstEntryDate = entriesForCycle[0] ? toDate(entriesForCycle[0].dateISO) : startOfToday();
            const fallbackRange = getCycleRange(firstEntryDate, settings.cycleStartDay || 21);
            const start = toDate(cycle.startISO) || fallbackRange.start;
            const end = toDate(cycle.endISO) || fallbackRange.end;
            const key = cycle.key || cycleKey({ start, end });
            return {
                key,
                startISO: toDate(cycle.startISO) ? cycle.startISO : ymd(start),
                endISO: toDate(cycle.endISO) ? cycle.endISO : ymd(end),
                archivedAt: cycle.archivedAt || new Date().toISOString(),
                entries: entriesForCycle,
                index
            };
        }).sort(compareCyclesDesc);
    }

    function compareEntriesDesc(a, b) {
        const dateDiff = (toDate(b.dateISO)?.getTime() || 0) - (toDate(a.dateISO)?.getTime() || 0);
        if (dateDiff !== 0) return dateDiff;
        const createdDiff = (+b.createdAt || 0) - (+a.createdAt || 0);
        if (createdDiff !== 0) return createdDiff;
        return String(b.id || "").localeCompare(String(a.id || ""));
    }

    function compareEntriesAsc(a, b) {
        return -compareEntriesDesc(a, b);
    }

    function compareCyclesDesc(a, b) {
        return (toDate(b.startISO)?.getTime() || 0) - (toDate(a.startISO)?.getTime() || 0);
    }

    function scheduledHoursForDate(value) {
        const date = toDate(value);
        if (!date) return 0;
        const template = settings.weekTemplate?.[date.getDay()] || {};
        const start = parseTime(template.start);
        const endValue = parseTime(template.end);
        if (start === null || endValue === null) return 0;
        const end = endValue <= start ? endValue + 24 * 60 : endValue;
        return Math.max(0, end - start - clamp(settings.defaultBreak, 0, 24 * 60)) / 60;
    }

    function configuredScheduleHours() {
        return (Array.isArray(settings.weekTemplate) ? settings.weekTemplate : [])
            .map((day, index) => {
                const anchor = new Date(2026, 0, 4 + index);
                return scheduledHoursForDate(anchor);
            })
            .filter(hours => hours > 0);
    }

    function typicalDailyHours(fallback) {
        const configured = configuredScheduleHours();
        if (!configured.length) return fallback;
        return configured.reduce((sum, hours) => sum + hours, 0) / configured.length;
    }

    function isUsualSunday(value) {
        const date = toDate(value);
        if (!date || date.getDay() !== 0) return false;
        const template = settings.weekTemplate?.[0] || {};
        return parseTime(template.start) !== null && parseTime(template.end) !== null;
    }

    function resolveRates(row) {
        const usualSunday = typeof row.sundayWasUsual === "boolean"
            ? row.sundayWasUsual
            : isUsualSunday(row.dateISO);
        const configuredSundayMultiplier = usualSunday
            ? settings.sundayOrdinaryMultiplier
            : settings.sundayMultiplier;
        if (row.overrides && row.overrides.useGlobal === false) {
            const o = row.overrides;
            return {
                hourly: clamp(o.hourly ?? settings.hourly, 0, 1e9),
                otThreshold: clamp(o.otThreshold ?? settings.otThreshold, 0, 24),
                otMultiplier: clamp(o.otMultiplier ?? settings.otMultiplier, 1, 10),
                sundayMultiplier: clamp(o.sundayMultiplier ?? configuredSundayMultiplier, 1, 10),
                holidayMultiplier: clamp(o.holidayMultiplier ?? settings.holidayMultiplier, 1, 10),
                holidayPayMode: o.holidayPayMode ?? settings.holidayPayMode,
                ordinaryDailyHours: o.ordinaryDailyHours != null && Number.isFinite(+o.ordinaryDailyHours)
                    ? clamp(o.ordinaryDailyHours, 0, 24)
                    : null,
                usualSunday
            };
        }
        return {
            ...settings,
            sundayMultiplier: clamp(configuredSundayMultiplier, 1, 10),
            ordinaryDailyHours: null,
            usualSunday
        };
    }

    function missingWorkTimeMessage(row) {
        if (row.notWorking || row.paidOff) return "";
        const holiday = row.isHoliday || isAutoHoliday(row.dateISO);
        if (holiday && !row.holidayWorked) return "";
        const noStart = parseTime(row.start) === null;
        const noEnd = parseTime(row.end) === null;
        if (!noStart && !noEnd) return "";
        return noStart && noEnd ? "Missing start and end times" : noStart ? "Missing start time" : "Missing end time";
    }

    // Review only. The diary date and existing calculation remain unchanged.
    // BCEA ss16(5), 18(5): a special day wins a tie; unpaid break placement
    // may affect the greater portion of the shift.
    function overnightReviewMessage(row) {
        if (row.notWorking || row.paidOff) return "";
        const startHoliday = !!row.isHoliday || isAutoHoliday(row.dateISO);
        if (startHoliday && !row.holidayWorked) return "";
        const start = parseTime(row.start);
        const end = parseTime(row.end);
        if (start === null || end === null || end > start || end === 0) return "";
        const nextDate = addDays(row.dateISO, 1);
        if (!nextDate) return "";
        const before = 1440 - start;
        const after = end;
        const unpaid = clamp(row.breakMin, 0, 1440);
        if (unpaid >= before + after) return "";
        const firstSpecial = startHoliday || isSunday(row.dateISO);
        const nextKey = ymd(nextDate);
        const nextSpecial = isAutoHoliday(nextDate) || isSunday(nextDate)
            || !!specialHolidayNotice(nextDate)
            || allEntries().some(item => item.isHoliday && ymd(item.dateISO) === nextKey);
        if (!firstSpecial && !nextSpecial) return "";
        const maxBeforeBreak = Math.min(unpaid, before);
        const maxDifference = after - before - unpaid + 2 * maxBeforeBreak;
        // Two special dates can have different entitlements. Do not choose
        // between them here. Review only if work after midnight is possible.
        const review = firstSpecial && nextSpecial
            ? after > unpaid - maxBeforeBreak
            : nextSpecial ? maxDifference >= 0 : maxDifference > 0;
        if (!review) return "";
        return "Overnight shift crosses into or out of a Sunday/holiday; check which day's pay applies";
    }

    function shiftReviewMessage(row) {
        return missingWorkTimeMessage(row) || overnightReviewMessage(row);
    }

    function calcRow(row) {
        const sunday = isSunday(row.dateISO);
        const holiday = !!row.isHoliday || isAutoHoliday(row.dateISO);
        const holidayWorked = holiday && !!row.holidayWorked;
        const paidOff = !holiday && !!row.paidOff;
        const rates = resolveRates(row);
        const hr = clamp(rates.hourly, 0, 1e9);
        const otTh = clamp(rates.otThreshold, 0, 24);
        const otMul = clamp(rates.otMultiplier, 1, 10);
        const sunMul = clamp(rates.sundayMultiplier, 1, 10);
        const holMul = clamp(rates.holidayMultiplier, 1, 10);
        const applyOvertime = usesOvertime(row);
        const sMin = parseTime(row.start);
        const eMin = parseTime(row.end);
        const brk = clamp(row.breakMin, 0, 24 * 60);

        let totalMin = 0;
        if (sMin !== null && eMin !== null) {
            let end = eMin;
            if (eMin <= sMin) end = eMin + 24 * 60;
            totalMin = Math.max(0, end - sMin - brk);
        }

        const hours = (row.notWorking || paidOff || (holiday && !holidayWorked)) ? 0 : totalMin / 60;
        const scheduledPaidHours = scheduledHoursForDate(row.dateISO);
        const frozenDailyHours = rates.ordinaryDailyHours;
        // The user-defined normal paid day is also the daily overtime point.
        // Keep entitlement tied to the Week Template, but use this explicit
        // number for the public-holiday daily wage instead of guessing from a
        // start/end schedule that may include different break arrangements.
        const ordinaryDailyHours = frozenDailyHours ?? otTh;
        const holidayOrdinaryWorkday = holiday && (typeof row.holidayWasOrdinaryWorkday === "boolean"
            ? row.holidayWasOrdinaryWorkday
            : scheduledPaidHours > 0);
        const holidayPayEnabled = !row.notWorking && row.holidayPayEnabled !== false;
        const paidHours = paidOff
            ? ordinaryDailyHours
            : (holiday && !holidayWorked && holidayOrdinaryWorkday && holidayPayEnabled ? ordinaryDailyHours : 0);
        const paidOffPay = paidHours * hr;
        const specialType = holiday ? "holiday" : (sunday ? "sunday" : "");
        const specialMult = specialType === "holiday" ? Math.max(2, holMul) : (specialType === "sunday" ? sunMul : 1);
        let normalH = 0;
        let otH = 0;
        let specialH = 0;

        if (paidOff || (holiday && !holidayWorked)) {
            normalH = 0;
        } else if (specialType) {
            specialH = hours;
        } else if (applyOvertime) {
            normalH = Math.min(hours, otTh);
            otH = Math.max(0, hours - otTh);
        } else {
            normalH = hours;
        }

        const normalPay = normalH * hr;
        const otPay = otH * hr * otMul;
        const ordinaryDailyPay = ordinaryDailyHours * hr;
        const multipliedSpecialPay = specialH * hr * specialMult;
        let specialPay = multipliedSpecialPay;
        let holidayRule = "";
        if (specialType === "sunday") {
            specialPay = paidOff || row.notWorking ? 0 : Math.max(specialPay, ordinaryDailyPay);
        } else if (specialType === "holiday") {
            const result = calculatePublicHolidayPay({
                hourlyRate: hr,
                ordinaryDailyHours,
                workedHours: specialH,
                ordinarilyWorks: holidayOrdinaryWorkday,
                worked: holidayWorked,
                payNotWorked: holidayPayEnabled,
                holidayMultiplier: holMul,
                holidayPayMode: rates.holidayPayMode
            });
            specialPay = result.amount;
            holidayRule = result.rule;
        }

        return {
            hours,
            paidHours,
            normalH,
            otH,
            specialH,
            amount: row.notWorking ? 0 : normalPay + otPay + specialPay + (paidOff ? paidOffPay : 0),
            notWorking: !!row.notWorking,
            multiplier: specialMult,
            specialType,
            specialFloorApplied: specialPay > multipliedSpecialPay + 0.005,
            holidayRule,
            holidayWorked,
            holidayOrdinaryWorkday,
            holidayPayEnabled,
            holidayEligibilityReason: "",
            holidayNotWorkedPaid: holiday && !holidayWorked && holidayOrdinaryWorkday && holidayPayEnabled,
            ordinaryDailyHours,
            usualSunday: !!rates.usualSunday,
            paidOff,
            usesOvertime: applyOvertime,
            otThreshold: otTh,
            otMultiplier: otMul
        };
    }

    function calcBasicRow(row) {
        const calc = calcRow(row);
        const rates = resolveRates(row);
        const hourly = clamp(rates.hourly, 0, 1e9);
        const basicHours = (calc.paidOff || calc.holidayNotWorkedPaid)
            ? calc.paidHours
            : (calc.specialType === "holiday" && calc.holidayWorked && calc.holidayOrdinaryWorkday)
                ? calc.ordinaryDailyHours
            : Math.min(calc.hours, calc.otThreshold);

        return {
            hours: basicHours,
            amount: basicHours * hourly
        };
    }

    function getMonthRange(date) {
        const d = toDate(date) || startOfToday();
        const start = new Date(d.getFullYear(), d.getMonth(), 1);
        const end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
        return { start, end };
    }

    function getCycleRange(anchorDate, startDay) {
        const d = toDate(anchorDate) || startOfToday();
        const sd = clamp(startDay, 1, 28);
        const start = new Date(d.getFullYear(), d.getMonth(), sd);
        if (d < start) start.setMonth(start.getMonth() - 1);
        const next = new Date(start.getFullYear(), start.getMonth() + 1, sd);
        const end = addDays(next, -1);
        return { start, end };
    }

    function getCurrentCycleRange() {
        return getCycleRange(startOfToday(), settings.cycleStartDay);
    }

    function getCycleRangeForMonth(date) {
        const d = toDate(date) || startOfToday();
        const sd = clamp(settings.cycleStartDay, 1, 28);
        const anchorDay = sd === 1 ? 1 : sd - 1;
        return getCycleRange(new Date(d.getFullYear(), d.getMonth(), anchorDay), sd);
    }

    function payMonthAnchorForDate(date) {
        const range = getCycleRange(date, settings.cycleStartDay);
        return new Date(range.end.getFullYear(), range.end.getMonth(), 1);
    }

    function cycleKey(range) {
        return `${ymd(range.start)}_${ymd(range.end)}`;
    }

    function monthInputValue(value) {
        const d = toDate(value) || startOfToday();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    }

    function monthName(value) {
        return formatDate(value, { month: "long", year: "numeric" });
    }

    function getViewedMonthRange() {
        return getCycleRangeForMonth(viewedMonthAnchor);
    }

    function getViewedCycleRange() {
        return getViewedMonthRange();
    }

    function isActiveRow(row) {
        return entries.some(item => item.id === row.id);
    }

    function isEditableDate(dateStr) {
        const date = toDate(dateStr);
        if (!date) return false;
        return date >= getCurrentCycleRange().start;
    }

    function rowsForViewedCycle(range) {
        return entriesForRange(allEntries(), range);
    }

    function rowsForViewedMonth(range) {
        return entriesForRange(allEntries(), range);
    }

    function setViewedMonth(date) {
        viewedMonthAnchor = payMonthAnchorForDate(date);
        const range = getViewedMonthRange();
        const today = ymd(startOfToday());
        selectedDate = isInRange(today, range) ? today : ymd(range.start);
    }

    function moveViewedMonth(direction) {
        viewedMonthAnchor = addMonths(viewedMonthAnchor, direction) || startOfToday();
        const nextRange = getViewedMonthRange();
        selectedDate = ymd(nextRange.start);
        render();
    }

    function showCurrentMonth() {
        setViewedMonth(startOfToday());
        render();
    }

    function jumpToMonth(monthValue) {
        if (!/^\d{4}-\d{2}$/.test(monthValue || "")) return;
        const parts = monthValue.split("-").map(Number);
        viewedMonthAnchor = new Date(parts[0], parts[1] - 1, 1);
        const range = getViewedMonthRange();
        selectedDate = ymd(range.start);
        render();
    }

    function isInRange(value, range) {
        const d = toDate(value);
        if (!d) return false;
        return d >= range.start && d <= range.end;
    }

    function datesBetween(start, end) {
        const dates = [];
        for (let d = toDate(start); d && d <= end; d = addDays(d, 1)) {
            dates.push(d);
        }
        return dates;
    }

    function calendarDatesForRange(range) {
        const first = addDays(range.start, -range.start.getDay());
        const last = addDays(range.end, 6 - range.end.getDay());
        return datesBetween(first, last);
    }

    function allEntries() {
        return [
            ...history.flatMap(cycle => cycle.entries || []),
            ...entries
        ];
    }

    // Calendar ranges follow the current cycle setting; archive boundaries
    // belong to the saved pay period and can differ after settings change.
    function archiveRange(cycle) {
        return { start: toDate(cycle.startISO), end: toDate(cycle.endISO) };
    }

    function archivedCyclesByRow() {
        const index = new Map();
        for (const cycle of history) {
            const range = archiveRange(cycle);
            for (const row of cycle.entries) index.set(row, range);
        }
        return index;
    }

    function differingArchivedRange(row, archivedRange) {
        if (!archivedRange?.start || !archivedRange?.end) return false;
        return cycleKey(archivedRange) !== cycleKey(getCycleRange(row.dateISO, settings.cycleStartDay));
    }

    function differingSavedPeriod(row) {
        const cycle = history.find(item => item.entries.includes(row));
        const range = cycle && archiveRange(cycle);
        return differingArchivedRange(row, range) ? formatRange(range.start, range.end) : "";
    }

    function entriesForRange(rows, range) {
        return rows.filter(row => isInRange(row.dateISO, range));
    }

    function entriesForDate(dateStr, rows) {
        return rows.filter(row => ymd(row.dateISO) === dateStr);
    }

    // Visual classification only, using recorded clock intervals (not break timing or pay rules).
    const SHIFT_LABELS = { day: "Day shift", night: "Night shift", mixed: "Mixed shift" };
    const SHIFT_PATHS = {
        day: "M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z",
        night: "M20.8 14.1A9 9 0 0 1 9.9 3.2 9 9 0 1 0 20.8 14.1Z",
        mixed: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 0v18m-5-9h3m4 4h3"
    };

    function shiftKind(row, calc = calcRow(row)) {
        if (calc.hours <= 0) return "";
        const start = parseTime(row.start);
        const end = parseTime(row.end);
        if (start === null || end === null) return "";
        const finish = end <= start ? end + 1440 : end;
        let dayMinutes = 0;
        for (const offset of [0, 1440]) {
            dayMinutes += Math.max(0, Math.min(finish, offset + 1080) - Math.max(start, offset + 360));
        }
        const nightMinutes = finish - start - dayMinutes;
        return dayMinutes === nightMinutes ? "mixed" : dayMinutes > nightMinutes ? "day" : "night";
    }

    function shiftIcon(kind) {
        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        svg.setAttribute("class", "shift-icon");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("aria-hidden", "true");
        svg.setAttribute("focusable", "false");
        const path = document.createElementNS(ns, "path");
        path.setAttribute("d", SHIFT_PATHS[kind]);
        svg.appendChild(path);
        return svg;
    }

    function summarizeDate(dateStr, rows) {
        const dayRows = entriesForDate(dateStr, rows);
        let hours = 0;
        let amount = 0;
        let holidayWorked = false;
        let holidayNotWorkedPaid = false;
        const shiftKinds = new Set();
        for (const row of dayRows) {
            const calc = calcRow(row);
            hours += calc.hours;
            amount += calc.amount;
            holidayWorked ||= calc.specialType === "holiday" && calc.holidayWorked;
            holidayNotWorkedPaid ||= calc.holidayNotWorkedPaid;
            const kind = shiftKind(row, calc);
            if (kind) shiftKinds.add(kind);
        }
        return {
            rows: dayRows,
            shiftKind: shiftKinds.size > 1 ? "mixed" : [...shiftKinds][0] || "",
            hours,
            amount,
            worked: hours > 0,
            paidOff: dayRows.some(row => row.paidOff),
            holidayWorked,
            holidayNotWorkedPaid,
            saved: dayRows.length > 0,
            sunday: isSunday(dateStr),
            specialHolidayNotice: specialHolidayNotice(dateStr),
            holiday: isAutoHoliday(dateStr) || dayRows.some(row => row.isHoliday)
        };
    }

    function summarizeRows(rows) {
        const list = Array.isArray(rows) ? rows : [];
        const byDate = new Map();
        const byMonth = new Set();
        let amount = 0;
        let hours = 0;
        let normalHours = 0;
        let overtimeHours = 0;
        let specialHours = 0;
        let sundayHours = 0;
        let holidayHours = 0;
        let paidOffHours = 0;

        for (const row of list) {
            const calc = calcRow(row);
            amount += calc.amount;
            hours += calc.hours;
            normalHours += calc.normalH;
            overtimeHours += calc.otH;
            specialHours += calc.specialH;
            if (calc.paidOff) paidOffHours += calc.paidHours;
            if (calc.specialType === "sunday") sundayHours += calc.specialH;
            if (calc.specialType === "holiday") holidayHours += calc.specialH;
            const key = ymd(row.dateISO);
            if (!key) continue;
            byMonth.add(key.slice(0, 7));
            const existing = byDate.get(key) || { hours: 0, amount: 0 };
            existing.hours += calc.hours;
            existing.amount += calc.amount;
            byDate.set(key, existing);
        }
        const workedDays = Array.from(byDate.values()).filter(day => day.hours > 0).length;
        const activeMonths = byMonth.size;
        return {
            rows: list,
            entriesCount: list.length,
            amount,
            hours,
            normalHours,
            overtimeHours,
            specialHours,
            sundayHours,
            holidayHours,
            paidOffHours,
            workedDays,
            savedDays: byDate.size,
            activeMonths,
            average: workedDays ? amount / workedDays : 0,
            monthAverage: activeMonths ? amount / activeMonths : 0
        };
    }

    function summarizeBasicRows(rows) {
        const list = Array.isArray(rows) ? rows : [];
        let amount = 0;
        let hours = 0;

        for (const row of list) {
            const basic = calcBasicRow(row);
            amount += basic.amount;
            hours += basic.hours;
        }

        return {
            rows: list,
            entriesCount: list.length,
            amount,
            hours
        };
    }

    function summarizeRange(rows, range) {
        return summarizeRows(entriesForRange(rows, range));
    }

    function freezeRowForHistory(row) {
        const rates = resolveRates(row);
        return {
            ...row,
            sundayWasUsual: !!rates.usualSunday,
            overrides: {
                useGlobal: false,
                hourly: clamp(rates.hourly, 0, 1e9),
                otThreshold: clamp(rates.otThreshold, 0, 24),
                otMultiplier: clamp(rates.otMultiplier, 1, 10),
                sundayMultiplier: clamp(rates.sundayMultiplier, 1, 10),
                holidayMultiplier: clamp(rates.holidayMultiplier, 1, 10),
                ordinaryDailyHours: clamp(rates.otThreshold, 0, 24),
                holidayPayMode: rates.holidayPayMode
            }
        };
    }

    // Direct historical editing uses the same rate snapshot as normal archiving.
    window.WorkPayArchive = Object.freeze({
        freezeEditedRow: row => freezeRowForHistory(normalizeEntry(row, 0))
    });

    function archiveCompletedCycles() {
        const current = getCurrentCycleRange();
        const active = [];
        const toArchive = [];

        for (const row of entries) {
            const d = toDate(row.dateISO);
            if (d && d < current.start) {
                toArchive.push(row);
            } else {
                active.push(row);
            }
        }

        if (!toArchive.length) return;

        const nextHistory = history.map(cycle => ({ ...cycle, entries: [...cycle.entries] }));
        for (const row of toArchive) {
            const range = getCycleRange(row.dateISO, settings.cycleStartDay);
            const key = cycleKey(range);
            let cycle = nextHistory.find(item => item.key === key);
            if (!cycle) {
                cycle = {
                    key,
                    startISO: ymd(range.start),
                    endISO: ymd(range.end),
                    archivedAt: new Date().toISOString(),
                    entries: []
                };
                nextHistory.push(cycle);
            }
            const frozenRow = freezeRowForHistory(row);
            const existingIndex = cycle.entries.findIndex(item => item.id === frozenRow.id);
            if (existingIndex >= 0) {
                cycle.entries[existingIndex] = frozenRow;
            } else {
                cycle.entries.push(frozenRow);
            }
            cycle.entries.sort(compareEntriesAsc);
        }

        nextHistory.sort(compareCyclesDesc);
        return persistEntryState(active, nextHistory, true);
    }

    function openSheet(sheet) {
        sheet.setAttribute("aria-hidden", "false");
    }

    function closeSheet(sheet) {
        sheet.setAttribute("aria-hidden", "true");
    }

    function syncSettingsToForm() {
        el.s_hourly.value = settings.hourly ?? 0;
        el.s_otThreshold.value = settings.otThreshold ?? 9;
        el.s_otMultiplier.value = settings.otMultiplier ?? 1.5;
        el.s_sunRegularMult.value = settings.sundayOrdinaryMultiplier ?? 1.5;
        el.s_sunMult.value = settings.sundayMultiplier ?? 2;
        el.s_holMult.value = settings.holidayMultiplier ?? 2;
        el.s_holidayPayMode.value = settings.holidayPayMode;
        el.s_cycleStart.value = settings.cycleStartDay ?? 21;
        el.s_currency.value = settings.currency ?? "R";
        el.s_defaultBreak.value = settings.defaultBreak ?? 60;
        el.s_annualEarnings.value = settings.annualEarnings || "";
        for (let i = 0; i < 7; i += 1) {
            el.week[i].start.value = settings.weekTemplate[i]?.start || "";
            el.week[i].end.value = settings.weekTemplate[i]?.end || "";
        }
    }

    function saveSettingsFromForm() {
        const nextSettings = normalizeSettings({
            hourly: clamp(el.s_hourly.value, 0, 1e9),
            otThreshold: clamp(el.s_otThreshold.value, 0, 24),
            otMultiplier: clamp(el.s_otMultiplier.value, 1, 10),
            sundayOrdinaryMultiplier: clamp(el.s_sunRegularMult.value, 1, 10),
            sundayMultiplier: clamp(el.s_sunMult.value, 1, 10),
            holidayMultiplier: clamp(el.s_holMult.value, 1, 10),
            holidayPayMode: el.s_holidayPayMode.value,
            cycleStartDay: clamp(el.s_cycleStart.value, 1, 28),
            currency: String(el.s_currency.value || "R").replace(/[<>]/g, "").slice(0, 4),
            defaultBreak: clamp(el.s_defaultBreak.value, 0, 24 * 60),
            annualEarnings: clamp(el.s_annualEarnings.value, 0, 1e12),
            weekTemplate: el.week.map(w => ({ start: w.start.value || "", end: w.end.value || "" }))
        });
        if (!persistJson(STORE.SETTINGS, nextSettings)) return false;
        settings = nextSettings;
        return true;
    }

    function entryFromValues(values, existing) {
        const entryDate = dateISO(values.date);
        const holiday = !!values.isHoliday || isAutoHoliday(entryDate);
        const holidayWorked = holiday && !!values.holidayWorked;
        const sameDate = existing && ymd(existing.dateISO) === ymd(entryDate);
        const holidayWasOrdinaryWorkday = holiday && sameDate && typeof existing.holidayWasOrdinaryWorkday === "boolean"
            ? existing.holidayWasOrdinaryWorkday
            : holiday && scheduledHoursForDate(entryDate) > 0;
        return {
            id: existing?.id || cryptoId(),
            notWorking: !!values.notWorking,
            dayChoice: values.dayChoice || null,
            dateISO: entryDate,
            start: holiday && !holidayWorked ? "" : (values.start || ""),
            end: holiday && !holidayWorked ? "" : (values.end || ""),
            breakMin: holiday && !holidayWorked ? 0 : clamp(values.breakMin, 0, 24 * 60),
            isHoliday: !!values.isHoliday,
            holidayWorked,
            holidayPayEnabled: values.holidayPayEnabled ?? existing?.holidayPayEnabled ?? true,
            holidayWasOrdinaryWorkday,
            paidOff: !holiday && !!values.paidOff,
            applyOvertime: values.applyOvertime !== false,
            createdAt: existing?.createdAt || nextCreatedAt(),
            overrides: values.overrides || { useGlobal: true }
        };
    }

    function addRow(dateValue, start, end, breakMin, isHoliday, holidayWorked, paidOff, applyOvertime, overrides, holidayPayEnabled, dayChoice) {
        const dateStr = ymd(dateValue);
        const existingIndex = entries.findIndex(row => ymd(row.dateISO) === dateStr);
        const existing = existingIndex >= 0 ? entries[existingIndex] : null;
        const row = entryFromValues({
            date: dateStr,
            dayChoice,
            notWorking: dayChoice === "not-working",
            start,
            end,
            breakMin,
            isHoliday,
            holidayWorked,
            holidayPayEnabled,
            paidOff,
            applyOvertime,
            overrides
        }, existing);

        const nextEntries = [...entries];
        if (existingIndex >= 0) nextEntries[existingIndex] = row;
        else nextEntries.push(row);
        if (!persistEntryState(nextEntries)) return false;
        if (!isInRange(dateStr, getViewedMonthRange())) {
            setViewedMonth(dateStr);
        }
        selectedDate = dateStr;
        render();
    }

    function removeRow(id) {
        if (!checkStorage()) return;
        const row = entries.find(item => item.id === id);
        if (!row) return;
        const ok = window.confirm("Remove this saved work day?");
        if (!ok) return;
        selectedDate = ymd(row.dateISO);
        if (!persistEntryState(entries.filter(item => item.id !== id))) return;
        render();
    }

    function getAutoFillPlan() {
        const range = getCurrentCycleRange();
        const today = startOfToday();
        const until = parseInputDate(el.autoFillThrough.value);
        const days = [];
        const incomplete = new Set();
        const existingDates = new Set(allEntries().map(row => ymd(row.dateISO)));
        const label = formatRange(range.start, range.end);
        if (!until || !isInRange(until, range) || until > today) {
            return { days, message: `Choose a date in the current cycle (${label}), no later than today.` };
        }

        for (const day of datesBetween(range.start, until)) {
            const date = ymd(day);
            if (existingDates.has(date) || isAutoHoliday(day) || specialHolidayNotice(day)) continue;
            const template = settings.weekTemplate[day.getDay()];
            if (!template?.start && !template?.end) continue;
            if (parseTime(template.start) === null || parseTime(template.end) === null || template.start === template.end) {
                incomplete.add(formatDate(day, { weekday: "long" }));
                continue;
            }
            days.push({ date, start: template.start, end: template.end });
        }

        const cutoff = formatDate(until, { month: "short", day: "numeric", year: "numeric" });
        const planned = days.length
            ? `${days.length} workday${days.length === 1 ? "" : "s"} to add through ${cutoff}.`
            : `No workdays to add through ${cutoff}.`;
        const skipped = incomplete.size
            ? ` Skipped ${[...incomplete].join(", ")}: save a start and a different end time, then try again.`
            : "";
        return { days, message: `Current cycle: ${label}. ${planned}${skipped}` };
    }

    function updateAutoFillPreview() {
        const plan = getAutoFillPlan();
        el.autoFillPreview.textContent = plan.message;
        el.autoFillDatesDisclosure.hidden = !plan.days.length;
        el.autoFillDates.textContent = plan.days.map(({ date }) =>
            formatDate(date, { day: "numeric", month: "short" })).join(", ");
        return plan;
    }

    function resetAutoFillDate() {
        const range = getCurrentCycleRange();
        el.autoFillThrough.min = ymd(range.start);
        el.autoFillThrough.max = ymd(startOfToday());
        el.autoFillThrough.value = el.autoFillThrough.max;
        updateAutoFillPreview();
    }

    function autoFillCycle() {
        if (!checkStorage()) return;
        const { days, message } = updateAutoFillPreview();
        if (!days.length) return;

        const ok = window.confirm(`${message} Existing days will be kept. Add these entries as worked?`);
        if (!ok) return;

        const generated = days.map(({ date, start, end }) => entryFromValues({
            date, start, end,
            breakMin: settings.defaultBreak,
            isHoliday: false,
            holidayWorked: false,
            paidOff: false,
            applyOvertime: true,
            overrides: { useGlobal: true }
        }));
        if (!persistEntryState([...entries, ...generated])) return;
        render();
        updateAutoFillPreview();
    }

    function setEditOverrides(row) {
        const useGlobal = !(row.overrides && row.overrides.useGlobal === false);
        el.ed_useGlobal.checked = useGlobal;
        el.ed_overrides.hidden = useGlobal;
        const o = row.overrides || {};
        el.ed_hourly.value = o.hourly ?? "";
        el.ed_otTh.value = o.otThreshold ?? "";
        el.ed_otMul.value = o.otMultiplier ?? "";
        el.ed_sunMul.value = o.sundayMultiplier ?? "";
        el.ed_holMul.value = o.holidayMultiplier ?? "";
    }

    function openEdit(id) {
        if (!checkStorage()) return;
        const row = entries.find(item => item.id === id);
        if (!row) return;
        selectedDate = ymd(row.dateISO);
        el.editSheetTitle.textContent = "Edit Day";
        el.ed_id.value = row.id;
        el.ed_date.value = ymd(row.dateISO);
        el.ed_holiday.checked = !!row.isHoliday || isAutoHoliday(row.dateISO);
        el.ed_holidayWorked.checked = !!row.holidayWorked;
        el.ed_holidayPayEnabled.checked = row.holidayPayEnabled !== false;
        el.ed_start.value = row.start || "";
        el.ed_end.value = row.end || "";
        el.ed_break.value = row.breakMin ?? settings.defaultBreak;
        el.ed_paidOff.checked = !!row.paidOff;
        el.ed_applyOt.checked = usesOvertime(row);
        window.WorkPayDayChoices.restore("ed", row);
        syncSpecialDayControls("edit");
        setEditOverrides(row);
        openSheet(el.editSheet);
        render();
    }

    function openNewEntry(dateStr) {
        const date = parseInputDate(dateStr) || startOfToday();
        const template = settings.weekTemplate[date.getDay()] || { start: "", end: "" };
        el.editSheetTitle.textContent = "Add Day";
        el.ed_id.value = "";
        el.ed_date.value = ymd(date);
        const holiday = isAutoHoliday(date);
        el.ed_holiday.checked = holiday;
        el.ed_holidayWorked.checked = false;
        el.ed_holidayPayEnabled.checked = true;
        el.ed_start.value = holiday ? "" : (template.start || "");
        el.ed_end.value = holiday ? "" : (template.end || "");
        el.ed_break.value = clamp(settings.defaultBreak ?? 60, 0, 24 * 60);
        el.ed_paidOff.checked = false;
        el.ed_applyOt.checked = true;
        window.WorkPayDayChoices.restore("ed", null);
        syncSpecialDayControls("edit");
        setEditOverrides({ overrides: { useGlobal: true } });
        openSheet(el.editSheet);
    }

    function saveEdit(event) {
        event.preventDefault();
        const id = el.ed_id.value;
        const dateStr = el.ed_date.value || ymd(startOfToday());
        const existingIndex = id
            ? entries.findIndex(item => item.id === id)
            : entries.findIndex(item => ymd(item.dateISO) === dateStr);
        const existing = existingIndex >= 0 ? entries[existingIndex] : null;
        const useGlobal = !!el.ed_useGlobal.checked;
        const overrides = useGlobal ? { useGlobal: true } : {
            useGlobal: false,
            hourly: el.ed_hourly.value ? clamp(el.ed_hourly.value, 0, 1e9) : null,
            otThreshold: el.ed_otTh.value ? clamp(el.ed_otTh.value, 0, 24) : null,
            otMultiplier: el.ed_otMul.value ? clamp(el.ed_otMul.value, 1, 10) : null,
            sundayMultiplier: el.ed_sunMul.value ? clamp(el.ed_sunMul.value, 1, 10) : null,
            holidayMultiplier: el.ed_holMul.value ? clamp(el.ed_holMul.value, 1, 10) : null,
            holidayPayMode: existing?.overrides?.holidayPayMode ?? settings.holidayPayMode
        };
        const holiday = !!el.ed_holiday.checked || isAutoHoliday(dateStr);
        const holidayWorked = holiday && !!el.ed_holidayWorked.checked;
        const row = entryFromValues({
            date: dateStr,
            dayChoice: document.getElementById("ed_dayChoice").value,
            notWorking: document.getElementById("ed_dayChoice").value === "not-working",
            start: holiday && !holidayWorked ? "" : (el.ed_start.value || ""),
            end: holiday && !holidayWorked ? "" : (el.ed_end.value || ""),
            breakMin: holiday && !holidayWorked ? 0 : el.ed_break.value,
            isHoliday: holiday,
            holidayWorked,
            holidayPayEnabled: !!el.ed_holidayPayEnabled.checked,
            paidOff: !holiday && !!el.ed_paidOff.checked,
            applyOvertime: !!el.ed_applyOt.checked,
            overrides
        }, existing);

        const nextEntries = [...entries];
        if (existingIndex >= 0) nextEntries[existingIndex] = row;
        else nextEntries.push(row);
        if (!persistEntryState(nextEntries)) return false;

        selectedDate = dateStr;
        if (!isInRange(dateStr, getViewedMonthRange())) {
            setViewedMonth(dateStr);
        }
        closeSheet(el.editSheet);
        render();
    }

    function autoTickHoliday(dateStr) {
        el.qa_holiday.checked = !!dateStr && isAutoHoliday(dateStr);
        el.qa_holidayWorked.checked = false;
        el.qa_holidayPayEnabled.checked = false;
        el.qa_paidOff.checked = false;
        el.qa_applyOt.checked = true;
        window.WorkPayDayChoices.restore("qa", null);
    }

    function prefillQuickAddForDate(dateStr) {
        const date = parseInputDate(dateStr) || startOfToday();
        const template = settings.weekTemplate[date.getDay()] || { start: "", end: "" };
        el.qa_start.value = template.start || "";
        el.qa_end.value = template.end || "";
        el.qa_break.value = clamp(settings.defaultBreak ?? 60, 0, 24 * 60);
    }

    function applyQuickAddDate(dateStr, prefillTimes) {
        if (!dateStr) return;
        el.qa_date.value = dateStr;
        autoTickHoliday(dateStr);
        if (prefillTimes && !el.qa_holiday.checked) prefillQuickAddForDate(dateStr);
        if (el.qa_holiday.checked) {
            el.qa_start.value = "";
            el.qa_end.value = "";
            el.qa_break.value = "0";
        }
        syncSpecialDayControls("quick");
    }

    function syncSpecialDayControls(scope, prefillWorkedTimes = false) {
        const isEdit = scope === "edit";
        const dateField = isEdit ? el.ed_date : el.qa_date;
        const holidayField = isEdit ? el.ed_holiday : el.qa_holiday;
        const workedField = isEdit ? el.ed_holidayWorked : el.qa_holidayWorked;
        const choice = isEdit ? el.ed_holidayChoice : el.qa_holidayChoice;
        const hint = isEdit ? el.ed_holidayHint : el.qa_holidayHint;
        const payField = isEdit ? el.ed_holidayPayEnabled : el.qa_holidayPayEnabled;
        const payControl = isEdit ? el.ed_holidayPayControl : el.qa_holidayPayControl;
        const paidOffField = isEdit ? el.ed_paidOff : el.qa_paidOff;
        const paidOffControl = isEdit ? el.ed_paidOffControl : el.qa_paidOffControl;
        const automaticHoliday = isAutoHoliday(dateField.value);
        const holiday = !!holidayField.checked || automaticHoliday;
        const holidayWorked = holiday && !!workedField.checked;
        payControl.hidden = !holiday || holidayWorked;
        const workTimeFields = isEdit ? el.ed_workTimeFields : el.qa_workTimeFields;
        const applyOtControl = isEdit ? el.ed_applyOtControl : el.qa_applyOtControl;
        const applyOtField = isEdit ? el.ed_applyOt : el.qa_applyOt;

        holidayField.checked = holiday;
        holidayField.disabled = automaticHoliday;
        choice.hidden = !holiday;
        paidOffControl.hidden = holiday;
        if (holiday) paidOffField.checked = false;
        else workedField.checked = false;

        const date = parseInputDate(dateField.value) || startOfToday();
        const template = settings.weekTemplate[date.getDay()] || { start: "", end: "" };
        const ordinarilyWorks = parseTime(template.start) !== null && parseTime(template.end) !== null;
        const normalPaidHours = clamp(settings.otThreshold, 0, 24);
        const doubleAllHours = settings.holidayPayMode === "all-hours";
        payField.disabled = false;
        if (isEdit) el.ed_normalDay.hidden = holiday || date.getDay() === 0;

        if (holiday) {
            if (holidayWorked) {
                hint.textContent = doubleAllHours
                    ? "Worked: every worked hour uses the holiday multiplier, with the SA daily-wage minimum. No separate overtime is added."
                    : ordinarilyWorks
                    ? `Worked: at least a double ${normalPaidHours.toFixed(2)}h day, or ${normalPaidHours.toFixed(2)}h plus your actual worked hours when that is greater. No separate normal overtime premium is added.`
                    : `Worked on a non-scheduled day: ${normalPaidHours.toFixed(2)}h ordinary daily pay plus your actual worked hours. No separate normal overtime premium is added.`;
                if (prefillWorkedTimes) {
                    if (!((isEdit ? el.ed_start : el.qa_start).value)) (isEdit ? el.ed_start : el.qa_start).value = template.start || "";
                    if (!((isEdit ? el.ed_end : el.qa_end).value)) (isEdit ? el.ed_end : el.qa_end).value = template.end || "";
                    if (!((isEdit ? el.ed_break : el.qa_break).value)) (isEdit ? el.ed_break : el.qa_break).value = String(settings.defaultBreak || 0);
                }
            } else {
                hint.textContent = !payField.checked
                    ? "Not worked: holiday pay is excluded from your estimate."
                    : ordinarilyWorks
                    ? `Not worked: WorkPay keeps ${normalPaidHours.toFixed(2)} normal paid hours.`
                    : "Not worked: this is not in your Week Template, so no holiday payment is added.";
            }
        }

        const paidOff = !holiday && !!paidOffField.checked;
        const disableWorkFields = paidOff || (holiday && !holidayWorked);
        const fields = isEdit
            ? [el.ed_start, el.ed_end, el.ed_break]
            : [el.qa_start, el.qa_end, el.qa_break];
        fields.forEach(field => { field.disabled = disableWorkFields; });
        workTimeFields.hidden = disableWorkFields;
        if (!isEdit) el.qa_breakControl.hidden = disableWorkFields;
        applyOtControl.hidden = paidOff || holiday;
        applyOtField.disabled = paidOff || holiday;
        if (holiday) applyOtField.checked = false;
        window.WorkPayDayChoices.sync(isEdit ? "ed" : "qa");
    }

    function setAutoDate() {
        applyQuickAddDate(ymd(startOfToday()), true);
    }

    function submitQuickAdd(event) {
        event.preventDefault();
        const dateStr = el.qa_date.value || ymd(startOfToday());
        let start = el.qa_start.value;
        let end = el.qa_end.value;
        const holiday = !!el.qa_holiday.checked || isAutoHoliday(dateStr);
        const holidayWorked = holiday && !!el.qa_holidayWorked.checked;
        if ((!start || !end) && (!holiday || holidayWorked)) {
            const date = parseInputDate(dateStr) || startOfToday();
            const template = settings.weekTemplate[date.getDay()] || { start: "", end: "" };
            start = start || template.start || "";
            end = end || template.end || "";
        }
        const dayChoice = document.getElementById("qa_dayChoice").value;
        const worked = dayChoice !== "not-working" && (holiday ? holidayWorked : !el.qa_paidOff.checked);
        if (worked && !window.WorkPayDayChoices.confirmEqualWorkTimes(start, end)) return;
        const saved = addRow(
            dateStr,
            start,
            end,
            el.qa_break.value === "" ? (settings.defaultBreak || 0) : el.qa_break.value,
            holiday,
            holidayWorked,
            !holiday && !!el.qa_paidOff.checked,
            !!el.qa_applyOt.checked,
            { useGlobal: true },
            !!el.qa_holidayPayEnabled.checked,
            dayChoice
        );
        if (saved === false) return;
        const nextDate = addDays(dateStr, 1);
        applyQuickAddDate(nextDate ? ymd(nextDate) : ymd(startOfToday()), true);
    }

    function buildRateText(calc) {
        if (calc.notWorking) return "Not working · no pay";
        if (calc.paidOff) return `Paid off base day (${calc.paidHours.toFixed(2)}h)`;
        if (calc.specialType === "holiday") {
            if (!calc.holidayWorked) {
                if (calc.holidayEligibilityReason) return `Public holiday not worked · ${calc.holidayEligibilityReason.toLowerCase()}`;
                return calc.holidayNotWorkedPaid
                    ? "Public holiday not worked · normal day pay"
                    : (!calc.holidayPayEnabled ? "Public holiday not worked · pay excluded" : "Public holiday not worked · not a scheduled day");
            }
            if (calc.holidayRule === "worked-hours-multiplier") return `Public holiday worked · ${calc.multiplier.toFixed(2)}× every worked hour`;
            if (!calc.holidayOrdinaryWorkday) return "Public holiday worked · daily wage plus time worked";
            return calc.holidayRule === "ordinary-day-worked-daily-plus-time"
                ? "Public holiday worked · daily wage plus time worked"
                : `Public holiday worked · at least ${calc.multiplier.toFixed(2)}× daily wage`;
        }
        if (calc.specialType === "sunday") {
            const base = `${calc.usualSunday ? "Usual" : "Occasional"} Sunday x${calc.multiplier.toFixed(2)}`;
            return calc.specialFloorApplied ? `${base} · daily-wage minimum` : `${base} on all hours`;
        }
        if (calc.otH > 0) return `OT x${calc.otMultiplier.toFixed(2)} after ${calc.otThreshold.toFixed(2)}h`;
        if (!calc.usesOvertime) return "Overtime premium off · normal rate on worked hours";
        return "Standard pay";
    }

    function buildPayDetailText(calc) {
        if (calc.paidOff) return `Paid base ${calc.paidHours.toFixed(2)}h`;
        if (calc.holidayNotWorkedPaid) return `Paid normal day ${calc.paidHours.toFixed(2)}h · worked 0.00h`;
        if (calc.specialType === "holiday" && !calc.holidayWorked) return calc.holidayEligibilityReason || "No scheduled holiday pay";
        if (calc.specialType === "holiday" && calc.holidayWorked) {
            if (calc.holidayRule === "worked-hours-multiplier") return `Worked ${calc.specialH.toFixed(2)}h × ${calc.multiplier.toFixed(2)} · no separate OT`;
            if (!calc.holidayOrdinaryWorkday || calc.holidayRule === "ordinary-day-worked-daily-plus-time") {
                return `Normal-day base ${calc.ordinaryDailyHours.toFixed(2)}h + worked ${calc.specialH.toFixed(2)}h`;
            }
            return `Double-day minimum ${(calc.ordinaryDailyHours * calc.multiplier).toFixed(2)}h equivalent · worked ${calc.specialH.toFixed(2)}h`;
        }
        if (calc.hours <= 0) return "No hours";
        if (calc.specialH > 0) return `Special ${calc.specialH.toFixed(2)}h`;
        if (calc.otH > 0) return `Normal ${calc.normalH.toFixed(2)}h + OT ${calc.otH.toFixed(2)}h`;
        return `Normal ${calc.normalH.toFixed(2)}h`;
    }

    function renderCalendar(container, range, rows, selected, onSelect) {
        container.textContent = "";
        const today = ymd(startOfToday());
        for (const date of calendarDatesForRange(range)) {
            const dateStr = ymd(date);
            if (!isInRange(date, range)) {
                container.appendChild(make("div", "calendar-cell blank"));
                continue;
            }

            const summary = summarizeDate(dateStr, rows);
            const btn = make("button", "calendar-cell");
            btn.type = "button";
            btn.dataset.date = dateStr;
            const dayLabel = formatDate(dateStr, { weekday: "long", month: "long", day: "numeric" });
            const descriptions = [`Open ${dayLabel}`];
            if (summary.shiftKind) descriptions.push(SHIFT_LABELS[summary.shiftKind]);
            if (summary.specialHolidayNotice) descriptions.push(summary.specialHolidayNotice);
            btn.setAttribute("aria-label", descriptions.join(". "));
            if (summary.worked) btn.classList.add("is-worked");
            else if (summary.paidOff) btn.classList.add("is-paid-off");
            else btn.classList.add("is-off");
            if (summary.sunday) btn.classList.add("is-sunday");
            if (summary.holiday || summary.specialHolidayNotice) btn.classList.add("is-holiday");
            if (dateStr === today) btn.classList.add("is-today");
            if (dateStr === selected) btn.classList.add("is-selected");

            btn.appendChild(make("span", "day-num", String(date.getDate())));
            if (summary.shiftKind) {
                btn.classList.add(`shift-${summary.shiftKind}`);
                const marker = make("span", "shift-mark");
                marker.appendChild(shiftIcon(summary.shiftKind));
                btn.appendChild(marker);
            }
            let bottomText = "";
            if (summary.amount > 0) bottomText = cellMoney(summary.amount);
            else if (summary.holiday || summary.specialHolidayNotice) bottomText = "Holiday";
            else if (summary.sunday) bottomText = "Sunday";
            btn.appendChild(make("span", "day-pay", bottomText));
            btn.addEventListener("click", () => onSelect(dateStr, summary));
            container.appendChild(btn);
        }
    }

    function appendDetailRow(parent, label, value) {
        const row = make("div", "detail-row");
        row.appendChild(make("span", "", label));
        row.appendChild(make("strong", "", value));
        parent.appendChild(row);
    }

    function appendEntryDetails(parent, row, label) {
        const calc = calcRow(row);
        if (label) parent.appendChild(make("h3", "", label));
        const kind = shiftKind(row, calc);
        if (kind) appendDetailRow(parent, "Shift", SHIFT_LABELS[kind]);
        const review = shiftReviewMessage(row);
        if (review) appendDetailRow(parent, "Review this shift", review);
        const savedPeriod = differingSavedPeriod(row);
        if (savedPeriod) appendDetailRow(parent, "Archived period", savedPeriod);
        if (calc.paidOff) {
            appendDetailRow(parent, "Type", "Paid off day");
            appendDetailRow(parent, "Worked hours", "0.00h");
            appendDetailRow(parent, "Paid base", `${calc.paidHours.toFixed(2)}h`);
            appendDetailRow(parent, "Pay rule", buildRateText(calc));
            appendDetailRow(parent, "Pay", money(calc.amount));
            return;
        }
        if (calc.specialType === "holiday" && !calc.holidayWorked) {
            appendDetailRow(parent, "Type", "Public holiday · not worked");
            appendDetailRow(parent, "Normally scheduled", calc.holidayOrdinaryWorkday ? "Yes" : "No");
            appendDetailRow(parent, "Worked hours", "0.00h");
            appendDetailRow(parent, "Pay rule", buildRateText(calc));
            appendDetailRow(parent, "Pay", money(calc.amount));
            return;
        }
        appendDetailRow(parent, "Time", `${row.start || "-"} to ${row.end || "-"}`);
        appendDetailRow(parent, "Break", `${row.breakMin ?? 0} min`);
        appendDetailRow(parent, "Hours", `${calc.hours.toFixed(2)}h`);
        appendDetailRow(parent, "Pay rule", buildRateText(calc));
        appendDetailRow(parent, "Breakdown", buildPayDetailText(calc));
        appendDetailRow(parent, "Pay", money(calc.amount));
    }

    function requestDateEdit(dateStr) {
        document.dispatchEvent(new CustomEvent("workpay:edit-date", {
            detail: { date: dateStr }
        }));
    }

    function renderSelectedDay(range, rows) {
        if (!selectedDate || !isInRange(selectedDate, range)) {
            const today = ymd(startOfToday());
            selectedDate = isInRange(today, range) ? today : ymd(range.start);
        }

        const summary = summarizeDate(selectedDate, rows);
        const editable = isEditableDate(selectedDate) && summary.rows.every(row => isActiveRow(row));
        el.selectedDayPanel.textContent = "";

        const top = make("div", "selected-day-top");
        const titleWrap = make("div");
        titleWrap.appendChild(make("h3", "", formatDate(selectedDate, {
            weekday: "long",
            month: "long",
            day: "numeric",
            year: "numeric"
        })));
        const labels = [];
        if (summary.holiday && summary.holidayWorked) labels.push("Holiday worked");
        else if (summary.holidayNotWorkedPaid) labels.push("Holiday not worked · normal pay");
        else if (summary.holiday) labels.push("Holiday not worked");
        else if (summary.worked) labels.push("Worked");
        else if (summary.paidOff) labels.push("Paid off");
        else labels.push("Not worked");
        if (summary.sunday) labels.push("Sunday");
        if (summary.holiday && !labels.some(label => label.startsWith("Holiday"))) labels.push("Holiday");
        titleWrap.appendChild(make("p", "", labels.join(" / ")));
        top.appendChild(titleWrap);
        top.appendChild(make("div", "selected-total", money(summary.amount)));
        el.selectedDayPanel.appendChild(top);

        if (summary.specialHolidayNotice) {
            el.selectedDayPanel.appendChild(make("p", "helper",
                `${summary.specialHolidayNotice}. Edit this day if holiday pay applies. Saved pay is not changed automatically.`));
        }

        const details = make("div", "detail-grid");
        if (summary.rows.length) {
            summary.rows.forEach((row, index) => {
                appendEntryDetails(details, row, summary.rows.length > 1 ? `Shift ${index + 1}` : "");
            });
        } else {
            appendDetailRow(details, "Saved work", "None");
            appendDetailRow(details, "Expected type", summary.holiday ? "Holiday" : (summary.sunday ? "Sunday" : "Normal day"));
        }
        el.selectedDayPanel.appendChild(details);

        if (editable) {
            const actions = make("div", "selected-actions");
            const primary = make("button", "btn-primary", summary.rows.length ? "Edit Day" : "Add Work");
            primary.type = "button";
            primary.addEventListener("click", () => {
                if (summary.rows.length) openEdit(summary.rows[0].id);
                else openNewEntry(selectedDate);
            });
            actions.appendChild(primary);

            el.selectedDayPanel.appendChild(actions);
        } else if (summary.rows.length) {
            const actions = make("div", "selected-actions");
            const editPast = make("button", "btn-primary", "Edit Past Day");
            editPast.type = "button";
            editPast.addEventListener("click", () => requestDateEdit(selectedDate));
            actions.appendChild(editPast);
            el.selectedDayPanel.appendChild(actions);
            el.selectedDayPanel.appendChild(make("p", "helper", "Editing keeps the original saved rates unless you choose different per-day settings."));
        } else {
            el.selectedDayPanel.appendChild(make("p", "helper", "No saved entry exists for this older date."));
        }
    }

    function handleCalendarSelect(dateStr, summary) {
        selectedDate = dateStr;
        const range = getViewedMonthRange();
        const rows = rowsForViewedMonth(range);
        const editable = isEditableDate(dateStr) && summary.rows.every(row => isActiveRow(row));
        renderCalendar(el.cycleCalendar, range, rows, selectedDate, handleCalendarSelect);
        renderSelectedDay(range, rows);
        if (!summary.saved && editable) openNewEntry(dateStr);
    }

    function cycleProgress(range) {
        const days = datesBetween(range.start, range.end);
        const today = startOfToday();
        let elapsed = 0;
        if (today > range.end) {
            elapsed = days.length;
        } else if (today >= range.start) {
            const todayIndex = days.findIndex(day => ymd(day) === ymd(today));
            elapsed = todayIndex < 0 ? 0 : todayIndex + 1;
        }

        return {
            percent: days.length ? Math.max(0, Math.min(100, Math.round((elapsed / days.length) * 100))) : 0,
            remainingDays: Math.max(0, days.length - elapsed)
        };
    }

    function renderDashboard() {
        const currentRange = getCurrentCycleRange();
        const viewedMonthRange = getViewedMonthRange();
        const viewedCycleRange = getViewedCycleRange();
        const viewedMonthRows = rowsForViewedMonth(viewedMonthRange);
        const viewedCycleRows = rowsForViewedCycle(viewedCycleRange);
        const monthStats = summarizeRows(viewedMonthRows);
        const basicMonthStats = summarizeBasicRows(viewedMonthRows);
        const cycleStats = summarizeRows(viewedCycleRows);
        const progress = cycleProgress(viewedCycleRange);
        const viewedMonthName = monthName(viewedMonthAnchor);
        const currentMonth = cycleKey(viewedMonthRange) === cycleKey(currentRange);
        const currentCycle = cycleKey(viewedCycleRange) === cycleKey(currentRange);
        const paidOffDays = viewedMonthRows.filter(row => row.paidOff).length;
        const cycleLabel = `Cycle ${viewedCycleRange.start.getDate()}->${viewedCycleRange.end.getDate()}`;

        el.monthTotalLabel.textContent = "Basic Salary";
        el.monthTotal.textContent = money(basicMonthStats.amount);
        el.cycleTotal.textContent = money(cycleStats.amount);
        el.cycleWindow.textContent = cycleLabel;
        el.cycleTitle.textContent = formatRange(viewedCycleRange.start, viewedCycleRange.end);
        el.cycleSubtitle.textContent = currentCycle
            ? `${progress.remainingDays} day${progress.remainingDays === 1 ? "" : "s"} left in this cycle. Tap a calendar date to add or inspect a day.`
            : `${viewedMonthName} pay month runs ${formatRange(viewedMonthRange.start, viewedMonthRange.end)}.`;
        const missingCount = viewedCycleRows.filter(row => missingWorkTimeMessage(row)).length;
        const overnightCount = viewedCycleRows.filter(row => !missingWorkTimeMessage(row) && overnightReviewMessage(row)).length;
        const reviewCount = missingCount + overnightCount;
        el.cycleReviewNotice.hidden = reviewCount === 0;
        const reasons = missingCount && overnightCount ? "with missing times or overnight special-day pay"
            : missingCount ? "with missing times" : "with overnight special-day pay";
        el.cycleReviewNotice.textContent = reviewCount
            ? `Review ${reviewCount} saved shift${reviewCount === 1 ? "" : "s"} ${reasons} before using this pay estimate.`
            : "";
        const archives = archivedCyclesByRow();
        const mismatchedRows = viewedCycleRows.filter(row => differingArchivedRange(row, archives.get(row)));
        const overlappingArchive = history.some(cycle => {
            const range = archiveRange(cycle);
            return range.start && range.end && range.start <= viewedCycleRange.end && range.end >= viewedCycleRange.start
                && cycle.entries.some(row => differingArchivedRange(row, range));
        });
        const hasPeriodDifference = mismatchedRows.length > 0 || overlappingArchive;
        el.cycleArchiveNotice.hidden = !hasPeriodDifference;
        el.cycleArchiveNotice.textContent = hasPeriodDifference
            ? "Calendar totals use your current cycle dates, not the original archived periods."
                + (mismatchedRows.length ? ` This view includes ${mismatchedRows.length} archived entr${mismatchedRows.length === 1 ? "y" : "ies"} (${money(summarizeRows(mismatchedRows).amount)}) from other saved periods.` : "")
                + " See Archived Cycle in the CSV for payslip comparisons."
            : "";
        el.cycleWorkDays.textContent = `${cycleStats.workedDays} day${cycleStats.workedDays === 1 ? "" : "s"}`;
        el.cycleHours.textContent = `${cycleStats.hours.toFixed(2)}h`;
        el.cycleAverage.textContent = money(cycleStats.average);
        el.cycleProgressText.textContent = `${progress.percent}% complete`;
        el.cycleProgressBar.style.width = `${progress.percent}%`;

        el.monthPicker.value = monthInputValue(viewedMonthAnchor);
        el.calendarRangeLabel.textContent = `${currentMonth ? "This pay month" : `${viewedMonthName} pay month`}: ${formatRange(viewedMonthRange.start, viewedMonthRange.end)} / ${money(basicMonthStats.amount)} basic salary / ${money(cycleStats.amount)} full cycle pay / ${viewedMonthRows.length} saved entr${viewedMonthRows.length === 1 ? "y" : "ies"} / ${monthStats.workedDays} worked / ${paidOffDays} paid off.`;
    }

    function renderAllTimeSummary() {
        const stats = summarizeRows(allEntries());
        el.allTimeMoney.textContent = money(stats.amount);
        el.allTimeHours.textContent = `${stats.hours.toFixed(2)}h`;
        el.allTimeNormalHours.textContent = `${stats.normalHours.toFixed(2)}h`;
        el.allTimeOvertimeHours.textContent = `${stats.overtimeHours.toFixed(2)}h`;
        el.allTimeSpecialHours.textContent = `${stats.specialHours.toFixed(2)}h`;
        el.allTimeDays.textContent = `${stats.workedDays} day${stats.workedDays === 1 ? "" : "s"}`;
        el.allTimeEntries.textContent = String(stats.entriesCount);
        el.allTimeAverageDay.textContent = money(stats.average);
        el.allTimeAverageMonth.textContent = money(stats.monthAverage);
    }

    function renderEntries() {
        const range = getViewedMonthRange();
        const rows = rowsForViewedMonth(range).sort(compareEntriesDesc);
        const stats = summarizeRows(rows);
        const paidOffDays = rows.filter(row => row.paidOff).length;
        const name = monthName(viewedMonthAnchor);
        const currentMonth = cycleKey(range) === cycleKey(getCurrentCycleRange());
        const hasEditableDays = datesBetween(range.start, range.end).some(day => isEditableDate(day));

        el.list.textContent = "";
        el.entryListTitle.textContent = `${currentMonth ? "Current Pay Month" : `${name} Pay Month`} Days`;
        el.entryCount.textContent = rows.length
            ? `${money(stats.amount)} full pay / ${rows.length} saved entr${rows.length === 1 ? "y" : "ies"} / ${stats.workedDays} worked / ${paidOffDays} paid off / ${stats.hours.toFixed(2)}h`
            : `No saved days for ${name}.`;

        if (!rows.length) {
            el.list.appendChild(make("div", "empty-state", hasEditableDays
                ? "Tap a date on the calendar to add your first work day for this month."
                : "No work was recorded for this older month."));
            return;
        }

        for (const row of rows) {
            el.list.appendChild(buildCard(row, isActiveRow(row)));
        }
    }

    function buildCard(row, editable = true) {
        const node = document.importNode(el.tpl.content, true);
        const date = toDate(row.dateISO);
        const calc = calcRow(row);
        node.querySelector(".dayname").textContent = date.toLocaleDateString(undefined, { weekday: "long" });
        node.querySelector(".datestr").textContent = date.toLocaleDateString(undefined, {
            year: "numeric",
            month: "short",
            day: "numeric"
        });
        node.querySelector(".amount").textContent = money(calc.amount);
        node.querySelector(".rate").textContent = buildRateText(calc);
        if (calc.notWorking) {
            node.querySelector(".start").textContent = "Not working";
            node.querySelector(".end").textContent = "No pay";
            node.querySelector(".break").textContent = "Worked 0.00h";
            node.querySelector(".hours").textContent = money(0);
        } else if (calc.paidOff) {
            node.querySelector(".start").textContent = "Paid off";
            node.querySelector(".end").textContent = `Base ${calc.paidHours.toFixed(2)}h`;
            node.querySelector(".break").textContent = "Worked 0.00h";
            node.querySelector(".hours").textContent = money(calc.amount);
            node.querySelector(".paid-off").classList.remove("hide");
        } else if (calc.specialType === "holiday" && !calc.holidayWorked) {
            node.querySelector(".start").textContent = "Holiday not worked";
            node.querySelector(".end").textContent = calc.holidayNotWorkedPaid ? "Normal pay kept" : (calc.holidayEligibilityReason || "No holiday pay");
            node.querySelector(".break").textContent = "Worked 0.00h";
            node.querySelector(".hours").textContent = money(calc.amount);
        } else {
            node.querySelector(".start").textContent = `Start ${row.start || "-"}`;
            node.querySelector(".end").textContent = `End ${row.end || "-"}`;
            node.querySelector(".break").textContent = `Break ${row.breakMin ?? 0}m`;
            node.querySelector(".hours").textContent = `${calc.hours.toFixed(2)}h`;
        }

        const kind = shiftKind(row, calc);
        if (kind) {
            const chip = make("span", `chip shift-chip shift-${kind}`);
            chip.appendChild(shiftIcon(kind));
            chip.appendChild(document.createTextNode(SHIFT_LABELS[kind]));
            node.querySelector(".entry-mid").prepend(chip);
        }
        const payDetail = node.querySelector(".paydetail");
        payDetail.textContent = buildPayDetailText(calc);
        payDetail.classList.remove("hide");

        if (isSunday(row.dateISO)) node.querySelector(".sunday").classList.remove("hide");
        if (row.isHoliday || isAutoHoliday(row.dateISO)) node.querySelector(".holiday").classList.remove("hide");

        const review = shiftReviewMessage(row);
        const notice = node.querySelector(".entry-review");
        notice.hidden = !review;
        if (review) notice.textContent = `${review}. Review this shift before relying on its pay estimate.`;

        const savedPeriod = differingSavedPeriod(row);
        const archiveNotice = node.querySelector(".entry-archive");
        archiveNotice.hidden = !savedPeriod;
        if (savedPeriod) archiveNotice.textContent = `Archived period: ${savedPeriod}`;

        const actions = node.querySelector(".entry-actions");
        if (editable) {
            node.querySelector(".edit").addEventListener("click", () => openEdit(row.id));
            node.querySelector(".remove").addEventListener("click", () => removeRow(row.id));
        } else {
            node.querySelector(".edit").textContent = "Edit Past Day";
            node.querySelector(".edit").addEventListener("click", () => requestDateEdit(ymd(row.dateISO)));
            node.querySelector(".remove").remove();
        }
        return node;
    }

    function render() {
        const range = getViewedMonthRange();
        archiveCompletedCycles();
        const rows = rowsForViewedMonth(range);
        if (!selectedDate || !isInRange(selectedDate, range)) {
            const today = ymd(startOfToday());
            selectedDate = isInRange(today, range) ? today : ymd(range.start);
        }
        renderDashboard();
        renderAllTimeSummary();
        renderCalendar(el.cycleCalendar, range, rows, selectedDate, handleCalendarSelect);
        renderSelectedDay(range, rows);
        renderEntries();
        document.dispatchEvent(new CustomEvent("workpay:rendered"));
    }

    function csvCell(value) {
        let text = String(value ?? "");
        if (/^[=+\-@]/.test(text)) text = `'${text}`;
        return `"${text.replace(/"/g, '""')}"`;
    }

    function exportCsv() {
        if (!checkStorage()) return;
        const headers = [
            "Cycle",
            "Date",
            "Day",
            "Start",
            "End",
            "Break(min)",
            "Holiday",
            "HolidayStatus",
            "NormallyScheduledHoliday",
            "UnworkedHolidayPayEnabled",
            "PaidOff",
            "AutoOT",
            "NormalHours",
            "OTHours",
            "SpecialHours",
            "PaidBaseHours",
            "SpecialType",
            "DayPay",
            "Review",
            "Archived Cycle"
        ];
        const archives = archivedCyclesByRow();
        const rows = allEntries().sort(compareEntriesDesc).map(row => {
            const d = toDate(row.dateISO);
            const range = getCycleRange(row.dateISO, settings.cycleStartDay);
            const calc = calcRow(row);
            const autoOt = calc.specialType || calc.paidOff ? "N/A" : (usesOvertime(row) ? "Yes" : "No");
            const archived = archives.get(row);
            return [
                formatRange(range.start, range.end),
                ymd(row.dateISO),
                d.toLocaleDateString(undefined, { weekday: "short" }),
                row.start || "",
                row.end || "",
                row.breakMin ?? 0,
                (row.isHoliday || isAutoHoliday(row.dateISO)) ? "Yes" : "No",
                calc.specialType === "holiday" ? (calc.holidayWorked ? "Worked" : "Not worked") : "N/A",
                calc.specialType === "holiday" ? (calc.holidayOrdinaryWorkday ? "Yes" : "No") : "N/A",
                calc.specialType === "holiday" && !calc.holidayWorked ? (calc.holidayPayEnabled ? "Yes" : "No") : "N/A",
                row.paidOff ? "Yes" : "No",
                autoOt,
                calc.normalH.toFixed(2),
                calc.otH.toFixed(2),
                calc.specialH.toFixed(2),
                calc.paidHours.toFixed(2),
                calc.specialType || "normal",
                calc.amount.toFixed(2),
                shiftReviewMessage(row),
                archived ? formatRange(archived.start, archived.end) : ""
            ].map(csvCell).join(",");
        });
        const csv = [headers.map(csvCell).join(","), ...rows].join("\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "workpay-timesheet.csv";
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    el.openHelpBtn.addEventListener("click", () => openSheet(el.helpSheet));
    el.closeHelpBtn.addEventListener("click", () => closeSheet(el.helpSheet));

    el.openSettingsBtn.addEventListener("click", () => {
        syncSettingsToForm();
        resetAutoFillDate();
        openSheet(el.settingsSheet);
    });
    el.closeSettingsBtn.addEventListener("click", () => closeSheet(el.settingsSheet));
    el.settingsForm.addEventListener("submit", event => {
        event.preventDefault();
        if (!saveSettingsFromForm()) return;
        archiveCompletedCycles();
        closeSheet(el.settingsSheet);
        render();
    });
    el.autoFillThrough.addEventListener("input", updateAutoFillPreview);
    el.autoFillCycleBtn.addEventListener("click", autoFillCycle);

    el.ed_useGlobal.addEventListener("change", () => {
        el.ed_overrides.hidden = !!el.ed_useGlobal.checked;
    });
    el.ed_cancel.addEventListener("click", () => closeSheet(el.editSheet));
    el.closeEditBtn.addEventListener("click", () => closeSheet(el.editSheet));
    el.editForm.addEventListener("submit", saveEdit);
    el.ed_paidOff.addEventListener("change", () => syncSpecialDayControls("edit"));
    el.ed_holiday.addEventListener("change", () => {
        el.ed_holidayWorked.checked = false;
        el.ed_paidOff.checked = false;
        window.WorkPayDayChoices.restore("ed", null);
        syncSpecialDayControls("edit");
    });
    el.ed_holidayPayEnabled.addEventListener("change", () => syncSpecialDayControls("edit"));
    el.ed_holidayWorked.addEventListener("change", () => syncSpecialDayControls("edit", true));
    el.ed_date.addEventListener("change", () => {
        if (!el.ed_id.value || isAutoHoliday(el.ed_date.value)) {
            el.ed_holiday.checked = isAutoHoliday(el.ed_date.value);
        }
        el.ed_holidayWorked.checked = false;
        el.ed_paidOff.checked = false;
        window.WorkPayDayChoices.restore("ed", null);
        syncSpecialDayControls("edit");
    });

    el.qa_editDate.addEventListener("click", () => {
        const isDisabled = el.qa_date.disabled;
        el.qa_date.disabled = !isDisabled;
        if (!isDisabled) setAutoDate();
    });
    el.qa_date.addEventListener("change", () => {
        autoTickHoliday(el.qa_date.value);
        if (el.qa_holiday.checked) {
            el.qa_start.value = "";
            el.qa_end.value = "";
            el.qa_break.value = "0";
        } else {
            prefillQuickAddForDate(el.qa_date.value);
        }
        syncSpecialDayControls("quick");
    });
    el.qa_paidOff.addEventListener("change", () => syncSpecialDayControls("quick"));
    el.qa_holiday.addEventListener("change", () => {
        el.qa_holidayWorked.checked = false;
        window.WorkPayDayChoices.restore("qa", null);
        syncSpecialDayControls("quick");
    });
    el.qa_holidayPayEnabled.addEventListener("change", () => syncSpecialDayControls("quick"));
    el.qa_holidayWorked.addEventListener("change", () => syncSpecialDayControls("quick", true));
    el.qa_form.addEventListener("submit", submitQuickAdd);
    el.fabExport.addEventListener("click", exportCsv);
    el.prevMonthBtn.addEventListener("click", () => moveViewedMonth(-1));
    el.nextMonthBtn.addEventListener("click", () => moveViewedMonth(1));
    el.calendarTodayBtn.addEventListener("click", showCurrentMonth);
    el.monthPicker.addEventListener("change", () => jumpToMonth(el.monthPicker.value));

    // Guard at capture time, before other scripts modify preferences or markers.
    document.addEventListener("submit", event => {
        if ([el.qa_form, el.editForm, el.settingsForm].includes(event.target) && !checkStorage()) {
            event.preventDefault();
            event.stopImmediatePropagation();
        }
    }, true);

    document.addEventListener("workpay:data-changed", () => {
        // Only dispatched after a successful same-document write (historical
        // editor, explicit backup restore or break preference normalization).
        expectedStorage = readStorageSnapshot();
        settings = normalizeSettings(loadSettings());
        entries = loadEntries();
        history = loadHistory();
        checkStorage(true);
        render();
    });

    (function init() {
        settings = normalizeSettings(settings);
        entries = normalizeEntries(entries);
        history = normalizeHistory(history);
        saveSettings();
        el.qa_applyOt.checked = true;
        setAutoDate();
        syncSpecialDayControls("quick");
        setViewedMonth(startOfToday());
        render();
        resetAutoFillDate();
    })();
})();
