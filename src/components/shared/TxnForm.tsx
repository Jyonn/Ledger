import React, { useEffect, useRef, useState } from "react";
import type { AppState, Txn } from "../../types";
import { todayISO } from "../../utils/misc";
import { useAltHotkeySelect } from "../../hooks/useAltHotkeySelect";

type Opt = { value: string; label: string; hotkey?: string };

export default function TxnForm({
                                    state,
                                    onAdd,
                                }: {
    state: AppState;
    onAdd: (txn: Omit<Txn, "id">) => void;
}) {
    const [date, setDate] = useState(todayISO());
    const [type, setType] = useState<"expense" | "income">("expense");
    const [amount, setAmount] = useState<string>("");
    const [categoryId, setCategoryId] = useState<string>(
        state.categories.find((c) => c.type === type)?.id ?? ""
    );
    const [plannedAssetId, setPlannedAssetId] = useState<string>(
        state.assets[0]?.id ?? ""
    );
    const [actualAssetId, setActualAssetId] = useState<string>(
        state.assets[0]?.id ?? ""
    );
    const [sameAsset, setSameAsset] = useState<boolean>(true);
    const [note, setNote] = useState("");

    const dateRef = useRef<HTMLInputElement>(null);
    const amtRef = useRef<HTMLInputElement>(null);
    const catRef = useRef<HTMLSelectElement>(null);
    const planRef = useRef<HTMLSelectElement>(null);
    const actRef = useRef<HTMLSelectElement>(null);
    const noteRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        const first = state.categories.find((c) => c.type === type);
        setCategoryId(first?.id ?? "");
    }, [type, state.categories]);

    useEffect(() => {
        if (sameAsset) setActualAssetId(plannedAssetId);
    }, [sameAsset, plannedAssetId]);

    const letters = "abcdefghijklmnopqrstuvwxyz".split("");
    const withHotkeys = (arr: { value: string; label: string }[]): Opt[] =>
        arr.slice(0, 26).map((o, i) => ({ ...o, hotkey: letters[i] }));

    const categoryOptions = withHotkeys(
        state.categories
            .filter((c) => c.type === type)
            .map((c) => ({ value: c.id, label: `${c.emoji} ${c.name}` }))
    );
    const assetOptions = withHotkeys(
        state.assets.map((a) => ({ value: a.id, label: a.name }))
    );

    const bindHotkey = (
        e: React.KeyboardEvent<HTMLSelectElement>,
        options: Opt[],
        setValue: (v: string) => void
    ) => {
        const k = e.key.toLowerCase();
        if (k.length === 1 && k >= "a" && k <= "z") {
            const hit = options.find((o) => o.hotkey === k);
            if (hit) {
                e.preventDefault();
                setValue(hit.value);
            }
        }
    };

    // 展开下拉时 Alt+字母定位
    useAltHotkeySelect(catRef, categoryOptions);
    useAltHotkeySelect(planRef, assetOptions);
    useAltHotkeySelect(actRef, assetOptions);

    function submit(e?: React.FormEvent) {
        if (e) e.preventDefault();
        const amt = Math.round(Number(amount));
        if (!date || !amt || !categoryId) return;
        const txn = {
            date,
            type,
            amount: Math.abs(amt),
            categoryId,
            plannedAssetId,
            actualAssetId: sameAsset ? plannedAssetId : actualAssetId,
            note: note || undefined,
        };
        onAdd(txn);
        setAmount("");
        setNote("");
    }

    return (
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
            <h3 className="font-semibold mb-3">新增流水</h3>
            <form onSubmit={(e) => submit(e)} className="space-y-3">
                <div className="flex gap-3 text-sm">
                    <label className="flex items-center gap-1 cursor-pointer">
                        <input
                            type="radio"
                            checked={type === "expense"}
                            onChange={() => setType("expense")}
                        />{" "}
                        支出
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                        <input
                            type="radio"
                            checked={type === "income"}
                            onChange={() => setType("income")}
                        />{" "}
                        收入
                    </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                    <input
                        ref={dateRef}
                        type="date"
                        className="border rounded-xl px-3 py-2"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                    />
                    <input
                        ref={amtRef}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        className="border rounded-xl px-3 py-2"
                        placeholder="金额（整数）"
                        value={amount}
                        onChange={(e) => {
                            const v = e.target.value.replace(/[^0-9]/g, "");
                            setAmount(v);
                        }}
                    />
                </div>

                <select
                    ref={catRef}
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    onKeyDown={(e) => bindHotkey(e, categoryOptions, setCategoryId)}
                    className="border rounded-xl px-3 py-2 w-full"
                >
                    <option value="">选择类别</option>
                    {categoryOptions.map((o) => (
                        <option key={o.value} value={o.value}>
                            {o.hotkey ? `(${o.hotkey}) ` : ""}
                            {o.label}
                        </option>
                    ))}
                </select>

                <div className="grid grid-cols-2 gap-2 items-center">
                    <select
                        ref={planRef}
                        value={plannedAssetId}
                        onChange={(e) => setPlannedAssetId(e.target.value)}
                        onKeyDown={(e) => bindHotkey(e, assetOptions, setPlannedAssetId)}
                        className="border rounded-xl px-3 py-2"
                    >
                        {assetOptions.map((o) => (
                            <option key={o.value} value={o.value}>
                                {o.hotkey ? `(${o.hotkey}) ` : ""}
                                {o.label}
                            </option>
                        ))}
                    </select>

                    <label className="flex items-center gap-2 text-sm cursor-pointer">
                        <input
                            type="checkbox"
                            checked={sameAsset}
                            onChange={(e) => setSameAsset(e.target.checked)}
                        />{" "}
                        实际资产与计划一致
                    </label>

                    <select
                        ref={actRef}
                        value={sameAsset ? plannedAssetId : actualAssetId}
                        onChange={(e) => setActualAssetId(e.target.value)}
                        onKeyDown={(e) =>
                            !sameAsset && bindHotkey(e, assetOptions, setActualAssetId)
                        }
                        className="border rounded-xl px-3 py-2 col-span-2"
                        disabled={sameAsset}
                    >
                        {assetOptions.map((o) => (
                            <option key={o.value} value={o.value}>
                                {o.hotkey ? `(${o.hotkey}) ` : ""}
                                {o.label}
                            </option>
                        ))}
                    </select>
                </div>

                <input
                    ref={noteRef}
                    type="text"
                    className="border rounded-xl px-3 py-2 w-full"
                    placeholder="备注（可选）"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                />

                <button
                    type="submit"
                    className="w-full rounded-xl bg-neutral-900 text-white py-2 text-sm cursor-pointer"
                >
                    回车添加
                </button>
                <p className="text-xs text-neutral-500">
                    提示：未展开时可直接按 a/b/c…；展开时按 <b>Alt+a/b/c…</b> 快速定位；Tab/Shift+Tab
                    切换；Enter 提交。
                </p>
            </form>
        </div>
    );
}
