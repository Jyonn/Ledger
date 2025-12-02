import React, { useEffect, useMemo, useRef, useState } from "react";
import type { Asset, Transfer } from "../types";
import TransferForm from "./shared/TransferForm";
import { fmtInt } from "../utils/misc";

export default function AssetsTab({
                                      assets,
                                      balances,
                                      onAdd,
                                      onUpdate,
                                      onRemove,
                                      onAddTransfer,
                                      onUpdateTransfer,
                                      onRemoveTransfer,
                                      transfers,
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
    const [subtab, setSubtab] = useState<"assets" | "transfers">("assets");

    const transferRef = useRef<HTMLDivElement>(null);
    const amountInputRef = useRef<HTMLInputElement>(null);
    useEffect(() => {
        if (focusTransferTick > 0) {
            setSubtab("transfers");
            transferRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
            setTimeout(() => amountInputRef.current?.focus(), 350);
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
    const cancelEdit = () => {
        setEditingId("");
    };
    const saveEdit = (a: Asset) => {
        const newName = (nameRef.current?.innerText || "").trim();
        const newNote = (noteRef.current?.innerText || "").trim();
        if (!newName) return;
        onUpdate({ ...a, name: newName, note: newNote || undefined });
        setEditingId("");
    };
    function onEditableKeyDown(e: React.KeyboardEvent) {
        if (e.key === "Enter") {
            e.preventDefault();
        }
        if (e.key === "Escape") {
            e.preventDefault();
            cancelEdit();
        }
    }

    // 转移行内编辑
    const [trEditingId, setTrEditingId] = useState<string>("");
    const [trDraft, setTrDraft] = useState<Transfer | null>(null);
    const trStartEdit = (tr: Transfer) => {
        setTrEditingId(tr.id);
        setTrDraft({ ...tr });
    };
    const trCancel = () => {
        setTrEditingId("");
        setTrDraft(null);
    };
    const trSave = () => {
        if (!trDraft) return;
        const a = Math.abs(Math.round(trDraft.amount || 0));
        if (
            !trDraft.date ||
            !trDraft.fromAssetId ||
            !trDraft.toAssetId ||
            trDraft.fromAssetId === trDraft.toAssetId ||
            !a
        )
            return;
        onUpdateTransfer({ ...trDraft, amount: a });
        setTrEditingId("");
        setTrDraft(null);
    };

    const sortedTransfers = useMemo(
        () => [...transfers].sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : 0)),
        [transfers]
    );

    return (
        <div className="space-y-4">
            {/* 子导航 */}
            <div className="flex items-center gap-2">
                <button
                    className={`px-3 py-1.5 text-sm rounded-t-lg border-b-2 cursor-pointer ${
                        subtab === "assets"
                            ? "border-neutral-900 text-neutral-900"
                            : "border-transparent text-neutral-500 hover:text-neutral-800"
                    }`}
                    onClick={() => setSubtab("assets")}
                >
                    资产
                </button>
                <button
                    className={`px-3 py-1.5 text-sm rounded-t-lg border-b-2 cursor-pointer ${
                        subtab === "transfers"
                            ? "border-neutral-900 text-neutral-900"
                            : "border-transparent text-neutral-500 hover:text-neutral-800"
                    }`}
                    onClick={() => setSubtab("transfers")}
                >
                    转移
                </button>
            </div>

            {subtab === "assets" ? (
                <div className="space-y-6">
                    {/* 新增资产（上） */}
                    <div className="rounded-2xl border border-neutral-200 bg-white p-4">
                        <h3 className="font-semibold mb-3">新增资产</h3>
                        <form
                            className="space-y-3"
                            onSubmit={(e) => {
                                e.preventDefault();
                                if (!name.trim()) return;
                                onAdd(name.trim(), note.trim() || undefined);
                                setName("");
                                setNote("");
                            }}
                        >
                            <input
                                className="w-full border rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-neutral-200"
                                placeholder="资产名称，如 工商银行、支付宝"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                            />
                            <input
                                className="w-full border rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-neutral-200"
                                placeholder="备注（可选）"
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                            />
                            <button
                                type="submit"
                                className="w-full rounded-xl bg-neutral-900 text-white py-2 text-sm cursor-pointer"
                            >
                                添加
                            </button>
                        </form>
                    </div>

                    {/* 资产卡片列表（下） */}
                    <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
                        {assets.map((a) => {
                            const isEditing = editingId === a.id;
                            return (
                                <div
                                    key={a.id}
                                    className="rounded-2xl border border-neutral-200 bg-white p-4 flex items-start justify-between"
                                >
                                    <div className="flex-1 min-w-0">
                                        {/* 名称（可编辑） */}
                                        <div
                                            ref={isEditing ? nameRef : undefined}
                                            contentEditable={isEditing}
                                            suppressContentEditableWarning
                                            onKeyDown={onEditableKeyDown}
                                            className={`font-medium truncate outline-none ${
                                                isEditing ? "rounded-md px-1 ring-2 ring-neutral-200" : ""
                                            }`}
                                            title={isEditing ? "编辑资产名称（Enter=保存，Esc=取消）" : ""}
                                        >
                                            {a.name}
                                        </div>
                                        {/* 备注（可编辑，单行） */}
                                        <div
                                            ref={isEditing ? noteRef : undefined}
                                            contentEditable={isEditing}
                                            suppressContentEditableWarning
                                            onKeyDown={onEditableKeyDown}
                                            className={`text-xs text-neutral-500 mt-1 truncate outline-none ${
                                                isEditing ? "rounded-md px-1 ring-2 ring-neutral-200" : ""
                                            }`}
                                            title={isEditing ? "编辑备注（单行；Enter=保存，Esc=取消）" : a.note || ""}
                                        >
                                            {a.note || ""}
                                        </div>
                                        <div className="text-sm text-neutral-500 mt-2">
                                            余额：{fmtInt(balances[a.id] ?? 0)}
                                        </div>
                                    </div>
                                    <div className="shrink-0 flex gap-2">
                                        {isEditing ? (
                                            <>
                                                <button
                                                    className="h-9 px-3 rounded-xl bg-neutral-900 text-white text-sm cursor-pointer"
                                                    onClick={() => saveEdit(a)}
                                                >
                                                    保存
                                                </button>
                                                <button
                                                    className="h-9 px-3 rounded-xl border border-neutral-300 text-sm cursor-pointer hover:bg-neutral-50"
                                                    onClick={cancelEdit}
                                                >
                                                    取消
                                                </button>
                                            </>
                                        ) : (
                                            <>
                                                <button
                                                    className="h-9 px-3 rounded-xl border border-neutral-300 text-sm cursor-pointer hover:bg-neutral-50"
                                                    onClick={() => startEdit(a)}
                                                >
                                                    编辑
                                                </button>
                                                <button
                                                    className="h-9 px-3 rounded-xl border border-neutral-300 text-sm cursor-pointer hover:bg-neutral-50 text-red-600"
                                                    onClick={() => onRemove(a.id)}
                                                >
                                                    删除
                                                </button>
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
                        <TransferForm
                            assets={assets}
                            onAddTransfer={onAddTransfer}
                            amountInputRef={amountInputRef}
                        />
                    </div>

                    {/* 转移列表（下，倒序 + 行内编辑） */}
                    <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
                        <div className="text-sm text-neutral-600 px-4 py-2.5 leading-6">
                            转移记录（按日期倒序）
                        </div>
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
                                    {sortedTransfers.map((tr) => {
                                        const isEditing = trEditingId === tr.id && trDraft;
                                        return (
                                            <React.Fragment key={tr.id}>
                                                <tr className="border-t border-neutral-100 align-top">
                                                    {/* 日期 */}
                                                    <td className="p-3 whitespace-nowrap">
                                                        {isEditing ? (
                                                            <input
                                                                type="date"
                                                                className="border rounded px-2 py-1 h-9 focus:outline-none focus:ring-2 focus:ring-neutral-200"
                                                                value={trDraft!.date}
                                                                onChange={(e) =>
                                                                    setTrDraft((d) =>
                                                                        d ? { ...d, date: e.target.value } : d
                                                                    )
                                                                }
                                                            />
                                                        ) : (
                                                            tr.date
                                                        )}
                                                    </td>
                                                    {/* 类型 */}
                                                    <td className="p-3 whitespace-nowrap">
                                                        {isEditing ? (
                                                            <select
                                                                className="border rounded px-2 py-1 h-9 focus:outline-none focus:ring-2 focus:ring-neutral-200"
                                                                value={trDraft!.kind}
                                                                onChange={(e) =>
                                                                    setTrDraft((d) =>
                                                                        d ? { ...d, kind: e.target.value as any } : d
                                                                    )
                                                                }
                                                            >
                                                                <option value="settlement">结清转移</option>
                                                                <option value="normal">普通转移</option>
                                                            </select>
                                                        ) : tr.kind === "settlement" ? (
                                                            "结清转移"
                                                        ) : (
                                                            "普通转移"
                                                        )}
                                                    </td>
                                                    {/* 从 */}
                                                    <td className="p-3 whitespace-nowrap">
                                                        {isEditing ? (
                                                            <select
                                                                className="border rounded px-2 py-1 h-9 focus:outline-none focus:ring-2 focus:ring-neutral-200"
                                                                value={trDraft!.fromAssetId}
                                                                onChange={(e) =>
                                                                    setTrDraft((d) =>
                                                                        d ? { ...d, fromAssetId: e.target.value } : d
                                                                    )
                                                                }
                                                            >
                                                                {assets.map((a) => (
                                                                    <option key={a.id} value={a.id}>
                                                                        {a.name}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        ) : (
                                                            assets.find((a) => a.id === tr.fromAssetId)?.name || "—"
                                                        )}
                                                    </td>
                                                    {/* 到 */}
                                                    <td className="p-3 whitespace-nowrap">
                                                        {isEditing ? (
                                                            <select
                                                                className="border rounded px-2 py-1 h-9 focus:outline-none focus:ring-2 focus:ring-neutral-200"
                                                                value={trDraft!.toAssetId}
                                                                onChange={(e) =>
                                                                    setTrDraft((d) =>
                                                                        d ? { ...d, toAssetId: e.target.value } : d
                                                                    )
                                                                }
                                                            >
                                                                {assets.map((a) => (
                                                                    <option key={a.id} value={a.id}>
                                                                        {a.name}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        ) : (
                                                            "→ " +
                                                            (assets.find((a) => a.id === tr.toAssetId)?.name || "—")
                                                        )}
                                                    </td>
                                                    {/* 金额 */}
                                                    <td className="p-3 text-right whitespace-nowrap">
                                                        {isEditing ? (
                                                            <input
                                                                type="text"
                                                                inputMode="numeric"
                                                                className="border rounded px-2 py-1 h-9 w-28 text-right focus:outline-none focus:ring-2 focus:ring-neutral-200"
                                                                value={String(trDraft!.amount)}
                                                                onChange={(e) =>
                                                                    setTrDraft((d) =>
                                                                        d
                                                                            ? {
                                                                                ...d,
                                                                                amount: Number(
                                                                                    (e.target.value || "").replace(/[^0-9]/g, "")
                                                                                ),
                                                                            }
                                                                            : d
                                                                    )
                                                                }
                                                            />
                                                        ) : (
                                                            fmtInt(tr.amount)
                                                        )}
                                                    </td>
                                                    {/* 备注 */}
                                                    <td className="p-3 max-w-[240px]">
                                                        {isEditing ? (
                                                            <input
                                                                type="text"
                                                                className="border rounded px-2 py-1 h-9 w-full focus:outline-none focus:ring-2 focus:ring-neutral-200"
                                                                value={trDraft!.note ?? ""}
                                                                onChange={(e) =>
                                                                    setTrDraft((d) =>
                                                                        d ? { ...d, note: e.target.value } : d
                                                                    )
                                                                }
                                                            />
                                                        ) : (
                                                            <span
                                                                className="truncate inline-block max-w-[240px]"
                                                                title={tr.note}
                                                            >
                                  {tr.note}
                                </span>
                                                        )}
                                                    </td>
                                                    {/* 操作 */}
                                                    <td className="p-3 text-right whitespace-nowrap">
                                                        {isEditing ? (
                                                            <>
                                                                <button
                                                                    className="rounded border px-2 py-1 text-sm cursor-pointer hover:bg-neutral-50 mr-2"
                                                                    onClick={trSave}
                                                                >
                                                                    保存
                                                                </button>
                                                                <button
                                                                    className="rounded border px-2 py-1 text-sm cursor-pointer hover:bg-neutral-50"
                                                                    onClick={trCancel}
                                                                >
                                                                    取消
                                                                </button>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <button
                                                                    className="rounded border px-2 py-1 text-sm cursor-pointer hover:bg-neutral-50 mr-2"
                                                                    onClick={() => trStartEdit(tr)}
                                                                >
                                                                    编辑
                                                                </button>
                                                                <button
                                                                    className="rounded border px-2 py-1 text-sm cursor-pointer hover:bg-neutral-50 text-red-600"
                                                                    onClick={() => onRemoveTransfer(tr.id)}
                                                                >
                                                                    删除
                                                                </button>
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
