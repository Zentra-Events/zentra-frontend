/**
 * Fund Allocation types aligned with the `/fund-allocations` backend contract
 * (see swagger `FundAllocation` schema).
 */
import type {
    BackendTransactionStatus,
    BackendTransactionType,
} from "@/lib/utils/transactions";

export interface FundAllocation {
    id: string;
    userId?: string | null;
    eventId: string;
    eventName?: string | null;
    totalAllocated?: number | null;
    totalExpenses?: number | null;
    allocatedDate?: string | null;
    availableBalance?: number | null;
    accountType?: "EVENT" | "USER";
    parentAccountId?: string | null;
    totalTransferredIn?: number | null;
    totalTransferredOut?: number | null;
    totalSalaryAdvanced?: number | null;
    totalReturned?: number | null;
    reservedAmount?: number | null;
    paymentMode?: string | null;
    totalBalance?: number | null;
    createdDate?: string | null;
    lastUpdatedDate?: string | null;
    // Form/table legacy aliases are optional while those workflows migrate.
    assigneeUserId: string;
    assignedAmount: number;
    expenseAmount: number;
    assignedUserId: string;
    balanceToPay: number;
}

/** Dropdown option built from a fund allocation record. */
export interface FundAllocationDropdownOption {
    value: string;
    label: string;
    id?: string;
}

export interface BackendTransaction {
    id: string;
    transactionType?: string | null;
    transactionStatus?: string | null;
    fromUserId?: string | null;
    toUserId?: string | null;
    eventId?: string | null;
    fromAccountId?: string | null;
    fromAccountType?: "EVENT" | "USER" | null;
    toAccountId?: string | null;
    toAccountType?: "EVENT" | "USER" | null;
    fromEventId?: string | null;
    toEventId?: string | null;
    amount?: number | null;
    referenceTransactionId?: string | null;
    expenseId?: string | null;
    description?: string | null;
    requestedBy?: string | null;
    approvedBy?: string | null;
    transactionDate?: string | null;
    createdDate?: string | null;
    paymentMode?: string | null;
}

export interface FundAllocationFormValues {
    eventId: string;
    eventName?: string;
    assigneeUserId: string;
    assignedAmount: string;
    allocatedDate: string | null;
}

export interface FundAllocationFilters {
    search: string;
    assignee: string;
}

export interface FundAllocationSummary {
    totalAllocated: number;
    totalExpenseAmount: number;
    totalBalanceToPay: number;
}

/* ------------------------------------------------------------------ */
/*  Extended types for the Fund Allocation & Tracking module          */
/* ------------------------------------------------------------------ */

export type FundViewMode = "user-wise" | "event-wise";

export type TransactionType =
    | "allocation"
    | "transfer"
    | "salary"
    | "return"
    | "expense";

export type TransactionStatus =
    | "pending"
    | "completed"
    | "rejected"
    | "processed";

export interface FundTransaction {
    id: string;
    reference: string;
    type: TransactionType;
    status: TransactionStatus;
    userId: string;
    userName: string;
    eventId: string;
    eventName: string;
    amount: number;
    sourceUserId?: string;
    sourceUserName?: string;
    destinationUserId?: string;
    destinationUserName?: string;
    transactionDate: string;
    remarks: string | null;
    recordedBy: string | null;
    createdAt: string | null;
    updatedAt: string | null;
}

export interface FundEntitySummary {
    entityId: string;
    entityName: string;
    totalAllocated: number;
    totalExpenses: number;
    totalSalary: number;
    totalReturned: number;
    totalTransferIn: number;
    totalTransferOut: number;
    availableBalance: number;
    returnPending: number;
}

export interface FundSummaryRow {
    id: string;
    name: string;
    allocated: number;
    expenses: number;
    salary: number;
    returned: number;
    balance: number;
}

export interface FundTransferFormValues {
    sourceUserId: string;
    sourceUserName: string;
    sourceEventId: string;
    sourceEventName: string;
    destinationUserId: string;
    destinationUserName: string;
    destinationEventId: string;
    destinationEventName: string;
    amount: string;
    transactionDate: string;
    remarks: string;
}

export interface FundSalaryFormValues {
    userId: string;
    userName: string;
    eventId: string;
    eventName: string;
    salaryAmount: string;
    paymentDate: string;
    paymentMode: string;
}

export interface FundReturnFormValues {
    userId: string;
    userName: string;
    eventId: string;
    eventName: string;
    returnAmount: string;
    requestDate: string;
    remarks: string;
}

export interface TransactionFilters {
    search: string;
    type: TransactionType | "";
    status: TransactionStatus | "";
    dateFrom: string | null;
    dateTo: string | null;
    sortBy: "date" | "amount";
    sortOrder: "asc" | "desc";
    page: number;
    pageSize: number;
}

/* ------------------------------------------------------------------ */
/*  Transaction CRUD types aligned with the `/transactions` backend   */
/*  contract (see TransactionController, TransactionCreateRequest and   */
/*  TransactionUpdateRequest). createdDate / updatedDate are managed    */
/*  exclusively by the backend and are not accepted from the client.    */
/* ------------------------------------------------------------------ */

export type BackendAccountType = "EVENT" | "USER";

export type BackendPaymentMode =
    | "CASH"
    | "UPI"
    | "CREDIT_CARD"
    | "DEBIT_CARD"
    | "INTERNET_BANKING";

export type BackendTransactionCreateRequest = {
    transactionType?: BackendTransactionType | null;
    transactionStatus?: BackendTransactionStatus | null;
    fromUserId?: string | null;
    toUserId?: string | null;
    eventId?: string | null;
    fromAccountId?: string | null;
    fromAccountType?: BackendAccountType | null;
    toAccountId?: string | null;
    toAccountType?: BackendAccountType | null;
    fromEventId?: string | null;
    toEventId?: string | null;
    amount?: number | null;
    referenceTransactionId?: string | null;
    expenseId?: string | null;
    description?: string | null;
    requestedBy?: string | null;
    approvedBy?: string | null;
    transactionDate?: string | null;
    paymentMode?: BackendPaymentMode | null;
};

export type BackendTransactionUpdateRequest = {
    id: string;
} & Partial<
    Omit<BackendTransactionCreateRequest, "id"> & { createdDate?: never; updatedDate?: never }
>;

export interface TransactionFormValues
    extends Omit<BackendTransactionCreateRequest, "amount"> {
    id?: string;
    amount: string;
    transactionDate: string | null;
}
