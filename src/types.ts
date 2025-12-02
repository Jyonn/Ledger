// 仅放类型（无业务逻辑）
export type Asset = { id: string; name: string; note?: string };

export type Category = {
    id: string;
    name: string;
    emoji: string;
    type: "expense" | "income";
    note?: string;
};

export type Txn = {
    id: string;
    date: string;                 // YYYY-MM-DD
    amount: number;               // 整数金额；type 决定收/支
    type: "expense" | "income";
    categoryId: string;
    plannedAssetId: string;       // 计划使用资产
    actualAssetId: string;        // 实际使用资产
    note?: string;
};

export type Transfer = {
    id: string;
    date: string;                 // YYYY-MM-DD
    fromAssetId: string;
    toAssetId: string;
    amount: number;
    kind: "settlement" | "normal";
    note?: string;
};

export type AppState = {
    assets: Asset[];
    categories: Category[];
    txns: Txn[];
    transfers: Transfer[];
};
