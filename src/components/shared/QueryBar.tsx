import React from "react";
import type { AppState } from "../../types";

export default function QueryBar(props: {
    state: AppState;
    qPlannedAssetId: string;
    setQPlannedAssetId: (v: string) => void;
    qActualAssetId: string;
    setQActualAssetId: (v: string) => void;
    qEitherAssetId: string;
    setQEitherAssetId: (v: string) => void;
    qKeyword: string;
    setQKeyword: (v: string) => void;
    qStartYm: string;
    setQStartYm: (v: string) => void;
    qEndYm: string;
    setQEndYm: (v: string) => void;
    qShowIncome: boolean;
    setQShowIncome: (v: boolean) => void;
    qShowExpense: boolean;
    setQShowExpense: (v: boolean) => void;
    onSearch: () => void;
    onExport: () => void;
    searchCount: number;
}) {
    const {
        state,
        qPlannedAssetId,
        setQPlannedAssetId,
        qActualAssetId,
        setQActualAssetId,
        qEitherAssetId,
        setQEitherAssetId,
        qKeyword,
        setQKeyword,
        qStartYm,
        setQStartYm,
        qEndYm,
        setQEndYm,
        qShowIncome,
        setQShowIncome,
        qShowExpense,
        setQShowExpense,
        onSearch,
        onExport,
        searchCount,
    } = props;

    return (
        <div className="flex flex-wrap items-center gap-3">
            <select
                value={qPlannedAssetId}
                onChange={(e) => setQPlannedAssetId(e.target.value)}
                className="border rounded-xl px-3 py-2 text-sm"
            >
                <option value="">计划资产（全部）</option>
                {state.assets.map((a) => (
                    <option key={a.id} value={a.id}>
                        {a.name}
                    </option>
                ))}
            </select>
            <select
                value={qActualAssetId}
                onChange={(e) => setQActualAssetId(e.target.value)}
                className="border rounded-xl px-3 py-2 text-sm"
            >
                <option value="">实际资产（全部）</option>
                {state.assets.map((a) => (
                    <option key={a.id} value={a.id}>
                        {a.name}
                    </option>
                ))}
            </select>
            <select
                value={qEitherAssetId}
                onChange={(e) => setQEitherAssetId(e.target.value)}
                className="border rounded-xl px-3 py-2 text-sm"
            >
                <option value="">任一资产（计划或实际）</option>
                {state.assets.map((a) => (
                    <option key={a.id} value={a.id}>
                        {a.name}
                    </option>
                ))}
            </select>
            <input
                value={qKeyword}
                onChange={(e) => setQKeyword(e.target.value)}
                placeholder="关键词（备注/类别/转移备注）"
                className="border rounded-xl px-3 py-2 text-sm min-w-[160px] flex-1"
            />

            <div className="flex items-center gap-2">
                <span className="text-sm text-neutral-600">从</span>
                <input
                    type="month"
                    value={qStartYm}
                    onChange={(e) => setQStartYm(e.target.value)}
                    className="border rounded-xl px-3 py-2 text-sm"
                />
                <span className="text-sm text-neutral-600">到</span>
                <input
                    type="month"
                    value={qEndYm}
                    onChange={(e) => setQEndYm(e.target.value)}
                    className="border rounded-xl px-3 py-2 text-sm"
                />
            </div>

            <label className="flex items-center gap-1 text-sm cursor-pointer">
                <input
                    type="checkbox"
                    checked={qShowIncome}
                    onChange={(e) => setQShowIncome(e.target.checked)}
                />
                只看收入
            </label>
            <label className="flex items-center gap-1 text-sm cursor-pointer">
                <input
                    type="checkbox"
                    checked={qShowExpense}
                    onChange={(e) => setQShowExpense(e.target.checked)}
                />
                只看支出
            </label>

            <div className="ml-auto flex items-center gap-2">
                <button
                    onClick={onSearch}
                    className="rounded-xl bg-neutral-900 text-white px-4 py-2 text-sm cursor-pointer"
                >
                    查询
                </button>
                <button
                    onClick={onExport}
                    className="rounded-xl bg-neutral-800 text-white/90 px-4 py-2 text-sm cursor-pointer"
                >
                    导出（仅交易）
                </button>
                {searchCount > 0 && (
                    <div className="text-sm text-neutral-500">{searchCount} 条</div>
                )}
            </div>
        </div>
    );
}
