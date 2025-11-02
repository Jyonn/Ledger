import React, { useEffect, useMemo, useState, useRef } from "react";
import "./index.css"; // Tailwind v4: 在 index.css 中 `@import "tailwindcss"`

// ========================= Types =========================
type Asset = { id: string; name: string; note?: string };
type Category = { id: string; name: string; emoji: string; type: "expense" | "income"; note?: string };
type Txn = {
    id: string;
    date: string; // YYYY-MM-DD
    amount: number; // 整数金额；type 决定收/支
    type: "expense" | "income";
    categoryId: string;
    plannedAssetId: string; // 计划使用资产
    actualAssetId: string; // 实际使用资产
    note?: string;
};
type Transfer = {
    id: string;
    date: string;       // YYYY-MM-DD
    fromAssetId: string;
    toAssetId: string;
    amount: number;
    kind: "settlement" | "normal";
    note?: string;
};

type AppState = {
    assets: Asset[];
    categories: Category[];
    txns: Txn[];
    transfers: Transfer[];
};

const STORAGE_KEY = "ledger_app_state_v1";

// ========================= Helpers =========================
const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
const fmtInt = (n: number) => new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(Math.round(n));
const todayISO = () => new Date().toISOString().slice(0, 10);
const ym = (d?: string) => (d || "").slice(0, 7); // YYYY-MM
const signLabel = (t: "expense"|"income") => t === "expense" ? "支出" : "收入";

// —— Alt + a/b/c… 在 select 展开时也能定位 ——
function useAltHotkeySelect(
    ref: React.RefObject<HTMLSelectElement>,
    options: { value: string; label: string; hotkey?: string }[]
) {
    useEffect(() => {
        function onKey(e: KeyboardEvent) {
            const el = ref.current;
            if (!el) return;
            if (document.activeElement !== el) return;
            const k = e.key.toLowerCase();
            if (!e.altKey || k.length !== 1 || k < "a" || k > "z") return;
            const hit = options.find(o => o.hotkey === k);
            if (hit) {
                e.preventDefault();
                e.stopPropagation();
                el.value = hit.value;
                el.dispatchEvent(new Event("change", { bubbles: true }));
            }
        }
        window.addEventListener("keydown", onKey, { capture: true });
        return () => window.removeEventListener("keydown", onKey, { capture: true } as any);
    }, [ref, options]);
}

// ========================= Default =========================
const DEFAULT_CATEGORIES: Category[] = [
    { id: uid(), name: "餐饮", emoji: "🍜", type: "expense" },
    { id: uid(), name: "交通", emoji: "🚌", type: "expense" },
    { id: uid(), name: "购物", emoji: "🛍️", type: "expense" },
    { id: uid(), name: "转账", emoji: "🔁", type: "expense" },
    { id: uid(), name: "工资", emoji: "💼", type: "income" },
    { id: uid(), name: "红包", emoji: "🧧", type: "income" },
];

const DEFAULT_STATE: AppState = {
    assets: [
        { id: uid(), name: "现金" },
        { id: uid(), name: "银行卡" },
    ],
    categories: DEFAULT_CATEGORIES,
    txns: [],
    transfers: [],
};

