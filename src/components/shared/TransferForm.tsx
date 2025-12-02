import React, { useState } from "react";
import type { Asset, Transfer } from "../../types";
import { todayISO } from "../../utils/misc";

export default function TransferForm({
                                         assets,
                                         onAddTransfer,
                                         amountInputRef,
                                     }: {
    assets: Asset[];
    onAddTransfer: (tr: Omit<Transfer, "id">) => void;
    amountInputRef?: React.RefObject<HTMLInputElement>;
}) {
    const [date, setDate] = useState(todayISO());
    const [fromId, setFromId] = useState<string>(assets[0]?.id ?? "");
    const [toId, setToId] = useState<string>(assets[0]?.id ?? "");
    const [amount, setAmount] = useState<string>("");
    const [kind, setKind] = useState<"settlement" | "normal">("settlement");
    const [note, setNote] = useState("");

    function submit(e?: React.FormEvent) {
        if (e) e.preventDefault();
        const a = Math.round(Number(amount || "0"));
        if (!date || !fromId || !toId || fromId === toId || !a) return;
        onAddTransfer({
            date,
            fromAssetId: fromId,
            toAssetId: toId,
            amount: Math.abs(a),
            kind,
            note: note || undefined,
        });
        setAmount("");
        setNote("");
    }

    return (
        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
            <h3 className="font-semibold mb-3">资产转移</h3>
            <form className="space-y-3" onSubmit={submit}>
                <div className="grid grid-cols-2 gap-2">
                    <input
                        type="date"
                        className="border rounded-xl px-3 py-2"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                    />
                    <input
                        ref={amountInputRef}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        className="border rounded-xl px-3 py-2"
                        placeholder="金额（整数）"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))}
                    />
                </div>
                <div className="grid grid-cols-2 gap-2">
                    <select
                        className="border rounded-xl px-3 py-2"
                        value={fromId}
                        onChange={(e) => setFromId(e.target.value)}
                    >
                        {assets.map((a) => (
                            <option key={a.id} value={a.id}>
                                {a.name}
                            </option>
                        ))}
                    </select>
                    <select
                        className="border rounded-xl px-3 py-2"
                        value={toId}
                        onChange={(e) => setToId(e.target.value)}
                    >
                        {assets.map((a) => (
                            <option key={a.id} value={a.id}>
                                {a.name}
                            </option>
                        ))}
                    </select>
                </div>
                <div className="flex gap-3 text-sm">
                    <label className="flex items-center gap-1 cursor-pointer">
                        <input
                            type="radio"
                            checked={kind === "settlement"}
                            onChange={() => setKind("settlement")}
                        />
                        结清转移（计入结算抵扣）
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                        <input
                            type="radio"
                            checked={kind === "normal"}
                            onChange={() => setKind("normal")}
                        />
                        普通转移（不计入结算）
                    </label>
                </div>
                <input
                    className="w-full border rounded-xl px-3 py-2"
                    placeholder="备注（可选）"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                />
                <button
                    type="submit"
                    className="w-full rounded-xl bg-neutral-900 text-white py-2 text-sm cursor-pointer"
                >
                    添加转移
                </button>
            </form>
        </div>
    );
}
