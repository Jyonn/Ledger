// 杂项工具：uid / fmtInt / todayISO / ym / signLabel

export const uid = () =>
    Math.random().toString(36).slice(2) + Date.now().toString(36);

export const fmtInt = (n: number) =>
    new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(
        Math.round(n)
    );

export const todayISO = () => new Date().toISOString().slice(0, 10);

export const ym = (d?: string) => (d || "").slice(0, 7); // YYYY-MM

export const signLabel = (t: "expense" | "income") =>
    t === "expense" ? "支出" : "收入";

// ✅ 新增：YYYY-MM-DD -> MM/dd（无日期时返回空串）
export const fmtDateShort = (d?: string) =>
    d && d.length >= 10 ? `${d.slice(5, 7)}/${d.slice(8, 10)}` : "";
