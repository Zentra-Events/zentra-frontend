/**
 * Transaction type / status mapping utilities for the Transaction History UI.
 *
 * Aligned with the backend `/transactions` GET contract (swagger `transaction-controller`):
 *   - transactionType enum: FUND_ALLOCATION, FUND_TRANSFER, EVENT_TRANSFER, EXPENSE,
 *     SALARY_ADVANCE, RETURN_REQUEST, FUND_RETURN, FUND_WITHDRAWAL, REVERSAL
 *   - transactionStatus enum: PENDING, COMPLETED, REJECTED, CANCELLED, REVERSED
 */

export type BackendTransactionType =
    | "FUND_ALLOCATION"
    | "FUND_TRANSFER"
    | "EVENT_TRANSFER"
    | "EXPENSE"
    | "SALARY_ADVANCE"
    | "SALARY_ADVANCE_RETURN"
    | "RETURN_REQUEST"
    | "FUND_RETURN"
    | "FUND_WITHDRAWAL"
    | "REVERSAL";

export type BackendTransactionStatus =
    | "PENDING"
    | "COMPLETED"
    | "REJECTED"
    | "CANCELLED"
    | "REVERSED";

/** Credit / incoming transaction types (styled green). */
export const CREDIT_TRANSACTION_TYPES: BackendTransactionType[] = [
    "FUND_ALLOCATION",
    "FUND_TRANSFER",
    "EVENT_TRANSFER",
    "SALARY_ADVANCE",
    "REVERSAL",
];

/** Debit / outgoing transaction types (styled red). */
export const DEBIT_TRANSACTION_TYPES: BackendTransactionType[] = [
    "EXPENSE",
    "RETURN_REQUEST",
    "FUND_RETURN",
    "FUND_WITHDRAWAL",
    "SALARY_ADVANCE_RETURN",
];

export const ALL_TRANSACTION_TYPES: BackendTransactionType[] = [
    ...CREDIT_TRANSACTION_TYPES,
    ...DEBIT_TRANSACTION_TYPES,
];

/** All transaction status values defined by the backend contract. */
export const ALL_TRANSACTION_STATUSES: BackendTransactionStatus[] = [
    "PENDING",
    "COMPLETED",
    "REJECTED",
    "CANCELLED",
    "REVERSED",
];

export function isCreditTransactionType(type?: string | null): type is BackendTransactionType {
    return Boolean(type) && CREDIT_TRANSACTION_TYPES.includes(type as BackendTransactionType);
}

export function isDebitTransactionType(type?: string | null): type is BackendTransactionType {
    return Boolean(type) && DEBIT_TRANSACTION_TYPES.includes(type as BackendTransactionType);
}

/**
 * Centralized transaction-type -> visual styling mapping.
 * Transaction type (not the amount sign) determines the color.
 */
export interface TransactionTypeStyle {
    variant: "default" | "success" | "warning" | "danger" | "info";
    amountClass: string;
    iconClass: string;
}

export function getTransactionTypeStyle(type?: string | null): TransactionTypeStyle {
    if (isCreditTransactionType(type)) {
        return {
            variant: "success",
            amountClass: "text-success",
            iconClass: "bg-emerald-100 text-emerald-600",
        };
    }
    if (isDebitTransactionType(type)) {
        return {
            variant: "danger",
            amountClass: "text-error",
            iconClass: "bg-error/10 text-error",
        };
    }
    return {
        variant: "default",
        amountClass: "text-muted-foreground",
        iconClass: "bg-muted text-muted-foreground",
    };
}

/** Centralized transaction-status -> badge variant mapping. */
export function getStatusBadgeVariant(
    status?: string | null,
): "default" | "success" | "warning" | "danger" | "info" {
    switch (status) {
        case "PENDING":
            return "warning";
        case "COMPLETED":
            return "success";
        case "REJECTED":
            return "danger";
        case "CANCELLED":
            return "default";
        case "REVERSED":
            return "warning";
        default:
            return "default";
    }
}

export const TRANSACTION_TYPE_LABELS: Record<BackendTransactionType, string> = {
    FUND_ALLOCATION: "FUND ALLOCATION",
    FUND_TRANSFER: "FUND TRANSFER",
    EVENT_TRANSFER: "EVENT TRANSFER",
    SALARY_ADVANCE: "SALARY ADVANCE",
    REVERSAL: "REVERSAL",
    EXPENSE: "EXPENSE",
    RETURN_REQUEST: "RETURN REQUEST",
    FUND_RETURN: "FUND RETURN",
    FUND_WITHDRAWAL: "FUND WITHDRAWAL",
    SALARY_ADVANCE_RETURN: "SALARY ADVANCE RETURN",
};

const STATUS_LABELS: Record<BackendTransactionStatus, string> = {
    PENDING: "Pending",
    COMPLETED: "Completed",
    REJECTED: "Rejected",
    CANCELLED: "Cancelled",
    REVERSED: "Reversed",
};

export function getTransactionTypeLabel(type?: string | null): string {
    const key = (type ?? "FUND_ALLOCATION") as BackendTransactionType;
    return TRANSACTION_TYPE_LABELS[key] ?? type?.replaceAll("_", " ") ?? "Transaction";
}

export function getTransactionStatusLabel(status?: string | null): string {
    const key = (status ?? "PENDING") as BackendTransactionStatus;
    return STATUS_LABELS[key] ?? status?.replaceAll("_", " ") ?? "Unknown";
}
