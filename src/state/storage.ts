import type { AppState, Category } from "../types";
import { uid } from "../utils/misc";

export const STORAGE_KEY = "ledger_app_state_v1";

// —— 默认类别 —— //
export const DEFAULT_CATEGORIES: Category[] = [
    { id: uid(), name: "餐饮", emoji: "🍜", type: "expense" },
    { id: uid(), name: "交通", emoji: "🚌", type: "expense" },
    { id: uid(), name: "购物", emoji: "🛍️", type: "expense" },
    { id: uid(), name: "转账", emoji: "🔁", type: "expense" },
    { id: uid(), name: "工资", emoji: "💼", type: "income" },
    { id: uid(), name: "红包", emoji: "🧧", type: "income" },
];

// —— 默认状态 —— //
export const DEFAULT_STATE: AppState = {
    assets: [
        { id: uid(), name: "现金" },
        { id: uid(), name: "银行卡" },
    ],
    categories: DEFAULT_CATEGORIES,
    txns: [],
    transfers: [],
};

// —— 读取本地存储（向后兼容：transfers 可能不存在） —— //
export function loadState(): AppState {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return DEFAULT_STATE;
        const data = JSON.parse(raw) as Partial<AppState>;
        return {
            assets: data.assets ?? DEFAULT_STATE.assets,
            categories: data.categories ?? DEFAULT_STATE.categories,
            txns: data.txns ?? [],
            transfers: data.transfers ?? [],
        };
    } catch {
        return DEFAULT_STATE;
    }
}

// —— 保存至本地存储 —— //
export function saveState(state: AppState) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
