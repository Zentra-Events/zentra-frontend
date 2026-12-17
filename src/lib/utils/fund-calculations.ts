"use client";

import type { FundAllocation } from "@/types/fund-allocation";
import type { FundEntitySummary } from "@/types/fund-allocation";
import type { FundTransaction } from "@/types/fund-allocation";
import type { FundSummaryRow } from "@/types/fund-allocation";

/**
 * Centralized financial calculations for the Fund Allocation & Tracking module.
 *
 * All calculations follow the backend accounting model:
 *   Available Balance = Allocated + Completed Returns + Transfer In
 *                       - Expenses - Salary - Transfer Out
 *
 * Pending/rejected transactions never affect completed balances.
 * Transfers do not create new funds at the entity level.
 */

/** Sum of successfully completed fund allocations. */
export function computeTotalAllocated(allocations: FundAllocation[]): number {
    return allocations.reduce((sum, a) => sum + (a.totalAllocated ?? 0), 0);
}

/** Sum of recorded expenses associated with the relevant entity. */
export function computeTotalExpenses(allocations: FundAllocation[]): number {
    return allocations.reduce((sum, a) => sum + (a.totalExpenses ?? 0), 0);
}

/** Salary allocated – tracked separately from expenses in the backend model. */
export function computeTotalSalary(
    allocations: FundAllocation[],
    salaryTransactions: FundTransaction[]
): number {
    const fromAllocations = allocations.reduce((sum, a) => sum + (a.totalSalaryAdvanced ?? 0), 0);
    const fromTransactions = salaryTransactions.reduce(
        (sum, t) =>
            t.type === "salary" && t.status === "completed"
                ? sum + t.amount
                : sum,
        0
    );
    return fromAllocations + fromTransactions;
}

/** Completed returned amount (not pending). */
export function computeTotalReturned(
    allocations: FundAllocation[],
    returnTransactions: FundTransaction[]
): number {
    const fromTransactions = returnTransactions.reduce(
        (sum, t) =>
            t.type === "return" && t.status === "completed"
                ? sum + t.amount
                : sum,
        0
    );
    return fromTransactions;
}

/** Total transfer-in amount (completed only). */
export function computeTotalTransferIn(
    transactions: FundTransaction[],
    entityId: string,
    entityType: "user" | "event"
): number {
    return transactions.reduce((sum, t) => {
        if (t.type !== "transfer" || t.status !== "completed") return sum;
        if (entityType === "user") {
            return t.destinationUserId === entityId ? sum + t.amount : sum;
        }
        return t.eventId === entityId ? sum + t.amount : sum;
    }, 0);
}

/** Total transfer-out amount (completed only). */
export function computeTotalTransferOut(
    transactions: FundTransaction[],
    entityId: string,
    entityType: "user" | "event"
): number {
    return transactions.reduce((sum, t) => {
        if (t.type !== "transfer" || t.status !== "completed") return sum;
        if (entityType === "user") {
            return t.sourceUserId === entityId ? sum + t.amount : sum;
        }
        return t.eventId === entityId ? sum + t.amount : sum;
    }, 0);
}

/**
 * Available balance following the backend accounting model.
 * Pending returns do not increase the balance.
 */
export function computeAvailableBalance(params: {
    totalAllocated: number;
    totalExpenses: number;
    totalSalary: number;
    totalReturned: number;
    totalTransferIn: number;
    totalTransferOut: number;
}): number {
    return (
        params.totalAllocated +
        params.totalReturned +
        params.totalTransferIn -
        params.totalExpenses -
        params.totalSalary -
        params.totalTransferOut
    );
}

/** Pending return amount that has not yet affected the balance. */
export function computeReturnPending(
    transactions: FundTransaction[],
    entityId: string,
    entityType: "user" | "event"
): number {
    return transactions.reduce((sum, t) => {
        if (t.type !== "return" || t.status !== "pending") return sum;
        if (entityType === "user") {
            return t.userId === entityId ? sum + t.amount : sum;
        }
        return t.eventId === entityId ? sum + t.amount : sum;
    }, 0);
}

