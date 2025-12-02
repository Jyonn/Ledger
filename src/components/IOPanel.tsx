import React from "react";

export default function IOPanel({
                                    onExport,
                                    onImport,
                                }: {
    onExport: () => void;
    onImport: (files: FileList | null) => void;
}) {
    return (
        <div className="grid md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-neutral-200 bg-white p-4 self-start">
                <h3 className="font-semibold mb-2">导出数据</h3>
                <p className="text-sm text-neutral-500 mb-3">
                    以 JSON 文件形式导出当前所有资产、类别、流水与转移记录。
                </p>
                <button
                    onClick={onExport}
                    className="rounded-xl bg-neutral-900 text-white px-4 py-2 text-sm cursor-pointer"
                >
                    导出 JSON
                </button>
            </div>
            <div className="rounded-2xl border border-neutral-200 bg-white p-4 self-start">
                <h3 className="font-semibold mb-2">导入数据</h3>
                <p className="text-sm text-neutral-500 mb-3">
                    选择先前导出的 JSON 文件进行恢复。导入将覆盖当前数据。
                </p>
                <input
                    type="file"
                    accept="application/json,.json"
                    onChange={(e) => onImport(e.target.files)}
                    className="cursor-pointer"
                />
            </div>
        </div>
    );
}
