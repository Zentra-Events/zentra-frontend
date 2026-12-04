
import type { BillStatus } from "@/types/bill";

/* ------------------------------------------------------------------ */
/*  Status catalogue                                                   */
/* ------------------------------------------------------------------ */

export const BILL_STATUSES: readonly BillStatus[] = [
    "DRAFT",
    "PENDING",
    "UNPAID",
    "PARTIALLY_PAID",
    "PAID",
    "OVERDUE",
    "CANCELLED",
    "REJECTED",
    "CREDIT_NOTE_ISSUED",
] as const;

export const BILL_STATUS_LABELS: Record<BillStatus, string> = {
    DRAFT: "Draft",
    PENDING: "Pending",
    UNPAID: "Unpaid",
    PARTIALLY_PAID: "Partially Paid",
    PAID: "Paid",
    OVERDUE: "Overdue",
    CANCELLED: "Cancelled",
    REJECTED: "Rejected",
    CREDIT_NOTE_ISSUED: "Credit Note Issued",
};

export const BILL_STATUS_VARIANTS: Record<
    BillStatus,
    "default" | "success" | "warning" | "danger" | "info"
> = {
    DRAFT: "default",
    PENDING: "warning",
    UNPAID: "warning",
    PARTIALLY_PAID: "info",
    PAID: "success",
    OVERDUE: "danger",
    CANCELLED: "default",
    REJECTED: "danger",
    CREDIT_NOTE_ISSUED: "info",
};

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

export function isBillStatus(value: unknown): value is BillStatus {
    return typeof value === "string" &&
        BILL_STATUSES.includes(value as BillStatus);
}

export function normalizeBillStatus(value: unknown): BillStatus | null {
    if (isBillStatus(value)) return value;

    // Handle older status values already stored in the database.
    switch (value) {
        case "DRAFT":
        case "UNPAID":
        case "PARTIALLY_PAID":
        case "OVERDUE":
            return "PENDING";
        default:
            return null;
    }
}

export function getBillStatusLabel(
    status: BillStatus | string | null | undefined,
): string {
    if (!status) return "Unknown";
    return BILL_STATUS_LABELS[status as BillStatus] ?? String(status);
}

export function getBillStatusVariant(
    status: BillStatus | string | null | undefined,
): "default" | "success" | "warning" | "danger" | "info" {
    if (!status) return "default";
    return BILL_STATUS_VARIANTS[status as BillStatus] ?? "default";
}

export function deriveBillStatus(
    outstandingAmount: number | null | undefined,
): BillStatus {
    if (
        outstandingAmount !== null &&
        outstandingAmount !== undefined &&
        outstandingAmount <= 0
    ) {
        return "PAID";
    }

    return "PENDING";
}

export function resolveBillStatus(
    status: BillStatus | string | null | undefined,
    outstandingAmount: number | null | undefined,
    _paidAmount: number | null | undefined,
): BillStatus {
    return (
        normalizeBillStatus(status) ??
        deriveBillStatus(outstandingAmount)
    );
}
