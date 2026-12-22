/* Work dates are calendar days, not instants. Legacy timestamps retain their
   existing local interpretation until the user explicitly edits the day. */
(function () {
    "use strict";

    const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

    function parseKey(value) {
        if (typeof value !== "string" || !DATE_KEY.test(value)) return null;
        const [year, month, day] = value.split("-").map(Number);
        const date = new Date(0);
        date.setHours(0, 0, 0, 0);
        date.setFullYear(year, month - 1, day);
        return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
    }

    function toDate(value) {
        if (typeof value === "string" && DATE_KEY.test(value)) return parseKey(value);
        if (!(value instanceof Date) && typeof value !== "string" && typeof value !== "number") return null;
        const date = new Date(value);
        if (!Number.isFinite(date.getTime())) return null;
        date.setHours(0, 0, 0, 0);
        return date;
    }

    function key(value) {
        const date = toDate(value);
        if (!date) return "";
        return [
            String(date.getFullYear()).padStart(4, "0"),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");
    }

    window.WorkPayDates = Object.freeze({ parseKey, toDate, key });
})();
