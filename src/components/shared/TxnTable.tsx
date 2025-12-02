import React, { useState } from "react";
import type { AppState, Txn, Transfer } from "../../types";
import { fmtInt, signLabel } from "../../utils/misc";
import Modal from "./Modal";

export type MixedRow =
    | { kind: "txn"; t: Txn }
    | { kind: "transfer"; tr: Transfer };

export default function TxnTable(props: {
    rows?: MixedRow[]; // 可选 + 默认空数组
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
    const {
        rows = [],
        state,
        editingId,
        draft,
        sameAsset,
        setDraft,
        setSameAsset,
        startEdit,
        saveEdit,
        cancelEdit,
        onEditKeyDown,
        onRemove,
        editRowRef,
    } = props;

    const list = Array.isArray(rows) ? rows : [];

    const assetName = (id: string) =>
        state.assets.find((a) => a.id === id)?.name || "—";
    const catObj = (t: Txn) => state.categories.find((c) => c.id === t.categoryId);
    const renderCategory = (t: Txn) => {
        const c = catObj(t);
        return c ? `${c.emoji} ${c.name}` : "—";
    };
    const isMatch = (t: Txn) => t.plannedAssetId === t.actualAssetId;

    // —— 移动端弹窗 —— //
    const [modalOpen, setModalOpen] = useState(false);
    const [modalRow, setModalRow] = useState<MixedRow | null>(null);
    const openDetail = (r: MixedRow) => { setModalRow(r); setModalOpen(true); };
    const closeDetail = () => setModalOpen(false);

    // —— 桌面表格（md↑）—— 保持原样 —— //
    const DesktopTable = (
        <table className="w-full text-sm hidden md:table">
            <thead className="bg-neutral-50 text-neutral-600">
            <tr>
                <th className="p-3 text-left">日期</th>
                <th className="p-3 text-left">类别/类型</th>
                <th className="p-3 text-right">金额</th>
                <th className="p-3 text-left">计划/从</th>
                <th className="p-3 text-left">实际/到</th>
                <th className="p-3 text-left">备注</th>
                <th className="p-3 text-left">收支</th>
                <th className="p-3"></th>
            </tr>
            </thead>
            <tbody>
            {list.map((r, idx) => {
                if (r.kind === "transfer") {
                    const tr = r.tr;
                    return (
                        <React.Fragment key={`tr-${tr.id}`}>
                            <tr className="align-top bg-amber-50/60">
                                <td className="p-3 whitespace-nowrap">{tr.date}</td>
                                <td className="p-3 whitespace-nowrap">🔀 转移（{tr.kind === "settlement" ? "结清" : "普通"}）</td>
                                <td className="p-3 text-right text-neutral-700">{fmtInt(tr.amount)}</td>
                                <td className="p-3 whitespace-nowrap">{assetName(tr.fromAssetId)}</td>
                                <td className="p-3 whitespace-nowrap">→ {assetName(tr.toAssetId)}</td>
                                <td className="p-3 max-w-[280px] truncate" title={tr.note}>{tr.note}</td>
                                <td className="p-3 whitespace-nowrap text-neutral-500">转移</td>
                                <td className="p-3 text-right whitespace-nowrap"></td>
                            </tr>
                            {idx < list.length - 1 && (
                                <tr>
                                    <td colSpan={8} className="py-1"><div className="h-px bg-neutral-100 mx-4" /></td>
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
                        <tr ref={editing ? editRowRef : undefined} className="align-top hover:bg-neutral-50">
                            {/* 日期 */}
                            <td className="p-3 whitespace-nowrap leading-6">
                                {editing ? (
                                    <input
                                        type="date"
                                        className="border rounded px-2 py-1 h-9"
                                        value={draft!.date}
                                        onChange={(e) => setDraft((d) => (d ? { ...d, date: e.target.value } : d))}
                                        onKeyDown={onEditKeyDown}
                                    />
                                ) : (t.date)}
                            </td>
                            {/* 类别 */}
                            <td className="p-3 whitespace-nowrap leading-6">
                                {editing ? (
                                    <select
                                        className="border rounded px-2 py-1 h-9"
                                        value={draft!.categoryId}
                                        onChange={(e) => setDraft((d) => (d ? { ...d, categoryId: e.target.value } : d))}
                                        onKeyDown={onEditKeyDown}
                                    >
                                        {state.categories.filter((c) => c.type === draft!.type).map((c) => (
                                            <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>
                                        ))}
                                    </select>
                                ) : (renderCategory(t))}
                            </td>
                            {/* 金额 */}
                            <td className={`p-3 text-right whitespace-nowrap leading-6 ${t.type === "expense" ? "text-red-600" : "text-green-700"}`}>
                                {editing ? (
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        className="border rounded px-2 py-1 w-28 text-right h-9"
                                        value={String(draft!.amount)}
                                        onChange={(e) => {
                                            const v = e.target.value.replace(/[^0-9]/g, "");
                                            setDraft((d) => (d ? { ...d, amount: Number(v || 0) } : d));
                                        }}
                                        onKeyDown={onEditKeyDown}
                                    />
                                ) : ((t.type === "expense" ? "-" : "+") + fmtInt(t.amount))}
                            </td>
                            {/* 计划/从 */}
                            <td className="p-3 whitespace-nowrap leading-6">
                                {editing ? (
                                    <select
                                        className="border rounded px-2 py-1 h-9"
                                        value={draft!.plannedAssetId}
                                        onChange={(e) => {
                                            const v = e.target.value;
                                            setDraft((d) =>
                                                d ? { ...d, plannedAssetId: v, actualAssetId: sameAsset ? v : d.actualAssetId } : d
                                            );
                                        }}
                                        onKeyDown={onEditKeyDown}
                                    >
                                        {state.assets.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                                    </select>
                                ) : (plan)}
                            </td>
                            {/* 实际/到 */}
                            <td className="p-3 whitespace-nowrap leading-6">
                                {editing ? (
                                    <div className="flex items-center gap-2 h-9">
                                        <label className="text-xs text-neutral-600 flex items-center gap-1 cursor-pointer">
                                            <input type="checkbox" checked={sameAsset} onChange={(e) => setSameAsset(e.target.checked)} />
                                            一致
                                        </label>
                                        <select
                                            className="border rounded px-2 py-1 h-9"
                                            disabled={sameAsset}
                                            value={sameAsset ? draft!.plannedAssetId : draft!.actualAssetId}
                                            onChange={(e) => setDraft((d) => (d ? { ...d, actualAssetId: e.target.value } : d))}
                                            onKeyDown={onEditKeyDown}
                                        >
                                            {state.assets.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                                        </select>
                                    </div>
                                ) : (act)}
                            </td>
                            {/* 备注（单行） */}
                            <td className="p-3 max-w-[280px] leading-6">
                                {editing ? (
                                    <input
                                        type="text"
                                        className="border rounded px-2 py-1 w-full h-9"
                                        value={draft!.note ?? ""}
                                        onChange={(e) => setDraft((d) => (d ? { ...d, note: e.target.value } : d))}
                                        onKeyDown={onEditKeyDown}
                                    />
                                ) : (
                                    <span className="truncate inline-block max-w-[280px] align-top" title={t.note}>{t.note}</span>
                                )}
                            </td>
                            {/* 收支 */}
                            <td className="p-3 leading-6">
                                {editing ? (
                                    <select
                                        className="border rounded px-2 py-1 h-9"
                                        value={draft!.type}
                                        onChange={(e) => {
                                            const nt = e.target.value as "expense" | "income";
                                            const first = state.categories.find((c) => c.type === nt);
                                            setDraft((d) =>
                                                d ? {
                                                    ...d,
                                                    type: nt,
                                                    categoryId:
                                                        state.categories.find((c) => c.id === d.categoryId && c.type === nt)?.id ??
                                                        first?.id ?? "",
                                                } : d
                                            );
                                        }}
                                        onKeyDown={onEditKeyDown}
                                    >
                                        <option value="expense">支出</option>
                                        <option value="income">收入</option>
                                    </select>
                                ) : (signLabel(t.type))}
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
                                        <button className="rounded border px-2 py-1 mr-2 text-sm cursor-pointer hover:bg-neutral-50" onClick={() => startEdit(t)}>编辑</button>
                                        <button className="rounded border px-2 py-1 text-sm cursor-pointer hover:bg-neutral-50 text-red-600" onClick={() => onRemove(t.id)}>删除</button>
                                    </>
                                )}
                            </td>
                        </tr>
                        {idx < list.length - 1 && (
                            <tr><td colSpan={8} className="py-1"><div className="h-px bg-neutral-100 mx-4" /></td></tr>
                        )}
                    </React.Fragment>
                );
            })}
            {list.length === 0 && (
                <tr><td colSpan={8} className="p-6 text-center text-neutral-500">暂无记录</td></tr>
            )}
            </tbody>
        </table>
    );

    // —— 移动端卡片（md↓）—— 顶部右侧是类别/转移类型胶囊；底部左侧备注与资产；底部右侧金额 —— //
    const MobileList = (
        <div className="md:hidden divide-y divide-neutral-200">
            {list.map((r) => {
                if (r.kind === "transfer") {
                    const tr = r.tr;
                    const pill =
                        tr.kind === "settlement"
                            ? "bg-indigo-50 text-indigo-700"
                            : "bg-amber-50 text-amber-700";

                    return (
                        <button
                            key={`m-tr-${tr.id}`}
                            className="w-full text-left px-3 py-3 hover:bg-neutral-50 cursor-pointer"
                            onClick={() => openDetail(r)}
                        >
                            {/* 顶部：日期（左） + 类型胶囊（右） */}
                            <div className="flex items-start justify-between">
                                <div className="text-sm text-neutral-600">{tr.date}</div>
                                <span className={`ml-2 shrink-0 px-2 py-0.5 rounded-full text-xs inline-flex items-center gap-1 ${pill}`}>
                  🔀 {tr.kind === "settlement" ? "结清转移" : "普通转移"}
                </span>
                            </div>

                            {/* 底部：左侧备注/资产流向；右侧金额 */}
                            <div className="mt-1 flex items-end justify-between gap-3">
                                <div className="min-w-0">
                                    <div className="text-sm text-neutral-800 truncate">
                                        {tr.note && tr.note.trim().length ? tr.note : `${assetName(tr.fromAssetId)} → ${assetName(tr.toAssetId)}`}
                                    </div>
                                    <div className="mt-0.5 text-xs text-neutral-500 truncate">
                                        {assetName(tr.fromAssetId)} → {assetName(tr.toAssetId)}
                                    </div>
                                </div>
                                <div className="text-sm text-neutral-800">{fmtInt(tr.amount)}</div>
                            </div>
                        </button>
                    );
                }

                const t = r.t;
                const c = catObj(t);
                const pill = t.type === "expense" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700";
                const match = isMatch(t);
                const matchTag = match
                    ? <span className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700">✓ 一致</span>
                    : <span className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700">⇄ 不一致</span>;

                return (
                    <button
                        key={`m-tx-${t.id}`}
                        className="w-full text-left px-3 py-3 hover:bg-neutral-50 cursor-pointer"
                        onClick={() => openDetail(r)}
                    >
                        {/* 顶部：日期（左） + 类别胶囊（右） */}
                        <div className="flex items-start justify-between">
                            <div className="text-sm text-neutral-600">{t.date}</div>
                            <span className={`ml-2 shrink-0 px-2 py-0.5 rounded-full text-xs ${pill}`}>
                {c ? `${c.emoji} ${c.name}` : "—"}
              </span>
                        </div>

                        {/* 底部：左侧备注 + 实际资产 + 一致性；右侧金额 */}
                        <div className="mt-1 flex items-end justify-between gap-3">
                            <div className="min-w-0">
                                <div className="text-sm text-neutral-800 truncate">
                                    {t.note && t.note.trim().length ? t.note : assetName(t.actualAssetId)}
                                </div>
                                <div className="mt-0.5 flex items-center gap-2 text-xs text-neutral-500">
                                    <span className="truncate">实际：{assetName(t.actualAssetId)}</span>
                                    {matchTag}
                                </div>
                            </div>
                            <div className={`text-sm shrink-0 ${t.type === "expense" ? "text-red-600" : "text-green-700"}`}>
                                {t.type === "expense" ? "-" : "+"}{fmtInt(t.amount)}
                            </div>
                        </div>
                    </button>
                );
            })}
            {list.length === 0 && <div className="px-3 py-6 text-center text-neutral-500">暂无记录</div>}
        </div>
    );

    // —— 弹窗详情（与此前一致的卡片式排版） —— //
    const DetailModal = (
        <Modal
            open={modalOpen && !!modalRow}
            onClose={closeDetail}
            title={modalRow?.kind === "transfer" ? "转移明细" : "流水明细"}
            footer={
                modalRow?.kind === "txn" ? (
                    <>
                        <button
                            className="rounded border px-3 py-1.5 text-sm hover:bg-neutral-50 cursor-pointer"
                            onClick={() => {
                                if (modalRow?.kind === "txn") startEdit(modalRow.t);
                                closeDetail();
                            }}
                        >
                            编辑
                        </button>
                        <button
                            className="rounded border px-3 py-1.5 text-sm text-red-600 hover:bg-neutral-50 cursor-pointer"
                            onClick={() => {
                                if (modalRow?.kind === "txn") onRemove(modalRow.t.id);
                                closeDetail();
                            }}
                        >
                            删除
                        </button>
                    </>
                ) : undefined
            }
        >
            {modalRow?.kind === "transfer" ? (
                <div className="space-y-3">
                    <div className="flex items-start justify-between">
                        <div>
                            <div className="text-xs text-neutral-500">{modalRow.tr.date}</div>
                            <div className={`mt-1 inline-flex items-center gap-2 text-[12px] px-2 py-0.5 rounded-full ${
                                modalRow.tr.kind === "settlement" ? "bg-indigo-50 text-indigo-700" : "bg-amber-50 text-amber-700"
                            }`}>
                                🔀 {modalRow.tr.kind === "settlement" ? "结清转移" : "普通转移"}
                            </div>
                        </div>
                        <div className="text-lg font-semibold text-neutral-800">{fmtInt(modalRow.tr.amount)}</div>
                    </div>

                    <div className="rounded-xl border border-neutral-200 p-3 flex items-center justify-between">
                        <div className="text-sm">{assetName(modalRow.tr.fromAssetId)}</div>
                        <div className="text-neutral-400">→</div>
                        <div className="text-sm">{assetName(modalRow.tr.toAssetId)}</div>
                    </div>

                    {modalRow.tr.note && (
                        <div className="text-sm text-neutral-700"><span className="text-neutral-500 mr-1">备注：</span>{modalRow.tr.note}</div>
                    )}
                    <div className="text-xs text-neutral-400">提示：转移不计入收支，但影响资产余额与结清。</div>
                </div>
            ) : modalRow?.kind === "txn" ? (
                (() => {
                    const t = modalRow.t;
                    const c = catObj(t);
                    const match = isMatch(t);
                    const pill = t.type === "expense" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700";
                    return (
                        <div className="space-y-3">
                            <div className="flex items-start justify-between">
                                <div>
                                    <div className="text-xs text-neutral-500">{t.date}</div>
                                    <div className={`mt-1 inline-flex items-center gap-1 text-[12px] px-2 py-0.5 rounded-full ${pill}`}>
                                        {c ? `${c.emoji} ${c.name}` : "—"}
                                    </div>
                                </div>
                                <div className={`text-lg font-semibold ${t.type === "expense" ? "text-red-600" : "text-green-700"}`}>
                                    {t.type === "expense" ? "-" : "+"}{fmtInt(t.amount)}
                                </div>
                            </div>

                            <div className="rounded-xl border border-neutral-200 p-3">
                                <div className="flex items-center justify-between text-sm">
                                    <div className="text-neutral-600">计划</div>
                                    <div className="text-neutral-800">{assetName(t.plannedAssetId)}</div>
                                </div>
                                <div className="my-1 mx-auto w-5 h-px bg-neutral-200" />
                                <div className="flex items-center justify-between text-sm">
                                    <div className="text-neutral-600">实际</div>
                                    <div className="text-neutral-800">{assetName(t.actualAssetId)}</div>
                                </div>
                                <div className="mt-2">
                                    {match ? (
                                        <span className="inline-flex items-center gap-1 text-[12px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">✓ 计划与实际一致</span>
                                    ) : (
                                        <span className="inline-flex items-center gap-1 text-[12px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">⇄ 计划与实际不一致</span>
                                    )}
                                </div>
                            </div>

                            {t.note && (
                                <div className="text-sm text-neutral-700"><span className="text-neutral-500 mr-1">备注：</span>{t.note}</div>
                            )}
                        </div>
                    );
                })()
            ) : null}
        </Modal>
    );

    return (
        <>
            {/* 移动端卡片 */}
            <div className="md:hidden">{MobileList}</div>

            {/* 桌面表格 */}
            {DesktopTable}

            {/* 详情弹窗 */}
            {DetailModal}
        </>
    );
}
