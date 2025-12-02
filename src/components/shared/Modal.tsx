import React from "react";

export default function Modal({
                                  open,
                                  onClose,
                                  title,
                                  children,
                                  footer,
                              }: {
    open: boolean;
    onClose: () => void;
    title?: React.ReactNode;
    children?: React.ReactNode;
    footer?: React.ReactNode;
}) {
    if (!open) return null;
    return (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
            {/* 背景遮罩 */}
            <div
                className="absolute inset-0 bg-black/40"
                onClick={onClose}
                aria-hidden
            />
            {/* 面板（移动端底部抽屉，>=sm 居中对话框） */}
            <div className="relative w-full sm:w-[560px] bg-white rounded-t-2xl sm:rounded-2xl shadow-lg overflow-hidden">
                <div className="px-4 sm:px-5 py-3 border-b border-neutral-200 flex items-center justify-between">
                    <div className="font-medium text-base">{title}</div>
                    <button
                        className="p-1 rounded hover:bg-neutral-100 cursor-pointer"
                        onClick={onClose}
                        aria-label="Close"
                        title="关闭"
                    >
                        ✕
                    </button>
                </div>
                <div className="p-4 sm:p-5">{children}</div>
                {footer && (
                    <div className="px-4 sm:px-5 py-3 border-t border-neutral-200 flex justify-end gap-2">
                        {footer}
                    </div>
                )}
            </div>
        </div>
    );
}

