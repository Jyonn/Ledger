import React from "react";

export default function StatCard({ title, value, sub }: { title: string; value: string; sub?: string }) {
    return (
        <div className="rounded-2xl border border-neutral-200 bg-white p-5">
            <div className="text-sm text-neutral-500">{title}</div>
            <div className="text-2xl font-bold mt-1">{value}</div>
            {sub && <div className="text-xs text-neutral-500 mt-1">{sub}</div>}
        </div>
    );
}