// ========================= Main App =========================
export default function App() {
    const [state, setState] = useState<AppState>(() => {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
            try {
                const data = JSON.parse(raw) as Partial<AppState>;
                return {
                    assets: data.assets ?? DEFAULT_STATE.assets,
                    categories: data.categories ?? DEFAULT_STATE.categories,
                    txns: data.txns ?? [],
                    transfers: data.transfers ?? [],
                };
            } catch {}
        }
        return DEFAULT_STATE;
    });

    const [tab, setTab] = useState<"overview" | "assets" | "txns" | "categories" | "io" | "reconcile">("overview");
    const [focusTransferTick, setFocusTransferTick] = useState(0);

    // HTML Title
    useEffect(() => { document.title = "记账本·Ledger"; }, []);

    // 持久化
    useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }, [state]);

    // 计算余额：按“实际资产”记收支 + 转移净额
    const assetBalances = useMemo(() => {
        const map: Record<string, number> = {};
        state.assets.forEach(a => (map[a.id] = 0));
        state.txns.forEach(t => {
            const sign = t.type === "income" ? 1 : -1;
            if (t.actualAssetId) map[t.actualAssetId] = (map[t.actualAssetId] ?? 0) + sign * t.amount;
        });
        state.transfers.forEach(tr => {
            if (!tr.fromAssetId || !tr.toAssetId || tr.fromAssetId === tr.toAssetId) return;
            map[tr.fromAssetId] = (map[tr.fromAssetId] ?? 0) - Math.abs(tr.amount);
            map[tr.toAssetId]   = (map[tr.toAssetId]   ?? 0) + Math.abs(tr.amount);
        });
        return map;
    }, [state.assets, state.txns, state.transfers]);

    // ====== 资产 ======
    function addAsset(name: string, note?: string) {
        setState(s => ({ ...s, assets: [...s.assets, { id: uid(), name, note }] }));
    }
    function updateAsset(next: Asset) {
        setState(s => ({ ...s, assets: s.assets.map(a => a.id === next.id ? next : a) }));
    }
    function removeAsset(id: string) {
        const used = state.txns.some(t => t.plannedAssetId === id || t.actualAssetId === id) ||
            state.transfers.some(tr => tr.fromAssetId === id || tr.toAssetId === id);
        if (used) {
            if (!confirm("该资产被交易/转移引用，删除将清空相关引用字段。确认删除？")) return;
        } else {
            if (!confirm("确认删除该资产？")) return;
        }
        setState(s => ({
            ...s,
            assets: s.assets.filter(a => a.id !== id),
            txns: s.txns.map(t => ({
                ...t,
                plannedAssetId: t.plannedAssetId === id ? "" : t.plannedAssetId,
                actualAssetId: t.actualAssetId === id ? "" : t.actualAssetId,
            })),
            transfers: s.transfers.map(tr => ({
                ...tr,
                fromAssetId: tr.fromAssetId === id ? "" : tr.fromAssetId,
                toAssetId: tr.toAssetId === id ? "" : tr.toAssetId,
            })),
        }));
    }

    // ====== 类别 ======
    function addCategory(name: string, emoji: string, type: Category["type"]) {
        setState(s => ({ ...s, categories: [...s.categories, { id: uid(), name, emoji, type }] }));
    }
    function updateCategory(next: Category) {
        setState(s => ({ ...s, categories: s.categories.map(c => c.id === next.id ? next : c) }));
    }
    function removeCategory(id: string) {
        const used = state.txns.some(t => t.categoryId === id);
        if (used) {
            if (!confirm("该类别被交易引用，删除将清空相关交易类别。确认删除？")) return;
        } else {
            if (!confirm("确认删除该类别？")) return;
        }
        setState(s => ({
            ...s,
            categories: s.categories.filter(c => c.id !== id),
            txns: s.txns.map(t => ({ ...t, categoryId: t.categoryId === id ? "" : t.categoryId })),
        }));
    }

    // ====== 交易 ======
    function addTxn(txn: Omit<Txn, "id">) {
        setState(s => ({ ...s, txns: [{ id: uid(), ...txn }, ...s.txns] }));
    }
    function removeTxn(id: string) {
        if (!confirm("确认删除该流水？")) return;
        setState(s => ({ ...s, txns: s.txns.filter(t => t.id !== id) }));
    }
    function updateTxn(next: Txn) {
        setState(s => ({
            ...s,
            txns: s.txns.map(t => t.id === next.id ? { ...next, amount: Math.round(Math.abs(next.amount)) } : t),
        }));
    }

    // ====== 转移 ======
    function addTransfer(tr: Omit<Transfer, "id">) {
        setState(s => ({ ...s, transfers: [{ id: uid(), ...tr }, ...s.transfers] }));
    }
    function updateTransfer(next: Transfer) {
        setState(s => ({ ...s, transfers: s.transfers.map(t => t.id === next.id ? next : t) }));
    }
    function removeTransfer(id: string) {
        if (!confirm("确认删除该转移记录？")) return;
        setState(s => ({ ...s, transfers: s.transfers.filter(t => t.id !== id) }));
    }

    // ====== 导入 / 导出 ======
    function exportJSON() {
        const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `ledger-${new Date().toISOString().slice(0,10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
    }
    function handleImport(files: FileList | null) {
        if (!files?.length) return;
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const data = JSON.parse(String(reader.result)) as Partial<AppState>;
                if (!data.assets || !data.categories || !data.txns) throw new Error("格式错误");
                if (!confirm("导入将覆盖当前数据，确定吗？")) return;
                setState({
                    assets: data.assets,
                    categories: data.categories,
                    txns: data.txns,
                    transfers: data.transfers ?? [],
                });
            } catch (e: any) {
                alert("导入失败：" + e.message);
            }
        };
        reader.readAsText(files[0]);
    }

    const goToTransfer = () => {
        setTab("assets");
        setFocusTransferTick(t => t + 1);
    };

    return (
        <div className="min-h-screen bg-neutral-50 text-neutral-900">
            <header className="sticky top-0 z-10 bg-white/80 backdrop-blur border-b border-neutral-200">
                <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
                    <h1 className="text-xl font-bold tracking-tight">记账本 · Ledger</h1>
                    <nav className="flex gap-2">
                        {[
                            { id: "overview", label: "总览" },
                            { id: "assets", label: "资产" },
                            { id: "txns", label: "流水" },
                            { id: "reconcile", label: "结算" },
                            { id: "categories", label: "类别" },
                            { id: "io", label: "导入导出" },
                        ].map(t => (
                            <button
                                key={t.id}
                                onClick={() => setTab(t.id as any)}
                                className={`px-3 py-1.5 rounded-full text-sm border transition cursor-pointer ${tab===t.id ? 'bg-neutral-900 text-white border-neutral-900':'bg-white hover:bg-neutral-100 border-neutral-300'}`}
                            >{t.label}</button>
                        ))}
                    </nav>
                </div>
            </header>

            <main className="max-w-6xl mx-auto px-4 py-6">
                {tab === "overview" && <Overview state={state} balances={assetBalances} onOpenReconcile={()=>setTab("reconcile")} />}
                {tab === "assets" && (
                    <AssetsTab
                        assets={state.assets}
                        balances={assetBalances}
                        onAdd={addAsset}
                        onUpdate={updateAsset}
                        onRemove={removeAsset}
                        onAddTransfer={addTransfer}
                        onUpdateTransfer={updateTransfer}
                        onRemoveTransfer={removeTransfer}
                        transfers={state.transfers}
                        focusTransferTick={focusTransferTick}
                    />
                )}
                {tab === "txns" && <TxnsTab state={state} onAdd={addTxn} onRemove={removeTxn} onUpdate={updateTxn} transfers={state.transfers} />}
                {tab === "reconcile" && <ReconcileTab state={state} onGoTransfer={goToTransfer} />}
                {tab === "categories" && <CategoriesTab categories={state.categories} onAdd={addCategory} onUpdate={updateCategory} onRemove={removeCategory} />}
                {tab === "io" && <IOPanel onExport={exportJSON} onImport={handleImport} />}
            </main>

            <footer className="text-center text-sm text-neutral-500 py-6">本地运行 · 数据仅存储在浏览器中 · 无后端</footer>
        </div>
    );
}

// ========================= Overview =========================
function Overview({ state, balances, onOpenReconcile }: { state: AppState; balances: Record<string, number>; onOpenReconcile: ()=>void }) {
    const total = Object.values(balances).reduce((a, b) => a + b, 0);
    const income = state.txns.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const expense = state.txns.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0);

    // —— 差异流水 + 已做结清转移 -> 节点净额 + 贪心撮合（最少转账条数）
    const diffTxns = useMemo(
        () => state.txns.filter(t => t.plannedAssetId && t.actualAssetId && t.plannedAssetId !== t.actualAssetId),
        [state.txns]
    );
    const settlementTransfers = useMemo(
        () => state.transfers.filter(tr => tr.kind === "settlement"),
        [state.transfers]
    );
    const settlementsRemain = useMemo(
        () => greedySettleFromNodes(diffTxns, settlementTransfers),
        [diffTxns, settlementTransfers]
    );
    const assetName = (id: string) => state.assets.find(a => a.id === id)?.name || "（已删除资产）";

    return (
        <div className="grid md:grid-cols-3 gap-4">
            <StatCard title="当前总余额" value={fmtInt(total)} sub={`资产数 ${state.assets.length}`} />
            <StatCard title="累计收入" value={fmtInt(income)} sub={`${state.txns.filter(t=>t.type==='income').length} 笔`} />
            <StatCard title="累计支出" value={fmtInt(expense)} sub={`${state.txns.filter(t=>t.type==='expense').length} 笔`} />

            {/* 资产一览 */}
            <div className="md:col-span-3 mt-4">
                <h2 className="text-base font-semibold mb-2">资产一览</h2>
                <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {state.assets.map(a => (
                        <div key={a.id} className="rounded-2xl border border-neutral-200 bg-white p-4">
                            <div className="text-sm text-neutral-500">{a.name}</div>
                            <div className="text-xl font-semibold mt-1">{fmtInt(balances[a.id] ?? 0)}</div>
                            {a.note && <div className="text-xs text-neutral-500 mt-1">{a.note}</div>}
                        </div>
                    ))}
                </div>
            </div>

            {/* 结清建议（最少边） */}
            <div className="md:col-span-3 mt-6">
                <div className="flex items-center justify-between mb-2">
                    <h2 className="text-base font-semibold">为结清所需的转账建议（最少条数）</h2>
                    {settlementsRemain.length > 0 && (
                        <button className="rounded-lg bg-neutral-900 text-white px-3 py-1.5 text-sm cursor-pointer" onClick={onOpenReconcile}>
                            查看结算
                        </button>
                    )}
                </div>
                <div className="rounded-2xl border border-neutral-200 bg-white">
                    {settlementsRemain.length === 0 ? (
                        <div className="p-4 text-sm text-neutral-500">计划与实际一致或已通过结清转移抵扣，无需结算。</div>
                    ) : (
                        <table className="w-full text-sm">
                            <thead className="bg-neutral-50 text-neutral-600">
                            <tr>
                                <th className="p-3 text-left w-[45%]">从</th>
                                <th className="p-3 text-left w-[45%]">到</th>
                                <th className="p-3 text-right w-[10%]">金额</th>
                            </tr>
                            </thead>
                            <tbody>
                            {settlementsRemain.map((s, idx) => (
                                <React.Fragment key={`${s.from}-${s.to}-${idx}`}>
                                    <tr className="align-top hover:bg-neutral-50">
                                        <td className="p-3">{assetName(s.from)}</td>
                                        <td className="p-3">→ {assetName(s.to)}</td>
                                        <td className="p-3 text-right">{fmtInt(s.amount)}</td>
                                    </tr>
                                    {idx < settlementsRemain.length - 1 && (
                                        <tr><td colSpan={3} className="py-1"><div className="h-px bg-neutral-100 mx-4" /></td></tr>
                                    )}
                                </React.Fragment>
                            ))}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>
        </div>
    );
}
function StatCard({ title, value, sub }: { title: string; value: string; sub?: string }) {
    return (
        <div className="rounded-2xl border border-neutral-200 bg-white p-5">
            <div className="text-sm text-neutral-500">{title}</div>
            <div className="text-2xl font-bold mt-1">{value}</div>
            {sub && <div className="text-xs text-neutral-500 mt-1">{sub}</div>}
        </div>
    );
}

// ========================= 结算页（顶部汇总用同一算法） =========================
function ReconcileTab({ state, onGoTransfer }: { state: AppState; onGoTransfer: ()=>void }) {
    const diffTxns = useMemo(() => {
        return state.txns
            .filter(t => t.plannedAssetId && t.actualAssetId && t.plannedAssetId !== t.actualAssetId)
            .sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : 0));
    }, [state.txns]);

    const settlementTransfers = useMemo(() => {
        return state.transfers
            .filter(tr => tr.kind === "settlement")
            .sort((a,b)=> (a.date>b.date?-1:a.date<b.date?1:0));
    }, [state.transfers]);

    type Row = { kind: 'txn'; date: string; t: Txn } | { kind: 'transfer'; date: string; tr: Transfer };
    const unifiedRows: Row[] = useMemo(() => {
        const tRows = diffTxns.map(t => ({ kind: 'txn', date: t.date, t } as Row));
        const trRows = settlementTransfers.map(tr => ({ kind: 'transfer', date: tr.date, tr } as Row));
        return [...tRows, ...trRows].sort((a,b)=> a.date>b.date?-1:a.date<b.date?1:0);
    }, [diffTxns, settlementTransfers]);

    const [selectedIdx, setSelectedIdx] = useState<number>(-1);
    const cutoffDate = selectedIdx >= 0 ? unifiedRows[selectedIdx].date : null;

    const selectedTxns = useMemo(() => {
        if (cutoffDate == null) return diffTxns;
        return diffTxns.filter(t => t.date <= cutoffDate);
    }, [diffTxns, cutoffDate]);

    const selectedTransfers = useMemo(() => {
        if (cutoffDate == null) return settlementTransfers;
        return settlementTransfers.filter(tr => tr.date <= cutoffDate);
    }, [settlementTransfers, cutoffDate]);

    const settlementsRemain = useMemo(() => {
        return greedySettleFromNodes(selectedTxns, selectedTransfers);
    }, [selectedTxns, selectedTransfers]);

    const assetName = (id: string) => state.assets.find(a => a.id === id)?.name || "—";

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">结算（考虑已做的结清转移；最少条数）</h2>
                <div className="flex items-center gap-2">
                    {selectedIdx >= 0 && (
                        <button
                            onClick={() => setSelectedIdx(-1)}
                            className="rounded-xl border px-3 py-1.5 text-sm cursor-pointer hover:bg-neutral-50"
                        >
                            查看全部汇总
                        </button>
                    )}
                    <button
                        onClick={onGoTransfer}
                        className="rounded-xl bg-neutral-900 text-white px-3 py-1.5 text-sm cursor-pointer"
                        title="去资产页并定位到转移表单"
                    >
                        去转移
                    </button>
                </div>
            </div>

            {/* 顶部汇总（最少边） */}
            <div className="rounded-2xl border border-neutral-200 bg-white">
                <div className="text-sm text-neutral-600 px-4 py-2.5 leading-6">
                    {`当前汇总（${selectedIdx >= 0 ? `截止第 ${unifiedRows.length - selectedIdx} 行` : "全部"}）— 仍需结清的转账`}
                </div>
                {settlementsRemain.length === 0 ? (
                    <div className="p-4 text-sm text-neutral-500">截至该时点，已结清或无需结清。</div>
                ) : (
                    <table className="w-full text-sm">
                        <thead className="bg-neutral-50 text-neutral-600">
                        <tr>
                            <th className="p-3 text-left w-[45%]">从</th>
                            <th className="p-3 text-left w-[45%]">到</th>
                            <th className="p-3 text-right w-[10%]">金额</th>
                        </tr>
                        </thead>
                        <tbody>
                        {settlementsRemain.map((s, idx) => (
                            <React.Fragment key={`${s.from}-${s.to}-${idx}`}>
                                <tr className="border-t border-neutral-100 hover:bg-neutral-50">
                                    <td className="p-3">{assetName(s.from)}</td>
                                    <td className="p-3">→ {assetName(s.to)}</td>
                                    <td className="p-3 text-right">{fmtInt(s.amount)}</td>
                                </tr>
                                {idx < settlementsRemain.length - 1 && (
                                    <tr><td colSpan={3} className="py-1"><div className="h-px bg-neutral-100 mx-4" /></td></tr>
                                )}
                            </React.Fragment>
                        ))}
                        </tbody>
                    </table>
                )}
            </div>

            {/* 明细列表（差异流水 + 结清转移） */}
            <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
                <div className="text-sm text-neutral-600 px-4 py-2.5 leading-6">
                    {`差异流水与结清转移（共 ${unifiedRows.length} 行）`}
                </div>
                {unifiedRows.length === 0 ? (
                    <div className="p-4 text-sm text-neutral-500">暂无记录。</div>
                ) : (
                    <table className="w-full text-sm">
                        <thead className="bg-neutral-50 text-neutral-600">
                        <tr>
                            <th className="p-3 text-left">日期</th>
                            <th className="p-3 text-left">类别</th>
                            <th className="p-3 text-right">金额</th>
                            <th className="p-3 text-left">计划/从</th>
                            <th className="p-3 text-left">实际/到</th>
                            <th className="p-3 text-left">备注</th>
                            <th className="p-3 text-left">类型</th>
                        </tr>
                        </thead>
                        <tbody>
                        {unifiedRows.map((r, idx) => {
                            const isActive = idx === selectedIdx;
                            if (r.kind === "transfer") {
                                const tr = r.tr;
                                return (
                                    <React.Fragment key={`tr-${tr.id}`}>
                                        <tr
                                            className={`cursor-pointer ${isActive ? "bg-neutral-200" : "bg-amber-50/60 hover:bg-amber-50"}`}
                                            onClick={() => setSelectedIdx(isActive ? -1 : idx)}
                                        >
                                            <td className="p-3 whitespace-nowrap">{tr.date}</td>
                                            <td className="p-3 whitespace-nowrap">🔀 转移（结清）</td>
                                            <td className="p-3 text-right text-neutral-500">{fmtInt(tr.amount)} <span className="text-xs text-neutral-400 ml-1">(非收支)</span></td>
                                            <td className="p-3 whitespace-nowrap">{assetName(tr.fromAssetId)}</td>
                                            <td className="p-3 whitespace-nowrap">→ {assetName(tr.toAssetId)}</td>
                                            <td className="p-3 max-w-[200px] truncate" title={tr.note}>{tr.note}</td>
                                            <td className="p-3 whitespace-nowrap">转移</td>
                                        </tr>
                                        {idx < unifiedRows.length - 1 && (
                                            <tr><td colSpan={7} className="py-1"><div className="h-px bg-neutral-100 mx-4" /></td></tr>
                                        )}
                                    </React.Fragment>
                                );
                            } else {
                                const t = r.t;
                                const cat = state.categories.find(c => c.id === t.categoryId);
                                return (
                                    <React.Fragment key={t.id}>
                                        <tr
                                            className={`cursor-pointer ${isActive ? "bg-neutral-200" : "hover:bg-neutral-50"}`}
                                            onClick={() => setSelectedIdx(isActive ? -1 : idx)}
                                        >
                                            <td className="p-3 whitespace-nowrap">{t.date}</td>
                                            <td className="p-3 whitespace-nowrap">{cat ? `${cat.emoji} ${cat.name}` : "—"}</td>
                                            <td className={`p-3 text-right whitespace-nowrap ${t.type === "expense" ? "text-red-600" : "text-green-700"}`}>
                                                {t.type === "expense" ? "-" : "+"}{fmtInt(t.amount)}
                                            </td>
                                            <td className="p-3 whitespace-nowrap">{assetName(t.plannedAssetId)}</td>
                                            <td className="p-3 whitespace-nowrap">{assetName(t.actualAssetId)}</td>
                                            <td className="p-3 max-w-[200px] truncate" title={t.note}>{t.note}</td>
                                            <td className="p-3 whitespace-nowrap">{signLabel(t.type)}</td>
                                        </tr>
                                        {idx < unifiedRows.length - 1 && (
                                            <tr><td colSpan={7} className="py-1"><div className="h-px bg-neutral-100 mx-4" /></td></tr>
                                        )}
                                    </React.Fragment>
                                );
                            }
                        })}
                        </tbody>
                    </table>
                )}
            </div>
            <p className="text-xs text-neutral-500">💡 仅“结清转移”用于抵扣汇总；普通转移不出现在此处。</p>
        </div>
    );
}

// ========================= 关键算法：节点净额 + 贪心撮合 =========================
// 返回仍需结清的转账建议（最少条数）
function greedySettleFromNodes(txns: Txn[], settlementTransfers: Transfer[]) {
    // 1) 构建“应付/应收”的节点净额 b[node]
    //    正数：需要付出；负数：需要收回
    const bal: Record<string, number> = {};

    // 1.1 差异流水 -> 应付边
    // 规则：支出差异：计划→实际；收入差异：实际→计划
    txns.forEach(t => {
        const p = t.plannedAssetId, a = t.actualAssetId;
        if (!p || !a || p === a) return;
        const amount = Math.abs(t.amount);
        const from = t.type === "expense" ? p : a;
        const to   = t.type === "expense" ? a : p;
        bal[from] = (bal[from] ?? 0) + amount;    // 需要付
        bal[to]   = (bal[to]   ?? 0) - amount;    // 需要收
    });

    // 1.2 已做的“结清转移” -> 已支付：from 减少应付 / to 减少应收
    settlementTransfers.forEach(tr => {
        const amt = Math.abs(tr.amount);
        bal[tr.fromAssetId] = (bal[tr.fromAssetId] ?? 0) - amt;
        bal[tr.toAssetId]   = (bal[tr.toAssetId]   ?? 0) + amt;
    });

    // 2) 拆成 payers(>0) 与 receivers(<0)
    const payers: Array<{id:string; left:number}> = [];
    const receivers: Array<{id:string; left:number}> = [];
    Object.entries(bal).forEach(([id, v]) => {
        if (v > 1e-9) payers.push({ id, left: v });
        else if (v < -1e-9) receivers.push({ id, left: -v });
    });

    // 3) 贪心撮合（最少条数的充分条件之一）
    // 每次取一个最大 payer 对一个最大 receiver
    payers.sort((a,b)=> b.left - a.left);
    receivers.sort((a,b)=> b.left - a.left);

    const res: Array<{from:string; to:string; amount:number}> = [];
    let i=0, j=0;
    while (i<payers.length && j<receivers.length) {
        const p = payers[i], r = receivers[j];
        const x = Math.min(p.left, r.left);
        if (x > 0) {
            res.push({ from: p.id, to: r.id, amount: Math.round(x) });
            p.left -= x; r.left -= x;
        }
        if (p.left <= 1e-9) i++;
        if (r.left <= 1e-9) j++;
    }
    return res;
}

// ========================= 以下组件与上一版一致（支持 contentEditable、查询 Tabs、转移等） =========================
// 为完整性保留全部实现。

function AssetsTab({
                       assets, balances, onAdd, onUpdate, onRemove,
                       onAddTransfer, onUpdateTransfer, onRemoveTransfer, transfers,
                       focusTransferTick,
                   }: {
    assets: Asset[];
    balances: Record<string, number>;
    onAdd: (name: string, note?: string) => void;
    onUpdate: (a: Asset) => void;
    onRemove: (id: string) => void;
    onAddTransfer: (tr: Omit<Transfer, "id">) => void;
    onUpdateTransfer: (tr: Transfer) => void;
    onRemoveTransfer: (id: string) => void;
    transfers: Transfer[];
    focusTransferTick: number;
}) {
    const [name, setName] = useState("");
    const [note, setNote] = useState("");
    const [subtab, setSubtab] = useState<"assets"|"transfers">("assets");

    const transferRef = useRef<HTMLDivElement>(null);
    const amountInputRef = useRef<HTMLInputElement>(null);
    useEffect(() => {
        if (focusTransferTick > 0) {
            setSubtab("transfers");
            transferRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
            setTimeout(()=> amountInputRef.current?.focus(), 350);
        }
    }, [focusTransferTick]);

    // 资产行内编辑（contentEditable）
    const [editingId, setEditingId] = useState<string>("");
    const nameRef = useRef<HTMLDivElement>(null);
    const noteRef = useRef<HTMLDivElement>(null);

    const startEdit = (a: Asset) => {
        setEditingId(a.id);
        requestAnimationFrame(() => {
            if (nameRef.current) nameRef.current.innerText = a.name || "";
            if (noteRef.current) noteRef.current.innerText = a.note || "";
            nameRef.current?.focus();
        });
    };
    const cancelEdit = () => { setEditingId(""); };
    const saveEdit = (a: Asset) => {
        const newName = (nameRef.current?.innerText || "").trim();
        const newNote = (noteRef.current?.innerText || "").trim();
        if (!newName) return;
        onUpdate({ ...a, name: newName, note: newNote || undefined });
        setEditingId("");
    };
    function onEditableKeyDown(e: React.KeyboardEvent) {
        if (e.key === "Enter") { e.preventDefault(); }
        if (e.key === "Escape") { e.preventDefault(); cancelEdit(); }
    }

    // 转移行内编辑
    const [trEditingId, setTrEditingId] = useState<string>("");
    const [trDraft, setTrDraft] = useState<Transfer | null>(null);
    const trStartEdit = (tr: Transfer) => { setTrEditingId(tr.id); setTrDraft({ ...tr }); };
    const trCancel = () => { setTrEditingId(""); setTrDraft(null); };
    const trSave = () => {
        if (!trDraft) return;
        const a = Math.abs(Math.round(trDraft.amount || 0));
        if (!trDraft.date || !trDraft.fromAssetId || !trDraft.toAssetId || trDraft.fromAssetId===trDraft.toAssetId || !a) return;
        onUpdateTransfer({ ...trDraft, amount: a });
        setTrEditingId(""); setTrDraft(null);
    };

    const sortedTransfers = useMemo(
        () => [...transfers].sort((a,b)=> a.date>b.date?-1:a.date<b.date?1:0),
        [transfers]
    );

    return (
        <div className="space-y-4">
            {/* 子导航 */}
            <div className="flex items-center gap-2">
                <button
                    className={`px-3 py-1.5 text-sm rounded-t-lg border-b-2 cursor-pointer ${subtab==='assets' ? 'border-neutral-900 text-neutral-900':'border-transparent text-neutral-500 hover:text-neutral-800'}`}
                    onClick={()=>setSubtab('assets')}
                >资产</button>
                <button
                    className={`px-3 py-1.5 text-sm rounded-t-lg border-b-2 cursor-pointer ${subtab==='transfers' ? 'border-neutral-900 text-neutral-900':'border-transparent text-neutral-500 hover:text-neutral-800'}`}
                    onClick={()=>setSubtab('transfers')}
                >转移</button>
            </div>

            {subtab === "assets" ? (
                <div className="space-y-6">
                    {/* 新增资产（上） */}
                    <div className="rounded-2xl border border-neutral-200 bg-white p-4">
                        <h3 className="font-semibold mb-3">新增资产</h3>
                        <form className="space-y-3" onSubmit={(e)=>{e.preventDefault(); if (!name.trim()) return; onAdd(name.trim(), note.trim() || undefined); setName(""); setNote("");}}>
                            <input className="w-full border rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-neutral-200" placeholder="资产名称，如 工商银行、支付宝" value={name} onChange={e=>setName(e.target.value)} />
                            <input className="w-full border rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-neutral-200" placeholder="备注（可选）" value={note} onChange={e=>setNote(e.target.value)} />
                            <button type="submit" className="w-full rounded-xl bg-neutral-900 text-white py-2 text-sm cursor-pointer">添加</button>
                        </form>
                    </div>

                    {/* 资产卡片列表（下） */}
                    <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
                        {assets.map(a => {
                            const isEditing = editingId === a.id;
                            return (
                                <div key={a.id} className="rounded-2xl border border-neutral-200 bg-white p-4 flex items-start justify-between">
                                    <div className="flex-1 min-w-0">
                                        {/* 名称（可编辑） */}
                                        <div
                                            ref={isEditing ? nameRef : undefined}
                                            contentEditable={isEditing}
                                            suppressContentEditableWarning
                                            onKeyDown={onEditableKeyDown}
                                            className={`font-medium truncate outline-none ${isEditing ? 'rounded-md px-1 ring-2 ring-neutral-200':''}`}
                                            title={isEditing ? '编辑资产名称（Enter=保存，Esc=取消）' : ''}
                                        >
                                            {a.name}
                                        </div>
                                        {/* 备注（可编辑，单行） */}
                                        <div
                                            ref={isEditing ? noteRef : undefined}
                                            contentEditable={isEditing}
                                            suppressContentEditableWarning
                                            onKeyDown={onEditableKeyDown}
                                            className={`text-xs text-neutral-500 mt-1 truncate outline-none ${isEditing ? 'rounded-md px-1 ring-2 ring-neutral-200':''}`}
                                            title={isEditing ? '编辑备注（单行；Enter=保存，Esc=取消）' : (a.note || '')}
                                        >
                                            {a.note || ""}
                                        </div>
                                        <div className="text-sm text-neutral-500 mt-2">余额：{fmtInt((balances[a.id] ?? 0))}</div>
                                    </div>
                                    <div className="shrink-0 flex gap-2">
                                        {isEditing ? (
                                            <>
                                                <button className="h-9 px-3 rounded-xl bg-neutral-900 text-white text-sm cursor-pointer" onClick={()=>saveEdit(a)}>保存</button>
                                                <button className="h-9 px-3 rounded-xl border border-neutral-300 text-sm cursor-pointer hover:bg-neutral-50" onClick={cancelEdit}>取消</button>
                                            </>
                                        ) : (
                                            <>
                                                <button className="h-9 px-3 rounded-xl border border-neutral-300 text-sm cursor-pointer hover:bg-neutral-50" onClick={()=>startEdit(a)}>编辑</button>
                                                <button className="h-9 px-3 rounded-xl border border-neutral-300 text-sm cursor-pointer hover:bg-neutral-50 text-red-600" onClick={()=>onRemove(a.id)}>删除</button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            ) : (
                <div className="space-y-6">
                    {/* 新增转移（上） */}
                    <div ref={transferRef}>
                        <TransferForm assets={assets} onAddTransfer={onAddTransfer} amountInputRef={amountInputRef} />
                    </div>

                    {/* 转移列表（下，倒序 + 行内编辑） */}
                    <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
                        <div className="text-sm text-neutral-600 px-4 py-2.5 leading-6">转移记录（按日期倒序）</div>
                        {sortedTransfers.length === 0 ? (
                            <div className="p-4 text-sm text-neutral-500">暂无转移记录。</div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead className="bg-neutral-50 text-neutral-600">
                                    <tr>
                                        <th className="p-3 text-left">日期</th>
                                        <th className="p-3 text-left">类型</th>
                                        <th className="p-3 text-left">从</th>
                                        <th className="p-3 text-left">到</th>
                                        <th className="p-3 text-right">金额</th>
                                        <th className="p-3 text-left">备注</th>
                                        <th className="p-3 text-right">操作</th>
                                    </tr>
                                    </thead>
                                    <tbody>
                                    {sortedTransfers.map(tr => {
                                        const isEditing = trEditingId === tr.id && trDraft;
                                        return (
                                            <React.Fragment key={tr.id}>
                                                <tr className="border-t border-neutral-100 align-top">
                                                    {/* 日期 */}
                                                    <td className="p-3 whitespace-nowrap">
                                                        {isEditing ? (
                                                            <input type="date" className="border rounded px-2 py-1 h-9 focus:outline-none focus:ring-2 focus:ring-neutral-200" value={trDraft!.date} onChange={e=>setTrDraft(d=>d?{...d, date:e.target.value}:d)} />
                                                        ) : tr.date}
                                                    </td>
                                                    {/* 类型 */}
                                                    <td className="p-3 whitespace-nowrap">
                                                        {isEditing ? (
                                                            <select className="border rounded px-2 py-1 h-9 focus:outline-none focus:ring-2 focus:ring-neutral-200" value={trDraft!.kind} onChange={e=>setTrDraft(d=>d?{...d, kind: e.target.value as any}:d)}>
                                                                <option value="settlement">结清转移</option>
                                                                <option value="normal">普通转移</option>
                                                            </select>
                                                        ) : (tr.kind === "settlement" ? "结清转移" : "普通转移")}
                                                    </td>
                                                    {/* 从 */}
                                                    <td className="p-3 whitespace-nowrap">
                                                        {isEditing ? (
                                                            <select className="border rounded px-2 py-1 h-9 focus:outline-none focus:ring-2 focus:ring-neutral-200" value={trDraft!.fromAssetId} onChange={e=>setTrDraft(d=>d?{...d, fromAssetId:e.target.value}:d)}>
                                                                {assets.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                                                            </select>
                                                        ) : (assets.find(a=>a.id===tr.fromAssetId)?.name || "—")}
                                                    </td>
                                                    {/* 到 */}
                                                    <td className="p-3 whitespace-nowrap">
                                                        {isEditing ? (
                                                            <select className="border rounded px-2 py-1 h-9 focus:outline-none focus:ring-2 focus:ring-neutral-200" value={trDraft!.toAssetId} onChange={e=>setTrDraft(d=>d?{...d, toAssetId:e.target.value}:d)}>
                                                                {assets.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                                                            </select>
                                                        ) : ("→ " + (assets.find(a=>a.id===tr.toAssetId)?.name || "—"))}
                                                    </td>
                                                    {/* 金额 */}
                                                    <td className="p-3 text-right whitespace-nowrap">
                                                        {isEditing ? (
                                                            <input type="text" inputMode="numeric" className="border rounded px-2 py-1 h-9 w-28 text-right focus:outline-none focus:ring-2 focus:ring-neutral-200"
                                                                   value={String(trDraft!.amount)}
                                                                   onChange={e=>setTrDraft(d=>d?{...d, amount: Number((e.target.value||'').replace(/[^0-9]/g,''))}:d)}
                                                            />
                                                        ) : fmtInt(tr.amount)}
                                                    </td>
                                                    {/* 备注 */}
                                                    <td className="p-3 max-w-[240px]">
                                                        {isEditing ? (
                                                            <input type="text" className="border rounded px-2 py-1 h-9 w-full focus:outline-none focus:ring-2 focus:ring-neutral-200" value={trDraft!.note ?? ''} onChange={e=>setTrDraft(d=>d?{...d, note: e.target.value}:d)} />
                                                        ) : <span className="truncate inline-block max-w-[240px]" title={tr.note}>{tr.note}</span>}
                                                    </td>
                                                    {/* 操作 */}
                                                    <td className="p-3 text-right whitespace-nowrap">
                                                        {isEditing ? (
                                                            <>
                                                                <button className="rounded border px-2 py-1 text-sm cursor-pointer hover:bg-neutral-50 mr-2" onClick={trSave}>保存</button>
                                                                <button className="rounded border px-2 py-1 text-sm cursor-pointer hover:bg-neutral-50" onClick={trCancel}>取消</button>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <button className="rounded border px-2 py-1 text-sm cursor-pointer hover:bg-neutral-50 mr-2" onClick={()=>trStartEdit(tr)}>编辑</button>
                                                                <button className="rounded border px-2 py-1 text-sm cursor-pointer hover:bg-neutral-50 text-red-600" onClick={()=>onRemoveTransfer(tr.id)}>删除</button>
                                                            </>
                                                        )}
                                                    </td>
                                                </tr>
                                            </React.Fragment>
                                        );
                                    })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

function TransferForm({ assets, onAddTransfer, amountInputRef }: { assets: Asset[]; onAddTransfer: (tr: Omit<Transfer,"id">)=>void; amountInputRef: React.RefObject<HTMLInputElement> }) {
    const [date, setDate] = useState(todayISO());
    const [fromId, setFromId] = useState<string>(assets[0]?.id ?? "");
    const [toId, setToId] = useState<string>(assets[0]?.id ?? "");
    const [amount, setAmount] = useState<string>("");
    const [kind, setKind] = useState<"settlement"|"normal">("settlement");
    const [note, setNote] = useState("");

    function submit(e?: React.FormEvent) {
        if (e) e.preventDefault();
        const a = Math.round(Number(amount || "0"));
        if (!date || !fromId || !toId || fromId === toId || !a) return;
        onAddTransfer({ date, fromAssetId: fromId, toAssetId: toId, amount: Math.abs(a), kind, note: note || undefined });
        setAmount(""); setNote("");
    }

    return (
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
            <h3 className="font-semibold mb-3">资产转移</h3>
            <form className="space-y-3" onSubmit={submit}>
                <div className="grid grid-cols-2 gap-2">
                    <input type="date" className="border rounded-xl px-3 py-2" value={date} onChange={e=>setDate(e.target.value)} />
                    <input
                        ref={amountInputRef}
                        type="text" inputMode="numeric" pattern="[0-9]*"
                        className="border rounded-xl px-3 py-2"
                        placeholder="金额（整数）"
                        value={amount} onChange={e=>setAmount(e.target.value.replace(/[^0-9]/g,''))}
                    />
                </div>
                <div className="grid grid-cols-2 gap-2">
                    <select className="border rounded-xl px-3 py-2" value={fromId} onChange={e=>setFromId(e.target.value)}>
                        {assets.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </select>
                    <select className="border rounded-xl px-3 py-2" value={toId} onChange={e=>setToId(e.target.value)}>
                        {assets.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </select>
                </div>
                <div className="flex gap-3 text-sm">
                    <label className="flex items-center gap-1 cursor-pointer">
                        <input type="radio" checked={kind==='settlement'} onChange={()=>setKind('settlement')} />
                        结清转移（计入结算抵扣）
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                        <input type="radio" checked={kind==='normal'} onChange={()=>setKind('normal')} />
                        普通转移（不计入结算）
                    </label>
                </div>
                <input className="w-full border rounded-xl px-3 py-2" placeholder="备注（可选）" value={note} onChange={e=>setNote(e.target.value)} />
                <button type="submit" className="w-full rounded-xl bg-neutral-900 text-white py-2 text-sm cursor-pointer">添加转移</button>
            </form>
        </div>
    );
}

function CategoriesTab({ categories, onAdd, onUpdate, onRemove }: {
    categories: Category[];
    onAdd: (name: string, emoji: string, type: Category["type"]) => void;
    onUpdate: (c: Category) => void;
    onRemove: (id: string) => void;
}) {
    const [name, setName] = useState("");
    const [emoji, setEmoji] = useState("💡");
    const [type, setType] = useState<Category["type"]>("expense");

    function submitAdd(e?: React.FormEvent) {
        if (e) e.preventDefault();
        if(!name.trim()) return;
        onAdd(name.trim(), emoji || "❓", type);
        setName(""); setEmoji("💡");
    }

    // contentEditable
    const [editingId, setEditingId] = useState<string>("");
    const emojiRef = useRef<HTMLDivElement>(null);
    const nameRef = useRef<HTMLDivElement>(null);
    const [draftType, setDraftType] = useState<Category["type"]>("expense");

    const startEdit = (c: Category) => {
        setEditingId(c.id);
        setDraftType(c.type);
        requestAnimationFrame(() => {
            if (emojiRef.current) emojiRef.current.innerText = c.emoji || "";
            if (nameRef.current) nameRef.current.innerText = c.name || "";
            nameRef.current?.focus();
        });
    };
    const cancelEdit = () => { setEditingId(""); };
    const saveEdit = (c: Category) => {
        const newEmoji = (emojiRef.current?.innerText || "").trim() || "❓";
        const newName  = (nameRef.current?.innerText || "").trim();
        if (!newName) return;
        onUpdate({ ...c, emoji: newEmoji, name: newName, type: draftType });
        setEditingId("");
    };
    function onEditableKeyDown(e: React.KeyboardEvent) {
        if (e.key === "Enter") { e.preventDefault(); }
        if (e.key === "Escape") { e.preventDefault(); cancelEdit(); }
    }

    return (
        <div className="space-y-6">
            {/* 新增类别（上） */}
            <div className="rounded-2xl border border-neutral-200 bg-white p-4">
                <h3 className="font-semibold mb-3">新增类别</h3>
                <form className="space-y-3" onSubmit={submitAdd}>
                    <div className="flex gap-2">
                        <input className="w-20 border rounded-xl px-3 py-2" value={emoji} onChange={e=>setEmoji(e.target.value)} />
                        <input className="flex-1 border rounded-xl px-3 py-2" placeholder="类别名称，如 餐饮" value={name} onChange={e=>setName(e.target.value)} />
                    </div>
                    <div className="flex gap-3 text-sm">
                        <label className="flex items-center gap-1 cursor-pointer"><input type="radio" checked={type==='expense'} onChange={()=>setType('expense')} /> 支出</label>
                        <label className="flex items-center gap-1 cursor-pointer"><input type="radio" checked={type==='income'} onChange={()=>setType('income')} /> 收入</label>
                    </div>
                    <button type="submit" className="w-full rounded-xl bg-neutral-900 text-white py-2 text-sm cursor-pointer">添加</button>
                </form>
            </div>

            {/* 列表（下） */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {categories.map(c => {
                    const isEditing = editingId === c.id;
                    const typePill = (
                        <span
                            className={`inline-flex items-center px-2 h-6 rounded-full text-xs border cursor-pointer ${ (isEditing ? draftType : c.type) === 'expense' ? 'border-red-200 text-red-700 bg-red-50' : 'border-green-200 text-green-700 bg-green-50' }`}
                            title={isEditing ? '点击切换 支出/收入' : ''}
                            onClick={()=>{ if(isEditing) setDraftType(draftType==='expense'?'income':'expense'); }}
                        >
              {(isEditing ? draftType : c.type) === 'expense' ? '支出' : '收入'}
            </span>
                    );
                    return (
                        <div key={c.id} className="rounded-2xl border border-neutral-200 bg-white p-4 flex items-start justify-between">
                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    {/* emoji 可编辑 */}
                                    <div
                                        ref={isEditing ? emojiRef : undefined}
                                        contentEditable={isEditing}
                                        suppressContentEditableWarning
                                        onKeyDown={onEditableKeyDown}
                                        className={`text-2xl outline-none ${isEditing ? 'rounded-md px-1 ring-2 ring-neutral-200':''}`}
                                        title={isEditing ? '编辑 Emoji（Enter=保存，Esc=取消）' : ''}
                                    >
                                        {c.emoji}
                                    </div>
                                    {/* 名称 可编辑 */}
                                    <div
                                        ref={isEditing ? nameRef : undefined}
                                        contentEditable={isEditing}
                                        suppressContentEditableWarning
                                        onKeyDown={onEditableKeyDown}
                                        className={`font-medium truncate outline-none ${isEditing ? 'rounded-md px-1 ring-2 ring-neutral-200':''}`}
                                        title={isEditing ? '编辑名称（Enter=保存，Esc=取消）' : ''}
                                    >
                                        {c.name}
                                    </div>
                                    {typePill}
                                </div>
                            </div>
                            <div className="shrink-0 flex gap-2">
                                {isEditing ? (
                                    <>
                                        <button className="h-9 px-3 rounded-xl bg-neutral-900 text-white text-sm cursor-pointer" onClick={()=>saveEdit(c)}>保存</button>
                                        <button className="h-9 px-3 rounded-xl border border-neutral-300 text-sm cursor-pointer hover:bg-neutral-50" onClick={cancelEdit}>取消</button>
                                    </>
                                ) : (
                                    <>
                                        <button className="h-9 px-3 rounded-xl border border-neutral-300 text-sm cursor-pointer hover:bg-neutral-50" onClick={()=>startEdit(c)}>编辑</button>
                                        <button className="h-9 px-3 rounded-xl border border-neutral-300 text-sm cursor-pointer hover:bg-neutral-50 text-red-600" onClick={()=>onRemove(c.id)}>删除</button>
                                    </>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

// ========================= Txns Tab（查询/历史，上下结构；编辑滚动保障） =========================
function TxnsTab(
    { state, onAdd, onRemove, onUpdate, transfers }:
    { state: AppState; onAdd: (txn: Omit<Txn, "id">) => void; onRemove: (id: string) => void; onUpdate: (txn: Txn) => void; transfers: Transfer[] }
) {
    const [viewMode, setViewMode] = useState<"month" | "search">("month");

    const monthsAvailable = useMemo(() => {
        const s = new Set<string>();
        state.txns.forEach(t => { const m = ym(t.date); if (m) s.add(m); });
        transfers.forEach(tr => { const m = ym(tr.date); if (m) s.add(m); });
        const arr = Array.from(s).sort((a,b)=> a>b ? -1 : a<b ? 1 : 0);
        if (arr.length === 0) arr.push(ym(todayISO()));
        return arr;
    }, [state.txns, transfers]);
    const [displayMonth, setDisplayMonth] = useState<string>("");
    useEffect(() => {
        if (!displayMonth || !monthsAvailable.includes(displayMonth)) {
            setDisplayMonth(monthsAvailable[0] || ym(todayISO()));
        }
    }, [monthsAvailable, displayMonth]);

    const [queryTab, setQueryTab] = useState<"history" | "search">("history");
    const [qPlannedAssetId, setQPlannedAssetId] = useState<string>("");
    const [qActualAssetId, setQActualAssetId] = useState<string>("");
    const [qEitherAssetId, setQEitherAssetId] = useState<string>("");
    const [qKeyword, setQKeyword] = useState<string>("");
    const [qStartYm, setQStartYm] = useState<string>("");
    const [qEndYm, setQEndYm] = useState<string>("");
    const [qShowIncome, setQShowIncome] = useState<boolean>(true);
    const [qShowExpense, setQShowExpense] = useState<boolean>(true);

    useEffect(() => {
        if (queryTab === "search") {
            setQStartYm(prev => prev || displayMonth);
            setQEndYm(prev => prev || displayMonth);
        }
    }, [queryTab, displayMonth]);

    type Row = { kind: 'txn'; t: Txn } | { kind: 'transfer'; tr: Transfer };
    const monthRows: Row[] = useMemo(() => {
        const tx = state.txns.filter(t => ym(t.date) === displayMonth).map(t => ({ kind: 'txn', t } as Row));
        const trs = transfers.filter(tr => ym(tr.date) === displayMonth).map(tr => ({ kind: 'transfer', tr } as Row));
        return [...tx, ...trs].sort((a,b) => {
            const da = a.kind==='txn'?a.t.date:a.tr.date;
            const db = b.kind==='txn'?b.t.date:b.tr.date;
            return da>db?-1:da<db?1:0;
        });
    }, [state.txns, transfers, displayMonth]);

    const searchGroups = useMemo(() => {
        if (queryTab !== "search") return [];
        let sYm = qStartYm, eYm = qEndYm;
        if (sYm && eYm && sYm > eYm) [sYm, eYm] = [eYm, sYm];

        const typedTx = state.txns.filter(t => {
            if (!qShowIncome && t.type === "income") return false;
            if (!qShowExpense && t.type === "expense") return false;
            return true;
        });

        const rangedTx = typedTx.filter(t => {
            const m = ym(t.date);
            if (!m) return false;
            if (sYm && m < sYm) return false;
            if (eYm && m > eYm) return false;
            return true;
        });

        const rangedTr = transfers.filter(tr => {
            const m = ym(tr.date);
            if (!m) return false;
            if (sYm && m < sYm) return false;
            if (eYm && m > eYm) return false;
            return true;
        });

        const byAssetTx = rangedTx.filter(t => {
            if (qEitherAssetId && (t.plannedAssetId !== qEitherAssetId && t.actualAssetId !== qEitherAssetId)) return false;
            if (qPlannedAssetId && t.plannedAssetId !== qPlannedAssetId) return false;
            if (qActualAssetId && t.actualAssetId !== qActualAssetId) return false;
            return true;
        });

        const byAssetTr = rangedTr.filter(tr => {
            if (qEitherAssetId && !(tr.fromAssetId === qEitherAssetId || tr.toAssetId === qEitherAssetId)) return false;
            if (qPlannedAssetId && tr.fromAssetId !== qPlannedAssetId && tr.toAssetId !== qPlannedAssetId) return false;
            if (qActualAssetId && tr.fromAssetId !== qActualAssetId && tr.toAssetId !== qActualAssetId) return false;
            return true;
        });

        const byKeywordTx = byAssetTx.filter(t => {
            if (!qKeyword) return true;
            const cat = state.categories.find(c=>c.id===t.categoryId);
            const text = `${t.note ?? ''} ${cat?.name ?? ''}`.toLowerCase();
            return text.includes(qKeyword.toLowerCase());
        });

        const byKeywordTr = byAssetTr.filter(tr => {
            if (!qKeyword) return true;
            const text = (tr.note ?? '').toLowerCase();
            return text.includes(qKeyword.toLowerCase());
        });

        const rows: Row[] = [
            ...byKeywordTx.map(t=>({kind:'txn', t} as Row)),
            ...byKeywordTr.map(tr=>({kind:'transfer', tr} as Row)),
        ].sort((a,b)=>{
            const da = a.kind==='txn'?a.t.date:a.tr.date;
            const db = b.kind==='txn'?b.t.date:b.tr.date;
            return da>db?-1:da<db?1:0;
        });

        const buckets: Record<string, Row[]> = {};
        rows.forEach(r => {
            const d = r.kind==='txn'? r.t.date : r.tr.date;
            const m = ym(d) || "未知月份";
            (buckets[m] = buckets[m] || []).push(r);
        });

        return Object.entries(buckets)
            .sort((a,b)=> a[0]>b[0] ? -1 : a[0]<b[0] ? 1 : 0)
            .map(([month, items]) => ({ month, items }));
    }, [state.txns, transfers, state.categories, queryTab, qPlannedAssetId, qActualAssetId, qEitherAssetId, qKeyword, qStartYm, qEndYm, qShowIncome, qShowExpense]);

    const searchCount = useMemo(() => searchGroups.reduce((s,g)=>s+g.items.length,0), [searchGroups]);

    function exportCSVCurrentView(rows: Txn[], title: string) {
        const esc = (s: any) => {
            const v = (s ?? '').toString();
            return /[",\n]/.test(v) ? '"' + v.replace(/\"/g,'\"\"') + '"' : v;
        };
        const head = ["id","date","type","amount","categoryId","category","plannedAssetId","plannedAsset","actualAssetId","actualAsset","note"];
        const lines = [head.join(",")];
        rows.forEach(t => {
            const cat = state.categories.find(c=>c.id===t.categoryId);
            const plan = state.assets.find(a=>a.id===t.plannedAssetId);
            const act = state.assets.find(a=>a.id===t.actualAssetId);
            lines.push([
                esc(t.id), esc(t.date), esc(t.type), esc(t.amount),
                esc(t.categoryId), esc(cat?.name ?? ''),
                esc(t.plannedAssetId), esc(plan?.name ?? ''),
                esc(t.actualAssetId), esc(act?.name ?? ''),
                esc(t.note ?? '')
            ].join(","));
        });
        const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = `ledger-${title}.csv`; a.click();
        URL.revokeObjectURL(url);
    }

    const [editingId, setEditingId] = useState<string>("");
    const [draft, setDraft] = useState<Txn | null>(null);
    const [sameAsset, setSameAsset] = useState<boolean>(true);

    const editRowRef = useRef<HTMLTableRowElement>(null);
    useEffect(() => {
        if (editingId) {
            editRowRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
        }
    }, [editingId]);

    function startEdit(t: Txn) { setEditingId(t.id); setDraft({ ...t }); setSameAsset(t.plannedAssetId === t.actualAssetId); }
    function cancelEdit() { setEditingId(""); setDraft(null); }
    function saveEdit() {
        if (!draft) return;
        const next = { ...draft, amount: Math.round(Math.abs(draft.amount)), actualAssetId: sameAsset ? draft.plannedAssetId : draft.actualAssetId };
        onUpdate(next);
        setEditingId(""); setDraft(null);
    }
    function onEditKeyDown(e: React.KeyboardEvent) {
        if (!draft) return;
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); saveEdit(); }
        if (e.key === 'Escape') { e.preventDefault(); cancelEdit(); }
    }

    return (
        <div className="grid grid-cols-1 gap-6">
            <div><TxnForm state={state} onAdd={onAdd} /></div>

            <div>
                <div className="rounded-2xl border border-neutral-200 bg-white">
                    <div className="flex items-center gap-2 px-4 pt-3">
                        <button
                            className={`px-3 py-1.5 text-sm rounded-t-lg border-b-2 cursor-pointer ${queryTab==='history' ? 'border-neutral-900 text-neutral-900':'border-transparent text-neutral-500 hover:text-neutral-800'}`}
                            onClick={()=>{ setQueryTab('history'); setViewMode('month'); }}
                        >历史</button>
                        <button
                            className={`px-3 py-1.5 text-sm rounded-t-lg border-b-2 cursor-pointer ${queryTab==='search' ? 'border-neutral-900 text-neutral-900':'border-transparent text-neutral-500 hover:text-neutral-800'}`}
                            onClick={()=>{ setQueryTab('search'); }}
                        >查询</button>
                    </div>

                    <div className="p-4">
                        {queryTab === "history" ? (
                            <div className="flex flex-wrap items-center gap-3">
                                <label className="text-sm text-neutral-600">年份-月份</label>
                                <select
                                    value={displayMonth}
                                    onChange={e=>{ setDisplayMonth(e.target.value); setViewMode('month'); }}
                                    className="border rounded-xl px-3 py-2 text-sm"
                                >
                                    {monthsAvailable.map(m => <option key={m} value={m}>{m}</option>)}
                                </select>

                                <div className="ml-auto text-sm text-neutral-500">{monthRows.length} 条（{displayMonth}）</div>
                                <button
                                    onClick={()=>exportCSVCurrentView(
                                        monthRows.filter(r=>r.kind==='txn').map(r=>(r as any).t),
                                        displayMonth
                                    )}
                                    className="rounded-xl bg-neutral-900 text-white px-3 py-2 text-sm cursor-pointer"
                                >导出（仅交易）</button>
                            </div>
                        ) : (
                            <QueryBar
                                state={state}
                                qPlannedAssetId={qPlannedAssetId}
                                setQPlannedAssetId={setQPlannedAssetId}
                                qActualAssetId={qActualAssetId}
                                setQActualAssetId={setQActualAssetId}
                                qEitherAssetId={qEitherAssetId}
                                setQEitherAssetId={setQEitherAssetId}
                                qKeyword={qKeyword}
                                setQKeyword={setQKeyword}
                                qStartYm={qStartYm}
                                setQStartYm={setQStartYm}
                                qEndYm={qEndYm}
                                setQEndYm={setQEndYm}
                                qShowIncome={qShowIncome}
                                setQShowIncome={setQShowIncome}
                                qShowExpense={qShowExpense}
                                setQShowExpense={setQShowExpense}
                                onSearch={()=>setViewMode('search')}
                                onExport={()=>{
                                    const rowsTx = searchGroups.flatMap(g=>g.items).filter(r=>r.kind==='txn').map(r=>(r as any).t) as Txn[];
                                    const title = `${qStartYm || 'ALL'}_${qEndYm || 'ALL'}`;
                                    exportCSVCurrentView(rowsTx, title);
                                }}
                                searchCount={viewMode==='search' ? searchCount : 0}
                            />
                        )}
                    </div>
                </div>

                {/* —— 数据渲染 —— */}
                {viewMode === "month" ? (
                    <div className="rounded-2xl border border-neutral-200 overflow-hidden mt-3">
                        <div className="text-sm text-neutral-600 px-4 py-2.5 leading-6">{displayMonth}</div>
                        <div className="overflow-x-auto">
                            <TxnTable
                                rows={monthRows}
                                state={state}
                                editingId={editingId}
                                draft={draft}
                                sameAsset={sameAsset}
                                setDraft={setDraft}
                                setSameAsset={setSameAsset}
                                startEdit={(t)=>{ startEdit(t); }}
                                saveEdit={saveEdit}
                                cancelEdit={cancelEdit}
                                onEditKeyDown={onEditKeyDown}
                                onRemove={onRemove}
                                editRowRef={editRowRef}
                            />
                        </div>
                        {monthRows.length === 0 && <div className="p-6 text-center text-neutral-500">该月份暂无记录</div>}
                    </div>
                ) : (
                    <div className="rounded-2xl border border-neutral-200 overflow-hidden mt-3">
                        {searchGroups.map(group => (
                            <div key={group.month}>
                                <div className="text-sm text-neutral-600 px-4 py-2.5 leading-6">{group.month}</div>
                                <div className="overflow-x-auto">
                                    <TxnTable
                                        rows={group.items as any}
                                        state={state}
                                        editingId={editingId}
                                        draft={draft}
                                        sameAsset={sameAsset}
                                        setDraft={setDraft}
                                        setSameAsset={setSameAsset}
                                        startEdit={(t)=>{ startEdit(t); }}
                                        saveEdit={saveEdit}
                                        cancelEdit={cancelEdit}
                                        onEditKeyDown={onEditKeyDown}
                                        onRemove={onRemove}
                                        editRowRef={editRowRef}
                                    />
                                </div>
                            </div>
                        ))}
                        {searchGroups.length === 0 && <div className="p-6 text-center text-neutral-500">当前筛选条件下无记录</div>}
                    </div>
                )}
            </div>
        </div>
    );
}

function QueryBar(props: {
    state: AppState;
    qPlannedAssetId: string; setQPlannedAssetId: (v: string)=>void;
    qActualAssetId: string; setQActualAssetId: (v: string)=>void;
    qEitherAssetId: string; setQEitherAssetId: (v: string)=>void;
    qKeyword: string; setQKeyword: (v: string)=>void;
    qStartYm: string; setQStartYm: (v: string)=>void;
    qEndYm: string; setQEndYm: (v: string)=>void;
    qShowIncome: boolean; setQShowIncome: (v: boolean)=>void;
    qShowExpense: boolean; setQShowExpense: (v: boolean)=>void;
    onSearch: ()=>void;
    onExport: ()=>void;
    searchCount: number;
}) {
    const {
        state,
        qPlannedAssetId, setQPlannedAssetId,
        qActualAssetId, setQActualAssetId,
        qEitherAssetId, setQEitherAssetId,
        qKeyword, setQKeyword,
        qStartYm, setQStartYm,
        qEndYm, setQEndYm,
        qShowIncome, setQShowIncome,
        qShowExpense, setQShowExpense,
        onSearch, onExport, searchCount
    } = props;
    return (
        <div className="flex flex-wrap items-center gap-3">
            <select value={qPlannedAssetId} onChange={e=>setQPlannedAssetId(e.target.value)} className="border rounded-xl px-3 py-2 text-sm">
                <option value="">计划资产（全部）</option>
                {state.assets.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <select value={qActualAssetId} onChange={e=>setQActualAssetId(e.target.value)} className="border rounded-xl px-3 py-2 text-sm">
                <option value="">实际资产（全部）</option>
                {state.assets.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <select value={qEitherAssetId} onChange={e=>setQEitherAssetId(e.target.value)} className="border rounded-xl px-3 py-2 text-sm">
                <option value="">任一资产（计划或实际）</option>
                {state.assets.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <input value={qKeyword} onChange={e=>setQKeyword(e.target.value)} placeholder="关键词（备注/类别/转移备注）" className="border rounded-xl px-3 py-2 text-sm min-w-[160px] flex-1" />

            <div className="flex items-center gap-2">
                <span className="text-sm text-neutral-600">从</span>
                <input type="month" value={qStartYm} onChange={e=>setQStartYm(e.target.value)} className="border rounded-xl px-3 py-2 text-sm"/>
                <span className="text-sm text-neutral-600">到</span>
                <input type="month" value={qEndYm} onChange={e=>setQEndYm(e.target.value)} className="border rounded-xl px-3 py-2 text-sm"/>
            </div>

            <label className="flex items-center gap-1 text-sm cursor-pointer">
                <input type="checkbox" checked={qShowIncome} onChange={e=>setQShowIncome(e.target.checked)} />
                只看收入
            </label>
            <label className="flex items-center gap-1 text-sm cursor-pointer">
                <input type="checkbox" checked={qShowExpense} onChange={e=>setQShowExpense(e.target.checked)} />
                只看支出
            </label>

            <div className="ml-auto flex items-center gap-2">
                <button
                    onClick={onSearch}
                    className="rounded-xl bg-neutral-900 text-white px-4 py-2 text-sm cursor-pointer"
                >查询</button>
                <button
                    onClick={onExport}
                    className="rounded-xl bg-neutral-800 text-white/90 px-4 py-2 text-sm cursor-pointer"
                >导出（仅交易）</button>
                {searchCount > 0 && <div className="text-sm text-neutral-500">{searchCount} 条</div>}
            </div>
        </div>
    );
}

function TxnTable(props: {
    rows: Array<{ kind:'txn'; t: Txn } | { kind:'transfer'; tr: Transfer }>;
    state: AppState;
    editingId: string;
    draft: Txn | null;
    sameAsset: boolean;
    setDraft: React.Dispatch<React.SetStateAction<Txn | null>>;
    setSameAsset: React.Dispatch<React.SetStateAction<boolean>>;
    startEdit: (t: Txn) => void;
    saveEdit: () => void;
    cancelEdit: () => void;
    onEditKeyDown: (e: React.KeyboardEvent) => void;
    onRemove: (id: string) => void;
    editRowRef?: React.RefObject<HTMLTableRowElement>;
}) {
    const { rows, state, editingId, draft, sameAsset, setDraft, setSameAsset, startEdit, saveEdit, cancelEdit, onEditKeyDown, onRemove, editRowRef } = props;

    const assetName = (id: string) => state.assets.find(a=>a.id===id)?.name || "—";
    const renderCategory = (t: Txn) => {
        const cat = state.categories.find(c=>c.id===t.categoryId);
        return cat ? `${cat.emoji} ${cat.name}` : '—';
    };

    return (
        <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-neutral-600">
            <tr>
                <th className="p-3 text-left">日期</th>
                <th className="p-3 text-left">类别</th>
                <th className="p-3 text-right">金额</th>
                <th className="p-3 text-left">计划/从</th>
                <th className="p-3 text-left">实际/到</th>
                <th className="p-3 text-left">备注</th>
                <th className="p-3 text-left">类型</th>
                <th className="p-3"></th>
            </tr>
            </thead>
            <tbody>
            {rows.map((r, idx) => {
                if (r.kind === 'transfer') {
                    const tr = r.tr;
                    return (
                        <React.Fragment key={`tr-${tr.id}`}>
                            <tr className="align-top bg-amber-50/60">
                                <td className="p-3 whitespace-nowrap">{tr.date}</td>
                                <td className="p-3 whitespace-nowrap">🔀 转移（{tr.kind==="settlement"?"结清":"普通"}）</td>
                                <td className="p-3 text-right text-neutral-500">
                                    {fmtInt(tr.amount)} <span className="text-xs text-neutral-400 ml-1">(非收支)</span>
                                </td>
                                <td className="p-3 whitespace-nowrap">{assetName(tr.fromAssetId)}</td>
                                <td className="p-3 whitespace-nowrap">→ {assetName(tr.toAssetId)}</td>
                                <td className="p-3 max-w-[280px] truncate" title={tr.note}>{tr.note}</td>
                                <td className="p-3 whitespace-nowrap">转移</td>
                                <td className="p-3 text-right whitespace-nowrap"></td>
                            </tr>
                            {idx < rows.length - 1 && (
                                <tr>
                                    <td colSpan={8} className="py-1">
                                        <div className="h-px bg-neutral-100 mx-4" />
                                    </td>
                                </tr>
                            )}
                        </React.Fragment>
                    );
                }

                const t = r.t;
                const plan = assetName(t.plannedAssetId);
                const act = assetName(t.actualAssetId);
                const editing = editingId === t.id && draft;

                return (
                    <React.Fragment key={t.id}>
                        <tr ref={editing ? editRowRef : undefined} className={`align-top hover:bg-neutral-50`}>
                            {/* 日期 */}
                            <td className="p-3 whitespace-nowrap leading-6">
                                {editing ? (
                                    <input type="date" className="border rounded px-2 py-1 h-9" value={draft!.date} onChange={e=>setDraft(d=>d?{...d, date:e.target.value}:d)} onKeyDown={onEditKeyDown} />
                                ) : t.date}
                            </td>

                            {/* 类别 */}
                            <td className="p-3 whitespace-nowrap leading-6">
                                {editing ? (
                                    <select className="border rounded px-2 py-1 h-9" value={draft!.categoryId} onChange={e=>setDraft(d=>d?{...d, categoryId:e.target.value}:d)} onKeyDown={onEditKeyDown}>
                                        {state.categories.filter(c=>c.type===draft!.type).map(c => (
                                            <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>
                                        ))}
                                    </select>
                                ) : (renderCategory(t))}
                            </td>

                            {/* 金额 */}
                            <td className={`p-3 text-right whitespace-nowrap leading-6 ${t.type==='expense'?'text-red-600':'text-green-700'}`}>
                                {editing ? (
                                    <input type="text" inputMode="numeric" className="border rounded px-2 py-1 w-28 text-right h-9" value={String(draft!.amount)} onChange={e=>{
                                        const v = e.target.value.replace(/[^0-9]/g, '');
                                        setDraft(d=>d?{...d, amount: Number(v || 0)}:d);
                                    }} onKeyDown={onEditKeyDown} />
                                ) : ((t.type==='expense' ? '-' : '+') + fmtInt(t.amount))}
                            </td>

                            {/* 计划/从 */}
                            <td className="p-3 whitespace-nowrap leading-6">
                                {editing ? (
                                    <select className="border rounded px-2 py-1 h-9" value={draft!.plannedAssetId} onChange={e=>{ const v=e.target.value; setDraft(d=>d?{...d, plannedAssetId:v, actualAssetId: sameAsset? v : d.actualAssetId}:d); }} onKeyDown={onEditKeyDown}>
                                        {state.assets.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                                    </select>
                                ) : plan}
                            </td>

                            {/* 实际/到 */}
                            <td className="p-3 whitespace-nowrap leading-6">
                                {editing ? (
                                    <div className="flex items-center gap-2 h-9">
                                        <label className="text-xs text-neutral-600 flex items-center gap-1 cursor-pointer">
                                            <input type="checkbox" checked={sameAsset} onChange={e=>setSameAsset(e.target.checked)} />一致
                                        </label>
                                        <select className="border rounded px-2 py-1 h-9" disabled={sameAsset} value={sameAsset ? draft!.plannedAssetId : draft!.actualAssetId} onChange={e=>setDraft(d=>d?{...d, actualAssetId:e.target.value}:d)} onKeyDown={onEditKeyDown}>
                                            {state.assets.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                                        </select>
                                    </div>
                                ) : act}
                            </td>

                            {/* 备注（单行） */}
                            <td className="p-3 max-w-[280px] leading-6">
                                {editing ? (
                                    <input
                                        type="text"
                                        className="border rounded px-2 py-1 w-full h-9"
                                        value={draft!.note ?? ''}
                                        onChange={e=>setDraft(d=>d?{...d, note:e.target.value}:d)}
                                        onKeyDown={onEditKeyDown}
                                    />
                                ) : <span className="truncate inline-block max-w-[280px] align-top" title={t.note}>{t.note}</span>}
                            </td>

                            {/* 类型 */}
                            <td className="p-3 leading-6">
                                {editing ? (
                                    <select className="border rounded px-2 py-1 h-9" value={draft!.type} onChange={e=>{
                                        const nt = (e.target.value as "expense"|"income");
                                        const first = state.categories.find(c=>c.type===nt);
                                        setDraft(d=>d?{...d, type: nt, categoryId: (state.categories.find(c=>c.id===d.categoryId && c.type===nt)?.id ?? first?.id ?? '')}:d);
                                    }} onKeyDown={onEditKeyDown}>
                                        <option value="expense">支出</option>
                                        <option value="income">收入</option>
                                    </select>
                                ) : (t.type==='expense'?'支出':'收入')}
                            </td>

                            {/* 操作 */}
                            <td className="p-3 text-right whitespace-nowrap leading-6">
                                {editing ? (
                                    <>
                                        <button className="rounded border px-2 py-1 mr-2 text-sm cursor-pointer hover:bg-neutral-50" onClick={saveEdit}>保存</button>
                                        <button className="rounded border px-2 py-1 text-sm cursor-pointer hover:bg-neutral-50" onClick={cancelEdit}>取消</button>
                                    </>
                                ) : (
                                    <>
                                        <button className="rounded border px-2 py-1 mr-2 text-sm cursor-pointer hover:bg-neutral-50" onClick={()=>startEdit(t)}>编辑</button>
                                        <button className="rounded border px-2 py-1 text-sm cursor-pointer hover:bg-neutral-50 text-red-600" onClick={()=>onRemove(t.id)}>删除</button>
                                    </>
                                )}
                            </td>
                        </tr>
                        {idx < rows.length - 1 && (
                            <tr>
                                <td colSpan={8} className="py-1">
                                    <div className="h-px bg-neutral-100 mx-4" />
                                </td>
                            </tr>
                        )}
                    </React.Fragment>
                );
            })}
            </tbody>
        </table>
    );
}

function TxnForm({ state, onAdd }: { state: AppState; onAdd: (txn: Omit<Txn, "id">) => void }) {
    const [date, setDate] = useState(todayISO());
    const [type, setType] = useState<"expense"|"income">("expense");
    const [amount, setAmount] = useState<string>("");
    const [categoryId, setCategoryId] = useState<string>(state.categories.find(c=>c.type===type)?.id ?? "");
    const [plannedAssetId, setPlannedAssetId] = useState<string>(state.assets[0]?.id ?? "");
    const [actualAssetId, setActualAssetId] = useState<string>(state.assets[0]?.id ?? "");
    const [sameAsset, setSameAsset] = useState<boolean>(true);
    const [note, setNote] = useState("");

    const dateRef = useRef<HTMLInputElement>(null);
    const amtRef = useRef<HTMLInputElement>(null);
    const catRef = useRef<HTMLSelectElement>(null);
    const planRef = useRef<HTMLSelectElement>(null);
    const actRef = useRef<HTMLSelectElement>(null);
    const noteRef = useRef<HTMLInputElement>(null);

    useEffect(()=>{
        const first = state.categories.find(c=>c.type===type);
        setCategoryId(first?.id ?? "");
    }, [type, state.categories]);

    useEffect(()=>{ if (sameAsset) setActualAssetId(plannedAssetId); }, [sameAsset, plannedAssetId]);

    const letters = "abcdefghijklmnopqrstuvwxyz".split("");
    type Opt = { value: string; label: string; hotkey?: string };
    const withHotkeys = (arr: {value:string;label:string}[]): Opt[] => arr.slice(0,26).map((o,i)=>({...o, hotkey: letters[i]}));
    const categoryOptions = withHotkeys(
        state.categories.filter(c=>c.type===type).map(c=>({ value: c.id, label: `${c.emoji} ${c.name}` }))
    );
    const assetOptions = withHotkeys(state.assets.map(a=>({ value: a.id, label: a.name })));
    const bindHotkey = (e: React.KeyboardEvent<HTMLSelectElement>, options: Opt[], setValue: (v:string)=>void) => {
        const k = e.key.toLowerCase();
        if (k.length === 1 && k >= "a" && k <= "z") {
            const hit = options.find(o=>o.hotkey===k);
            if (hit) { e.preventDefault(); setValue(hit.value); }
        }
    };

    useAltHotkeySelect(catRef, categoryOptions);
    useAltHotkeySelect(planRef, assetOptions);
    useAltHotkeySelect(actRef, assetOptions);

    function submit(e?: React.FormEvent) {
        if (e) e.preventDefault();
        const amt = Math.round(Number(amount));
        if (!date || !amt || !categoryId) return;
        const txn = { date, type, amount: Math.abs(amt), categoryId, plannedAssetId, actualAssetId: sameAsset ? plannedAssetId : actualAssetId, note: note || undefined };
        onAdd(txn);
        setAmount(""); setNote("");
    }

    return (
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
            <h3 className="font-semibold mb-3">新增流水</h3>
            <form onSubmit={(e)=>{ submit(e); }} className="space-y-3">
                <div className="flex gap-3 text-sm">
                    <label className="flex items-center gap-1 cursor-pointer"><input type="radio" checked={type==='expense'} onChange={()=>setType('expense')} /> 支出</label>
                    <label className="flex items-center gap-1 cursor-pointer"><input type="radio" checked={type==='income'} onChange={()=>setType('income')} /> 收入</label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                    <input ref={dateRef} type="date" className="border rounded-xl px-3 py-2" value={date} onChange={e=>setDate(e.target.value)} />
                    <input
                        ref={amtRef}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        className="border rounded-xl px-3 py-2"
                        placeholder="金额（整数）"
                        value={amount}
                        onChange={e=>{ const v = e.target.value.replace(/[^0-9]/g, ""); setAmount(v); }}
                    />
                </div>

                <select
                    ref={catRef}
                    value={categoryId}
                    onChange={e=>setCategoryId(e.target.value)}
                    onKeyDown={e=>bindHotkey(e, categoryOptions, setCategoryId)}
                    className="border rounded-xl px-3 py-2 w-full"
                >
                    <option value="">选择类别</option>
                    {categoryOptions.map(o => (
                        <option key={o.value} value={o.value}>{o.hotkey ? `(${o.hotkey}) `: ''}{o.label}</option>
                    ))}
                </select>

                <div className="grid grid-cols-2 gap-2 items-center">
                    <select
                        ref={planRef}
                        value={plannedAssetId}
                        onChange={e=>setPlannedAssetId(e.target.value)}
                        onKeyDown={e=>bindHotkey(e, assetOptions, setPlannedAssetId)}
                        className="border rounded-xl px-3 py-2"
                    >
                        {assetOptions.map(o => (
                            <option key={o.value} value={o.value}>{o.hotkey ? `(${o.hotkey}) `: ''}{o.label}</option>
                        ))}
                    </select>

                    <label className="flex items-center gap-2 text-sm cursor-pointer">
                        <input type="checkbox" checked={sameAsset} onChange={e=>setSameAsset(e.target.checked)} /> 实际资产与计划一致
                    </label>

                    <select
                        ref={actRef}
                        value={sameAsset ? plannedAssetId : actualAssetId}
                        onChange={e=>setActualAssetId(e.target.value)}
                        onKeyDown={e=>!sameAsset && bindHotkey(e, assetOptions, setActualAssetId)}
                        className="border rounded-xl px-3 py-2 col-span-2"
                        disabled={sameAsset}
                    >
                        {assetOptions.map(o => (
                            <option key={o.value} value={o.value}>{o.hotkey ? `(${o.hotkey}) `: ''}{o.label}</option>
                        ))}
                    </select>
                </div>

                <input
                    ref={noteRef}
                    type="text"
                    className="border rounded-xl px-3 py-2 w-full"
                    placeholder="备注（可选）"
                    value={note}
                    onChange={e=>setNote(e.target.value)}
                />

                <button type="submit" className="w-full rounded-xl bg-neutral-900 text-white py-2 text-sm cursor-pointer">回车添加</button>
                <p className="text-xs text-neutral-500">提示：未展开时可直接按 a/b/c…；展开时按 <b>Alt+a/b/c…</b> 快速定位；Tab/Shift+Tab 切换；Enter 提交。</p>
            </form>
        </div>
    );
}

function IOPanel({ onExport, onImport }: { onExport: () => void; onImport: (files: FileList | null) => void }) {
    return (
        <div className="grid md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-neutral-200 bg-white p-4 self-start">
                <h3 className="font-semibold mb-2">导出数据</h3>
                <p className="text-sm text-neutral-500 mb-3">以 JSON 文件形式导出当前所有资产、类别、流水与转移记录。</p>
                <button onClick={onExport} className="rounded-xl bg-neutral-900 text-white px-4 py-2 text-sm cursor-pointer">导出 JSON</button>
            </div>
            <div className="rounded-2xl border border-neutral-200 bg-white p-4 self-start">
                <h3 className="font-semibold mb-2">导入数据</h3>
                <p className="text-sm text-neutral-500 mb-3">选择先前导出的 JSON 文件进行恢复。导入将覆盖当前数据。</p>
                <input type="file" accept="application/json,.json" onChange={e=>onImport(e.target.files)} className="cursor-pointer"/>
            </div>
        </div>
    );
}
