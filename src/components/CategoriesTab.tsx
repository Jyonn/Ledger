import React, { useRef, useState } from "react";
import type { Category } from "../types";

export default function CategoriesTab({
                                          categories,
                                          onAdd,
                                          onUpdate,
                                          onRemove,
                                      }: {
    categories: Category[];
    onAdd: (name: string, emoji: string, type: Category["type"]) => void;
    onUpdate: (c: Category) => void;
    onRemove: (id: string) => void;
}) {
    const [name, setName] = useState("");
    const [emoji, setEmoji] = useState("💡");
    const [type, setType] = useState<Category["type"]>("expense");

    function submitAdd(e?: React.FormEvent) {
        if (e) e.preventDefault();
        if (!name.trim()) return;
        onAdd(name.trim(), emoji || "❓", type);
        setName("");
        setEmoji("💡");
    }

    // contentEditable
    const [editingId, setEditingId] = useState<string>("");
    const emojiRef = useRef<HTMLDivElement>(null);
    const nameRef = useRef<HTMLDivElement>(null);
    const [draftType, setDraftType] = useState<Category["type"]>("expense");

    const startEdit = (c: Category) => {
        setEditingId(c.id);
        setDraftType(c.type);
        requestAnimationFrame(() => {
            if (emojiRef.current) emojiRef.current.innerText = c.emoji || "";
            if (nameRef.current) nameRef.current.innerText = c.name || "";
            nameRef.current?.focus();
        });
    };
    const cancelEdit = () => {
        setEditingId("");
    };
    const saveEdit = (c: Category) => {
        const newEmoji = (emojiRef.current?.innerText || "").trim() || "❓";
        const newName = (nameRef.current?.innerText || "").trim();
        if (!newName) return;
        onUpdate({ ...c, emoji: newEmoji, name: newName, type: draftType });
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

    return (
        <div className="space-y-6">
            {/* 新增类别（上） */}
            <div className="rounded-2xl border border-neutral-200 bg-white p-4">
                <h3 className="font-semibold mb-3">新增类别</h3>
                <form className="space-y-3" onSubmit={submitAdd}>
                    <div className="flex gap-2">
                        <input
                            className="w-20 border rounded-xl px-3 py-2"
                            value={emoji}
                            onChange={(e) => setEmoji(e.target.value)}
                        />
                        <input
                            className="flex-1 border rounded-xl px-3 py-2"
                            placeholder="类别名称，如 餐饮"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                        />
                    </div>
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
                    <button
                        type="submit"
                        className="w-full rounded-xl bg-neutral-900 text-white py-2 text-sm cursor-pointer"
                    >
                        添加
                    </button>
                </form>
            </div>

            {/* 列表（下） */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {categories.map((c) => {
                    const isEditing = editingId === c.id;
                    const typePill = (
                        <span
                            className={`inline-flex items-center px-2 h-6 rounded-full text-xs border cursor-pointer ${
                                (isEditing ? draftType : c.type) === "expense"
                                    ? "border-red-200 text-red-700 bg-red-50"
                                    : "border-green-200 text-green-700 bg-green-50"
                            }`}
                            title={isEditing ? "点击切换 支出/收入" : ""}
                            onClick={() => {
                                if (isEditing)
                                    setDraftType(draftType === "expense" ? "income" : "expense");
                            }}
                        >
              {(isEditing ? draftType : c.type) === "expense" ? "支出" : "收入"}
            </span>
                    );
                    return (
                        <div
                            key={c.id}
                            className="rounded-2xl border border-neutral-200 bg-white p-4 flex items-start justify-between"
                        >
                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    {/* emoji 可编辑 */}
                                    <div
                                        ref={isEditing ? emojiRef : undefined}
                                        contentEditable={isEditing}
                                        suppressContentEditableWarning
                                        onKeyDown={onEditableKeyDown}
                                        className={`text-2xl outline-none ${
                                            isEditing ? "rounded-md px-1 ring-2 ring-neutral-200" : ""
                                        }`}
                                        title={isEditing ? "编辑 Emoji（Enter=保存，Esc=取消）" : ""}
                                    >
                                        {c.emoji}
                                    </div>
                                    {/* 名称 可编辑 */}
                                    <div
                                        ref={isEditing ? nameRef : undefined}
                                        contentEditable={isEditing}
                                        suppressContentEditableWarning
                                        onKeyDown={onEditableKeyDown}
                                        className={`font-medium truncate outline-none ${
                                            isEditing ? "rounded-md px-1 ring-2 ring-neutral-200" : ""
                                        }`}
                                        title={isEditing ? "编辑名称（Enter=保存，Esc=取消）" : ""}
                                    >
                                        {c.name}
                                    </div>
                                    {typePill}
                                </div>
                            </div>
                            <div className="shrink-0 flex gap-2">
                                {isEditing ? (
                                    <>
                                        <button
                                            className="h-9 px-3 rounded-xl bg-neutral-900 text-white text-sm cursor-pointer"
                                            onClick={() => saveEdit(c)}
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
                                            onClick={() => startEdit(c)}
                                        >
                                            编辑
                                        </button>
                                        <button
                                            className="h-9 px-3 rounded-xl border border-neutral-300 text-sm cursor-pointer hover:bg-neutral-50 text-red-600"
                                            onClick={() => onRemove(c.id)}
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
    );
}
