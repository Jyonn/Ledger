import React, { useMemo } from "react";
import type { AppState } from "../types";
import StatCard from "./shared/StatCard";
import { fmtInt } from "../utils/misc";
import { greedySettleFromNodes } from "../algorithms/settlement";

export default function Overview({
                                     state,
                                     balances,
                                     onOpenReconcile,
                                 }: {
    state: AppState;
    balances: Record<string, number>;
    onOpenReconcile: () => void;
}) {
    const total = Object.values(balances).reduce((a, b) => a + b, 0);
    const income = state.txns
        .filter((t) => t.type === "income")
        .reduce((s, t) => s + t.amount, 0);
    const expense = state.txns
        .filter((t) => t.type === "expense")
        .reduce((s, t) => s + t.amount, 0);

    // 差异流水与已结清转移
    const diffTxns = useMemo(
        () =>
            state.txns.filter(
                (t) =>
                    t.plannedAssetId &&
                    t.actualAssetId &&
                    t.plannedAssetId !== t.actualAssetId
            ),
        [state.txns]
    );
    const settlementTransfers = useMemo(
        () => state.transfers.filter((tr) => tr.kind === "settlement"),
        [state.transfers]
    );

    // 最少条数建议
    const settlementsRemain = useMemo(
        () => greedySettleFromNodes(diffTxns, settlementTransfers),
        [diffTxns, settlementTransfers]
    );

    const assetName = (id: string) =>
        state.assets.find((a) => a.id === id)?.name || "（已删除资产）";

    return (
        <div className="grid md:grid-cols-3 gap-4">
            <StatCard title="当前总余额" value={fmtInt(total)} sub={`资产数 ${state.assets.length}`} />
            <StatCard
                title="累计收入"
                value={fmtInt(income)}
                sub={`${state.txns.filter((t) => t.type === "income").length} 笔`}
            />
            <StatCard
                title="累计支出"
                value={fmtInt(expense)}
                sub={`${state.txns.filter((t) => t.type === "expense").length} 笔`}
            />

            {/* 资产一览 */}
            <div className="md:col-span-3 mt-4">
                <h2 className="text-base font-semibold mb-2">资产一览</h2>
                <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {state.assets.map((a) => (
                        <div key={a.id} className="rounded-2xl border border-neutral-200 bg-white p-4">
                            <div className="text-sm text-neutral-500">{a.name}</div>
                            <div className="text-xl font-semibold mt-1">
                                {fmtInt(balances[a.id] ?? 0)}
                            </div>
                            {a.note && <div className="text-xs text-neutral-500 mt-1">{a.note}</div>}
                        </div>
                    ))}
                </div>
            </div>

            {/* 结清建议 */}
            <div className="md:col-span-3 mt-6">
                <div className="flex items-center justify-between mb-2">
                    <h2 className="text-base font-semibold">为结清所需的转账建议（最少条数）</h2>
                    {settlementsRemain.length > 0 && (
                        <button
                            className="rounded-lg bg-neutral-900 text-white px-3 py-1.5 text-sm cursor-pointer"
                            onClick={onOpenReconcile}
                        >
                            查看结算
                        </button>
                    )}
                </div>
                <div className="rounded-2xl border border-neutral-200 bg-white">
                    {settlementsRemain.length === 0 ? (
                        <div className="p-4 text-sm text-neutral-500">
                            计划与实际一致或已通过结清转移抵扣，无需结算。
                        </div>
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
            </div>
        </div>
    );
}
