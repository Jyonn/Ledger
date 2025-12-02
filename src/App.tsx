import React, { useEffect, useMemo, useState } from "react";
import { Asset, AppState, Category, Transfer, Txn } from "./types";
import { Overview, ReconcileTab, AssetsTab, CategoriesTab, TxnsTab, IOPanel } from "./components";
import { loadState, saveState, STORAGE_KEY } from "./state/storage";

export default function App() {
    const [state, setState] = useState<AppState>(() => loadState());
    const [tab, setTab] = useState<"overview" | "assets" | "txns" | "categories" | "io" | "reconcile">("overview");

    // ✅ 移动端汉堡导航
    const [mobileNavOpen, setMobileNavOpen] = useState(false);

    useEffect(() => {
        document.title = "记账本·Ledger";
    }, []);

    useEffect(() => {
        saveState(state);
    }, [state]);

    const assetBalances = useMemo(() => {
        const map: Record<string, number> = {};
        state.assets.forEach(a => (map[a.id] = 0));
        state.txns.forEach(t => {
            const sign = t.type === "income" ? 1 : -1;
            if (t.actualAssetId) {
                map[t.actualAssetId] = (map[t.actualAssetId] ?? 0) + sign * t.amount;
            }
        });
        state.transfers.forEach(tr => {
            if (tr.fromAssetId) map[tr.fromAssetId] = (map[tr.fromAssetId] ?? 0) - Math.abs(tr.amount);
            if (tr.toAssetId) map[tr.toAssetId] = (map[tr.toAssetId] ?? 0) + Math.abs(tr.amount);
        });
        return map;
    }, [state.assets, state.txns, state.transfers]);

    // ====== 资产 CRUD ======
    function addAsset(name: string, note?: string) {
        setState(s => ({ ...s, assets: [...s.assets, { id: cryptoRandomId(), name, note }] }));
    }
    function updateAsset(next: Asset) {
        setState(s => ({ ...s, assets: s.assets.map(a => a.id === next.id ? next : a) }));
    }
    function removeAsset(id: string) {
        const used = state.txns.some(t => t.plannedAssetId === id || t.actualAssetId === id)
            || state.transfers.some(tr => tr.fromAssetId === id || tr.toAssetId === id);
        if (used && !confirm("该资产被引用，删除将清空引用字段或相关转移，继续吗？")) return;
        setState(s => ({
            ...s,
            assets: s.assets.filter(a => a.id !== id),
            txns: s.txns.map(t => ({
                ...t,
                plannedAssetId: t.plannedAssetId === id ? "" : t.plannedAssetId,
                actualAssetId: t.actualAssetId === id ? "" : t.actualAssetId,
            })),
            transfers: s.transfers
                .map(tr => ({
                    ...tr,
                    fromAssetId: tr.fromAssetId === id ? "" : tr.fromAssetId,
                    toAssetId: tr.toAssetId === id ? "" : tr.toAssetId,
                }))
                .filter(tr => tr.fromAssetId && tr.toAssetId),
        }));
    }

    // ====== 类别 CRUD ======
    function addCategory(name: string, emoji: string, type: Category["type"]) {
        setState(s => ({ ...s, categories: [...s.categories, { id: cryptoRandomId(), name, emoji, type }] }));
    }
    function updateCategory(next: Category) {
        setState(s => ({ ...s, categories: s.categories.map(c => c.id === next.id ? next : c) }));
    }
    function removeCategory(id: string) {
        const used = state.txns.some(t => t.categoryId === id);
        if (used && !confirm("该类别被交易引用，删除将清空相关交易的类别，继续吗？")) return;
        setState(s => ({
            ...s,
            categories: s.categories.filter(c => c.id !== id),
            txns: s.txns.map(t => ({ ...t, categoryId: t.categoryId === id ? "" : t.categoryId })),
        }));
    }

    // ====== 交易 CRUD ======
    function addTxn(txn: Omit<Txn, "id">) {
        setState(s => ({ ...s, txns: [{ id: cryptoRandomId(), ...txn }, ...s.txns] }));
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

    // ====== 转移 CRUD ======
    function addTransfer(tr: Omit<Transfer, "id">) {
        setState(s => ({ ...s, transfers: [{ id: cryptoRandomId(), ...tr }, ...s.transfers] }));
    }
    function updateTransfer(next: Transfer) {
        setState(s => ({
            ...s,
            transfers: s.transfers.map(tr => tr.id === next.id ? { ...next, amount: Math.round(Math.abs(next.amount)) } : tr),
        }));
    }
    function removeTransfer(id: string) {
        if (!confirm("确认删除该转移记录？")) return;
        setState(s => ({ ...s, transfers: s.transfers.filter(tr => tr.id !== id) }));
    }

    // 导入 / 导出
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
                const data = JSON.parse(String(reader.result)) as AppState;
                if (!data.assets || !data.categories || !data.txns) throw new Error("格式错误");
                if (!("transfers" in data)) (data as any).transfers = [];
                if (!confirm("导入将覆盖当前数据，确定吗？")) return;
                setState(data);
            } catch (e: any) {
                alert("导入失败：" + e.message);
            }
        };
        reader.readAsText(files[0]);
    }

    // 从结算页跳转到资产页并定位到转移表单
    const [focusTransferTick, setFocusTransferTick] = useState(0);
    function goTransferForm() {
        setTab("assets");
        setFocusTransferTick(t => t + 1);
        setMobileNavOpen(false);
    }

    return (
        <div className="min-h-screen bg-neutral-50 text-neutral-900">
            {/* Header */}
            <header className="sticky top-0 z-10 bg-white/80 backdrop-blur border-b border-neutral-200">
                <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
                    <h1 className="text-xl font-bold tracking-tight">记账本 · Ledger</h1>

                    {/* 桌面导航 */}
                    <nav className="hidden md:flex gap-2">
                        {[
                            { id: "overview", label: "总览" },
                            { id: "assets", label: "资产" },
                            { id: "txns", label: "流水" },
                            { id: "categories", label: "类别" },
                            { id: "reconcile", label: "结算" },
                            { id: "io", label: "导入导出" },
                        ].map(ti => (
                            <button
                                key={ti.id}
                                onClick={() => setTab(ti.id as any)}
                                className={`px-3 py-1.5 rounded-full text-sm border transition cursor-pointer ${
                                    tab===ti.id ? 'bg-neutral-900 text-white border-neutral-900':'bg-white hover:bg-neutral-100 border-neutral-300'
                                }`}
                            >{ti.label}</button>
                        ))}
                    </nav>

                    {/* 移动端汉堡按钮 */}
                    <button
                        className="md:hidden p-2 rounded-lg border border-neutral-300 hover:bg-neutral-100 cursor-pointer"
                        onClick={() => setMobileNavOpen(v => !v)}
                        aria-label="展开导航"
                        title="菜单"
                    >
                        <div className="w-5 h-[2px] bg-neutral-800 mb-1" />
                        <div className="w-5 h-[2px] bg-neutral-800 mb-1" />
                        <div className="w-5 h-[2px] bg-neutral-800" />
                    </button>
                </div>

                {/* 移动端抽屉式导航 */}
                {mobileNavOpen && (
                    <div className="md:hidden border-t border-neutral-200 bg-white">
                        <div className="max-w-6xl mx-auto px-3 py-2 grid grid-cols-2 gap-2">
                            {[
                                { id: "overview", label: "总览" },
                                { id: "assets", label: "资产" },
                                { id: "txns", label: "流水" },
                                { id: "categories", label: "类别" },
                                { id: "reconcile", label: "结算" },
                                { id: "io", label: "导入导出" },
                            ].map(ti => (
                                <button
                                    key={ti.id}
                                    onClick={() => { setTab(ti.id as any); setMobileNavOpen(false); }}
                                    className={`px-3 py-2 rounded-xl text-sm border transition cursor-pointer text-left ${
                                        tab===ti.id ? 'bg-neutral-900 text-white border-neutral-900':'bg-white hover:bg-neutral-100 border-neutral-300'
                                    }`}
                                >{ti.label}</button>
                            ))}
                        </div>
                    </div>
                )}
            </header>

            {/* Main */}
            <main className="max-w-6xl mx-auto px-4 py-6">
                {tab === "overview" && (
                    <Overview
                        state={state}
                        balances={assetBalances}
                        onOpenReconcile={() => { setTab("reconcile"); setMobileNavOpen(false); }}
                    />
                )}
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
                {tab === "txns" && (
                    <TxnsTab
                        state={state}
                        onAdd={addTxn}
                        onRemove={removeTxn}
                        onUpdate={updateTxn}
                        transfers={state.transfers}
                    />
                )}
                {tab === "categories" && (
                    <CategoriesTab
                        categories={state.categories}
                        onAdd={addCategory}
                        onUpdate={updateCategory}
                        onRemove={removeCategory}
                    />
                )}
                {tab === "reconcile" && (
                    <ReconcileTab
                        state={state}
                        onGoTransfer={goTransferForm}
                    />
                )}
                {tab === "io" && (
                    <IOPanel
                        onExport={exportJSON}
                        onImport={handleImport}
                    />
                )}
            </main>

            {/* Footer */}
            <footer className="text-center text-sm text-neutral-500 py-6">
                本地运行 · 数据仅存储在浏览器中（key：{STORAGE_KEY}） · 无后端
            </footer>
        </div>
    );
}

function cryptoRandomId() {
    try {
        return Array.from(crypto.getRandomValues(new Uint8Array(16)))
            .map(b => b.toString(16).padStart(2, "0"))
            .join("") + Date.now().toString(36);
    } catch {
        return Math.random().toString(36).slice(2) + Date.now().toString(36);
    }
}
