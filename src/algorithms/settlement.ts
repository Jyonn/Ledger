import type { Txn, Transfer } from "../types";

/**
 * 将“差异流水 + 已做的结清转移”转为节点净额，再进行贪心撮合，
 * 返回最少条数（不超过 n-1）的结清指令集合。
 *
 * 规则：
 * - 差异流水转边：
 *   支出差异：计划 -> 实际
 *   收入差异：实际 -> 计划
 * - 已做的“结清转移”抵扣净额（from 视作已付款、to 视作已收款）
 *
 * 返回：[{ from, to, amount }]
 */
export function greedySettleFromNodes(
    txns: Txn[],
    settlementTransfers: Transfer[]
): Array<{ from: string; to: string; amount: number }> {
    // 1) 构建节点净额：正数=应付，负数=应收
    const bal: Record<string, number> = {};

    // 1.1 差异流水 -> 应付/应收
    txns.forEach((t) => {
        const p = t.plannedAssetId,
            a = t.actualAssetId;
        if (!p || !a || p === a) return;

        const amount = Math.abs(t.amount);
        const from = t.type === "expense" ? p : a; // 支出：计划付；收入：实际付
        const to = t.type === "expense" ? a : p;   // 支出：实际收；收入：计划收

        bal[from] = (bal[from] ?? 0) + amount; // 应付+
        bal[to] = (bal[to] ?? 0) - amount;     // 应收-
    });

    // 1.2 结清转移抵扣
    settlementTransfers.forEach((tr) => {
        const amt = Math.abs(tr.amount);
        // from 已经付出 -> 应付减少
        bal[tr.fromAssetId] = (bal[tr.fromAssetId] ?? 0) - amt;
        // to 已经收到 -> 应收减少（负数 + amt -> 接近 0）
        bal[tr.toAssetId] = (bal[tr.toAssetId] ?? 0) + amt;
    });

    // 2) 划分应付与应收
    const payers: Array<{ id: string; left: number }> = [];
    const receivers: Array<{ id: string; left: number }> = [];

    Object.entries(bal).forEach(([id, v]) => {
        if (v > 1e-9) payers.push({ id, left: v });
        else if (v < -1e-9) receivers.push({ id, left: -v });
    });

    // 3) 贪心撮合：每次匹配最大应付对最大应收
    payers.sort((a, b) => b.left - a.left);
    receivers.sort((a, b) => b.left - a.left);

    const res: Array<{ from: string; to: string; amount: number }> = [];
    let i = 0,
        j = 0;

    while (i < payers.length && j < receivers.length) {
        const p = payers[i],
            r = receivers[j];
        const x = Math.min(p.left, r.left);
        if (x > 0) {
            res.push({ from: p.id, to: r.id, amount: Math.round(x) });
            p.left -= x;
            r.left -= x;
        }
        if (p.left <= 1e-9) i++;
        if (r.left <= 1e-9) j++;
    }

    return res;
}
