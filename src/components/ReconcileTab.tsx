import React, { useMemo, useState } from "react";
import type { AppState, Transfer, Txn } from "../types";
import { greedySettleFromNodes } from "../algorithms/settlement";
import { fmtInt, signLabel } from "../utils/misc";

export default function ReconcileTab({
                                         state,
                                         onGoTransfer,
                                     }: {
    state: AppState;
    onGoTransfer: () => void;
}) {
    const diffTxns = useMemo(() => {
        return state.txns
            .filter(
                (t) =>
                    t.plannedAssetId &&
                    t.actualAssetId &&
                    t.plannedAssetId !== t.actualAssetId
            )
            .sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : 0));
    }, [state.txns]);

    const settlementTransfers = useMemo(() => {
        return state.transfers
            .filter((tr) => tr.kind === "settlement")
            .sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : 0));
    }, [state.transfers]);

    type Row =
        | { kind: "txn"; date: string; t: Txn }
        | { kind: "transfer"; date: string; tr: Transfer };

    const unifiedRows: Row[] = useMemo(() => {
        const tRows = diffTxns.map((t) => ({ kind: "txn", date: t.date, t } as Row));
        const trRows = settlementTransfers.map(
            (tr) => ({ kind: "transfer", date: tr.date, tr } as Row)
        );
        return [...tRows, ...trRows].sort((a, b) =>
            a.date > b.date ? -1 : a.date < b.date ? 1 : 0
        );
    }, [diffTxns, settlementTransfers]);

    const [selectedIdx, setSelectedIdx] = useState<number>(-1);
    const cutoffDate = selectedIdx >= 0 ? unifiedRows[selectedIdx].date : null;

    const selectedTxns = useMemo(() => {
        if (cutoffDate == null) return diffTxns;
        return diffTxns.filter((t) => t.date <= cutoffDate);
    }, [diffTxns, cutoffDate]);

    const selectedTransfers = useMemo(() => {
        if (cutoffDate == null) return settlementTransfers;
        return settlementTransfers.filter((tr) => tr.date <= cutoffDate);
    }, [settlementTransfers, cutoffDate]);

    const settlementsRemain = useMemo(() => {
        return greedySettleFromNodes(selectedTxns, selectedTransfers);
    }, [selectedTxns, selectedTransfers]);

    const assetName = (id: string) => state.assets.find((a) => a.id === id)?.name || "—";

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

            {/* 顶部汇总 */}
            <div className="rounded-2xl border border-neutral-200 bg-white">
                <div className="text-sm text-neutral-600 px-4 py-2.5 leading-6">
                    {`当前汇总（${
                        selectedIdx >= 0 ? `截止第 ${unifiedRows.length - selectedIdx} 行` : "全部"
                    }）— 仍需结清的转账`}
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
                                    <tr>
                                        <td colSpan={3} className="py-1">
                                            <div className="h-px bg-neutral-100 mx-4" />
                                        </td>
                                    </tr>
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
                                            className={`cursor-pointer ${
                                                isActive ? "bg-neutral-200" : "bg-amber-50/60 hover:bg-amber-50"
                                            }`}
                                            onClick={() => setSelectedIdx(isActive ? -1 : idx)}
                                        >
                                            <td className="p-3 whitespace-nowrap">{tr.date}</td>
                                            <td className="p-3 whitespace-nowrap">🔀 转移（结清）</td>
                                            <td className="p-3 text-right text-neutral-500">
                                                {fmtInt(tr.amount)}{" "}
                                                <span className="text-xs text-neutral-400 ml-1">(非收支)</span>
                                            </td>
                                            <td className="p-3 whitespace-nowrap">{assetName(tr.fromAssetId)}</td>
                                            <td className="p-3 whitespace-nowrap">→ {assetName(tr.toAssetId)}</td>
                                            <td className="p-3 max-w-[200px] truncate" title={tr.note}>
                                                {tr.note}
                                            </td>
                                            <td className="p-3 whitespace-nowrap">转移</td>
                                        </tr>
                                        {idx < unifiedRows.length - 1 && (
                                            <tr>
                                                <td colSpan={7} className="py-1">
                                                    <div className="h-px bg-neutral-100 mx-4" />
                                                </td>
                                            </tr>
                                        )}
                                    </React.Fragment>
                                );
                            } else {
                                const t = r.t;
                                const cat = state.categories.find((c) => c.id === t.categoryId);
                                return (
                                    <React.Fragment key={t.id}>
                                        <tr
                                            className={`cursor-pointer ${isActive ? "bg-neutral-200" : "hover:bg-neutral-50"}`}
                                            onClick={() => setSelectedIdx(isActive ? -1 : idx)}
                                        >
                                            <td className="p-3 whitespace-nowrap">{t.date}</td>
                                            <td className="p-3 whitespace-nowrap">
                                                {cat ? `${cat.emoji} ${cat.name}` : "—"}
                                            </td>
                                            <td
                                                className={`p-3 text-right whitespace-nowrap ${
                                                    t.type === "expense" ? "text-red-600" : "text-green-700"
                                                }`}
                                            >
                                                {t.type === "expense" ? "-" : "+"}
                                                {fmtInt(t.amount)}
                                            </td>
                                            <td className="p-3 whitespace-nowrap">
                                                {assetName(t.plannedAssetId)}
                                            </td>
                                            <td className="p-3 whitespace-nowrap">
                                                {assetName(t.actualAssetId)}
                                            </td>
                                            <td className="p-3 max-w-[200px] truncate" title={t.note}>
                                                {t.note}
                                            </td>
                                            <td className="p-3 whitespace-nowrap">{signLabel(t.type)}</td>
                                        </tr>
                                        {idx < unifiedRows.length - 1 && (
                                            <tr>
                                                <td colSpan={7} className="py-1">
                                                    <div className="h-px bg-neutral-100 mx-4" />
                                                </td>
                                            </tr>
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
