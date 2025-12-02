import React, { useEffect, useMemo, useRef, useState } from "react";
import type { AppState, Transfer, Txn } from "../types";
import { ym } from "../utils/misc";
import TxnForm from "./shared/TxnForm";
import QueryBar from "./shared/QueryBar";
import TxnTable, { MixedRow } from "./shared/TxnTable";

export default function TxnsTab({
                                    state,
                                    onAdd,
                                    onRemove,
                                    onUpdate,
                                    transfers,
                                }: {
    state: AppState;
    onAdd: (txn: Omit<Txn, "id">) => void;
    onRemove: (id: string) => void;
    onUpdate: (txn: Txn) => void;
    transfers: Transfer[];
}) {
    // —— 视图状态 —— //
    const [viewMode, setViewMode] = useState<"month" | "search">("month");
    const [queryTab, setQueryTab] = useState<"history" | "search">("history");

    // 可用月份（至少包含当前月）
    const monthsAvailable = useMemo(() => {
        const s = new Set<string>();
        (state?.txns ?? []).forEach((t) => {
            const m = ym(t.date);
            if (m) s.add(m);
        });
        (transfers ?? []).forEach((tr) => {
            const m = ym(tr.date);
            if (m) s.add(m);
        });
        let arr = Array.from(s).sort((a, b) => (a > b ? -1 : a < b ? 1 : 0));
        if (arr.length === 0) {
            const now = new Date().toISOString().slice(0, 10);
            const m = ym(now) || "";
            if (m) arr = [m];
        }
        return arr;
    }, [state?.txns, transfers]);

    // 当前显示月份（默认第一个可用月）
    const [displayMonth, setDisplayMonth] = useState<string>("");
    useEffect(() => {
        if (!displayMonth || !monthsAvailable.includes(displayMonth)) {
            setDisplayMonth(monthsAvailable[0] || "");
        }
    }, [monthsAvailable, displayMonth]);

    // —— 查询参数 —— //
    const [qPlannedAssetId, setQPlannedAssetId] = useState<string>("");
    const [qActualAssetId, setQActualAssetId] = useState<string>("");
    const [qEitherAssetId, setQEitherAssetId] = useState<string>("");
    const [qKeyword, setQKeyword] = useState<string>("");
    const [qStartYm, setQStartYm] = useState<string>("");
    const [qEndYm, setQEndYm] = useState<string>("");
    const [qShowIncome, setQShowIncome] = useState<boolean>(true);
    const [qShowExpense, setQShowExpense] = useState<boolean>(true);

    // 进入查询页时默认起止月采用左侧历史的月份
    useEffect(() => {
        if (queryTab === "search") {
            setQStartYm((prev) => prev || displayMonth);
            setQEndYm((prev) => prev || displayMonth);
        }
    }, [queryTab, displayMonth]);

    // —— 月视图数据 —— //
    const monthRows: MixedRow[] = useMemo(() => {
        if (!displayMonth) return [];
        const tx = (state?.txns ?? [])
            .filter((t) => ym(t.date) === displayMonth)
            .map((t) => ({ kind: "txn", t } as MixedRow));
        const trs = (transfers ?? [])
            .filter((tr) => ym(tr.date) === displayMonth)
            .map((tr) => ({ kind: "transfer", tr } as MixedRow));
        return [...tx, ...trs].sort((a, b) => {
            const da = a.kind === "txn" ? a.t.date : a.tr.date;
            const db = b.kind === "txn" ? b.t.date : b.tr.date;
            return da > db ? -1 : da < db ? 1 : 0;
        });
    }, [state?.txns, transfers, displayMonth]);

    // —— 查询视图数据（分月分组）—— //
    const searchGroups = useMemo(() => {
        if (queryTab !== "search") return [];
        let sYm = qStartYm || "";
        let eYm = qEndYm || "";
        if (sYm && eYm && sYm > eYm) [sYm, eYm] = [eYm, sYm];

        const typedTx = (state?.txns ?? []).filter((t) => {
            if (!qShowIncome && t.type === "income") return false;
            if (!qShowExpense && t.type === "expense") return false;
            return true;
        });

        const rangedTx = typedTx.filter((t) => {
            const m = ym(t.date);
            if (!m) return false;
            if (sYm && m < sYm) return false;
            if (eYm && m > eYm) return false;
            return true;
        });

        const rangedTr = (transfers ?? []).filter((tr) => {
            const m = ym(tr.date);
            if (!m) return false;
            if (sYm && m < sYm) return false;
            if (eYm && m > eYm) return false;
            return true;
        });

        const byAssetTx = rangedTx.filter((t) => {
            if (qEitherAssetId && t.plannedAssetId !== qEitherAssetId && t.actualAssetId !== qEitherAssetId) return false;
            if (qPlannedAssetId && t.plannedAssetId !== qPlannedAssetId) return false;
            if (qActualAssetId && t.actualAssetId !== qActualAssetId) return false;
            return true;
        });

        const byAssetTr = rangedTr.filter((tr) => {
            if (qEitherAssetId && !(tr.fromAssetId === qEitherAssetId || tr.toAssetId === qEitherAssetId)) return false;
            if (qPlannedAssetId && tr.fromAssetId !== qPlannedAssetId && tr.toAssetId !== qPlannedAssetId) return false;
            if (qActualAssetId && tr.fromAssetId !== qActualAssetId && tr.toAssetId !== qActualAssetId) return false;
            return true;
        });

        const byKeywordTx = byAssetTx.filter((t) => {
            if (!qKeyword) return true;
            const cat = state.categories.find((c) => c.id === t.categoryId);
            const text = `${t.note ?? ""} ${cat?.name ?? ""}`.toLowerCase();
            return text.includes(qKeyword.toLowerCase());
        });

        const byKeywordTr = byAssetTr.filter((tr) => {
            if (!qKeyword) return true;
            const text = (tr.note ?? "").toLowerCase();
            return text.includes(qKeyword.toLowerCase());
        });

        const rows: MixedRow[] = [
            ...byKeywordTx.map((t) => ({ kind: "txn", t } as MixedRow)),
            ...byKeywordTr.map((tr) => ({ kind: "transfer", tr } as MixedRow)),
        ].sort((a, b) => {
            const da = a.kind === "txn" ? a.t.date : a.tr.date;
            const db = b.kind === "txn" ? b.t.date : b.tr.date;
            return da > db ? -1 : da < db ? 1 : 0;
        });

        const buckets: Record<string, MixedRow[]> = {};
        rows.forEach((r) => {
            const d = r.kind === "txn" ? r.t.date : r.tr.date;
            const m = ym(d) || "未知月份";
            (buckets[m] = buckets[m] || []).push(r);
        });

        return Object.entries(buckets)
            .sort((a, b) => (a[0] > b[0] ? -1 : a[0] < b[0] ? 1 : 0))
            .map(([month, items]) => ({ month, items }));
    }, [
        state?.txns,
        transfers,
        state.categories,
        queryTab,
        qPlannedAssetId,
        qActualAssetId,
        qEitherAssetId,
        qKeyword,
        qStartYm,
        qEndYm,
        qShowIncome,
        qShowExpense,
    ]);

    const searchCount = useMemo(
        () => searchGroups.reduce((s, g) => s + g.items.length, 0),
        [searchGroups]
    );

    // —— 行内编辑 —— //
    const [editingId, setEditingId] = useState<string>("");
    const [draft, setDraft] = useState<Txn | null>(null);
    const [sameAsset, setSameAsset] = useState<boolean>(true);
    const editRowRef = useRef<HTMLTableRowElement>(null);

    useEffect(() => {
        if (editingId) {
            editRowRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
        }
    }, [editingId]);

    function startEdit(t: Txn) {
        setEditingId(t.id);
        setDraft({ ...t });
        setSameAsset(t.plannedAssetId === t.actualAssetId);
    }
    function cancelEdit() {
        setEditingId("");
        setDraft(null);
    }
    function saveEdit() {
        if (!draft) return;
        const next = {
            ...draft,
            amount: Math.round(Math.abs(draft.amount)),
            actualAssetId: sameAsset ? draft.plannedAssetId : draft.actualAssetId,
        };
        onUpdate(next);
        setEditingId("");
        setDraft(null);
    }
    function onEditKeyDown(e: React.KeyboardEvent) {
        if (!draft) return;
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            saveEdit();
        }
        if (e.key === "Escape") {
            e.preventDefault();
            cancelEdit();
        }
    }

    return (
        <div className="grid grid-cols-1 gap-6">
            {/* 新增流水表单（始终在顶部） */}
            <div>
                <TxnForm state={state} onAdd={onAdd} />
            </div>

            {/* 查询/历史切换与工具条 */}
            <div>
                <div className="rounded-2xl border border-neutral-200 bg-white">
                    <div className="flex items-center gap-2 px-4 pt-3">
                        <button
                            className={`px-3 py-1.5 text-sm rounded-t-lg border-b-2 cursor-pointer ${
                                queryTab === "history"
                                    ? "border-neutral-900 text-neutral-900"
                                    : "border-transparent text-neutral-500 hover:text-neutral-800"
                            }`}
                            onClick={() => {
                                setQueryTab("history");
                                setViewMode("month");
                            }}
                        >
                            历史
                        </button>
                        <button
                            className={`px-3 py-1.5 text-sm rounded-t-lg border-b-2 cursor-pointer ${
                                queryTab === "search"
                                    ? "border-neutral-900 text-neutral-900"
                                    : "border-transparent text-neutral-500 hover:text-neutral-800"
                            }`}
                            onClick={() => {
                                setQueryTab("search");
                            }}
                        >
                            查询
                        </button>
                    </div>

                    <div className="p-4">
                        {queryTab === "history" ? (
                            <div className="flex flex-wrap items-center gap-3">
                                <label className="text-sm text-neutral-600">年份-月份</label>
                                <select
                                    value={displayMonth}
                                    onChange={(e) => {
                                        setDisplayMonth(e.target.value);
                                        setViewMode("month");
                                    }}
                                    className="border rounded-xl px-3 py-2 text-sm"
                                >
                                    {(monthsAvailable.length ? monthsAvailable : [""]).map((m) =>
                                        m ? (
                                            <option key={m} value={m}>
                                                {m}
                                            </option>
                                        ) : null
                                    )}
                                </select>

                                <div className="ml-auto text-sm text-neutral-500">
                                    {monthRows.length} 条（{displayMonth || "—"}）
                                </div>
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
                                onSearch={() => setViewMode("search")}
                                onExport={() => {
                                    const rowsTx = searchGroups
                                        .flatMap((g) => g.items)
                                        .filter((r) => r.kind === "txn")
                                        .map((r) => (r as any).t) as Txn[];
                                    const esc = (s: any) => {
                                        const v = (s ?? "").toString();
                                        return /[",\n]/.test(v) ? '"' + v.replace(/\"/g, '""') + '"' : v;
                                    };
                                    const head = [
                                        "id",
                                        "date",
                                        "type",
                                        "amount",
                                        "categoryId",
                                        "category",
                                        "plannedAssetId",
                                        "plannedAsset",
                                        "actualAssetId",
                                        "actualAsset",
                                        "note",
                                    ];
                                    const lines = [head.join(",")];
                                    rowsTx.forEach((t) => {
                                        const cat = state.categories.find((c) => c.id === t.categoryId);
                                        const plan = state.assets.find((a) => a.id === t.plannedAssetId);
                                        const act = state.assets.find((a) => a.id === t.actualAssetId);
                                        lines.push(
                                            [
                                                esc(t.id),
                                                esc(t.date),
                                                esc(t.type),
                                                esc(t.amount),
                                                esc(t.categoryId),
                                                esc(cat?.name ?? ""),
                                                esc(t.plannedAssetId),
                                                esc(plan?.name ?? ""),
                                                esc(t.actualAssetId),
                                                esc(act?.name ?? ""),
                                                esc(t.note ?? ""),
                                            ].join(",")
                                        );
                                    });
                                    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
                                    const url = URL.createObjectURL(blob);
                                    const a = document.createElement("a");
                                    a.href = url;
                                    a.download = `ledger-${qStartYm || "ALL"}_${qEndYm || "ALL"}.csv`;
                                    a.click();
                                    URL.revokeObjectURL(url);
                                }}
                                searchCount={viewMode === "search" ? searchCount : 0}
                            />
                        )}
                    </div>
                </div>

                {/* —— 数据渲染 —— */}
                {viewMode === "month" ? (
                    <div className="rounded-2xl border border-neutral-200 overflow-hidden mt-3">
                        <div className="text-sm text-neutral-600 px-4 py-2.5 leading-6">{displayMonth || "—"}</div>
                        <div className="overflow-x-auto">
                            <TxnTable
                                rows={monthRows}
                                state={state}
                                editingId={editingId}
                                draft={draft}
                                sameAsset={sameAsset}
                                setDraft={setDraft}
                                setSameAsset={setSameAsset}
                                startEdit={(t) => startEdit(t)}
                                saveEdit={saveEdit}
                                cancelEdit={cancelEdit}
                                onEditKeyDown={onEditKeyDown}
                                onRemove={onRemove}
                                editRowRef={editRowRef}
                            />
                        </div>
                        {monthRows.length === 0 && (
                            <div className="p-6 text-center text-neutral-500">该月份暂无记录</div>
                        )}
                    </div>
                ) : (
                    <div className="rounded-2xl border border-neutral-200 overflow-hidden mt-3">
                        {(searchGroups.length ? searchGroups : []).map((group) => (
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
                                        startEdit={(t) => startEdit(t)}
                                        saveEdit={saveEdit}
                                        cancelEdit={cancelEdit}
                                        onEditKeyDown={onEditKeyDown}
                                        onRemove={onRemove}
                                        editRowRef={editRowRef}
                                    />
                                </div>
                            </div>
                        ))}
                        {searchGroups.length === 0 && (
                            <div className="p-6 text-center text-neutral-500">当前筛选条件下无记录</div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