/**
 * Build summary rows (per event or per user) from allocations.
 * Each row shows allocated, expenses, salary, returned, and balance.
 */
export function buildSummaryRows(
    allocations: FundAllocation[],
    entityIdField: "eventId" | "assigneeUserId" | "userId",
    nameField: "eventName" | "assignedUserId"
): FundSummaryRow[] {
    const grouped = new Map<
        string,
        { id: string; name: string; allocated: number; expenses: number; salary: number; returned: number; balance: number }
    >();

    for (const a of allocations) {
        const key = a[entityIdField] ?? "";
        const name = a[nameField] ?? a.userId ?? a.eventName ?? "—";
        if (!key) continue;
        if (!grouped.has(key)) {
            grouped.set(key, {
                id: key,
                name,
                allocated: 0,
                expenses: 0,
                salary: 0,
                returned: 0,
                balance: 0,
            });
        }
        const row = grouped.get(key)!;
        row.allocated += a.totalAllocated ?? 0;
        row.expenses += a.totalExpenses ?? 0;
        row.salary += a.totalSalaryAdvanced ?? 0;
        row.returned += a.totalReturned ?? 0;
        row.balance += a.totalBalance ?? a.availableBalance ?? 0;
    }

    return Array.from(grouped.values()).map(row => ({
        id: row.id,
        name: row.name,
        allocated: row.allocated,
        expenses: row.expenses,
        salary: row.salary,
        returned: row.returned,
        balance: row.balance,
    }));
}

/** Compute a full entity summary from allocations and transactions. */
export function computeEntitySummary(
    entityId: string,
    entityName: string,
    allocations: FundAllocation[],
    transactions: FundTransaction[],
    entityType: "user" | "event"
): FundEntitySummary {
    const totalAllocated = computeTotalAllocated(allocations);
    const totalExpenses = computeTotalExpenses(allocations);
    const totalSalary = computeTotalSalary(allocations, transactions);
    const totalReturned = allocations.reduce((sum, a) => sum + (a.totalReturned ?? 0), 0)
        || computeTotalReturned(allocations, transactions);
    const totalTransferIn = allocations.reduce((sum, a) => sum + (a.totalTransferredIn ?? 0), 0)
        || computeTotalTransferIn(transactions, entityId, entityType);
    const totalTransferOut = allocations.reduce((sum, a) => sum + (a.totalTransferredOut ?? 0), 0)
        || computeTotalTransferOut(transactions, entityId, entityType);
    const calculatedBalance = computeAvailableBalance({
        totalAllocated,
        totalExpenses,
        totalSalary,
        totalReturned,
        totalTransferIn,
        totalTransferOut,
    });
    const reportedBalance = allocations.reduce((sum, a) => sum + (a.availableBalance ?? 0), 0);
    const availableBalance = allocations.some(a => typeof a.availableBalance === "number")
        ? reportedBalance
        : calculatedBalance;
    const returnPending = computeReturnPending(transactions, entityId, entityType);

    return {
        entityId,
        entityName,
        totalAllocated,
        totalExpenses,
        totalSalary,
        totalReturned,
        totalTransferIn,
        totalTransferOut,
        availableBalance,
        returnPending,
    };
}

/** Format an amount for display with currency. */
export function formatAmount(amount: number): string {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
    }).format(amount);
}

/** Get a CSS color class for a balance value. */
export function balanceColorClass(balance: number): string {
    if (balance > 0) return "text-success";
    if (balance < 0) return "text-error";
    return "text-muted-foreground";
}

/** Get a badge variant for a transaction status. */
export function statusBadgeVariant(status: string): "default" | "success" | "warning" | "danger" | "info" {
    switch (status) {
        case "completed":
            return "success";
        case "pending":
            return "warning";
        case "rejected":
            return "danger";
        case "processed":
            return "info";
        default:
            return "default";
    }
}

/** Get a label for a transaction type. */
export function transactionTypeLabel(type: string): string {
    const labels: Record<string, string> = {
        allocation: "Allocation",
        transfer: "Transfer",
        salary: "Salary",
        return: "Return",
        expense: "Expense",
    };
    return labels[type] || type;
}
