"use client";

import { apiRequest } from "@/lib/api/api-client";
import { extractErrorMessage } from "@/lib/api/error-response";
import { API_ENDPOINTS } from "@/lib/api/endpoint";
import { buildQueryUrl } from "@/lib/api/query-params";
import { toList } from "@/lib/utils";
import type {
    FundAllocation,
    FundAllocationDropdownOption,
    FundTransaction,
    FundEntitySummary,
    TransactionFilters,
} from "@/types/fund-allocation";

/* ------------------------------------------------------------------ */
/*  Fund Allocation API service                                       */
/* ------------------------------------------------------------------ */

/**
 * Normalize a list payload into an array of fund allocations.
 *
 * The backend returns the collection directly as an array per the swagger
 * contract, but we keep the tolerance for envelopes used elsewhere in the app.
 */
function toFundAllocationList(payload: unknown): FundAllocation[] {
    return toList<Record<string, unknown>>(payload).map(item => ({
        ...item,
        id: String(item.id ?? ""),
        userId: typeof item.userId === "string" ? item.userId : null,
        eventId: typeof item.eventId === "string" ? item.eventId : "",
        eventName: typeof item.eventName === "string" ? item.eventName : null,
        totalAllocated: typeof item.totalAllocated === "number" ? item.totalAllocated : 0,
        totalExpenses: typeof item.totalExpenses === "number" ? item.totalExpenses : 0,
        availableBalance: typeof item.availableBalance === "number" ? item.availableBalance : 0,
        assigneeUserId: typeof item.userId === "string" ? item.userId : "",
        assignedAmount: typeof item.totalAllocated === "number" ? item.totalAllocated : 0,
        expenseAmount: typeof item.totalExpenses === "number" ? item.totalExpenses : 0,
        assignedUserId: typeof item.userId === "string" ? item.userId : "",
        balanceToPay: typeof item.totalBalance === "number" ? item.totalBalance : (typeof item.availableBalance === "number" ? item.availableBalance : 0),
    })) as FundAllocation[];
}

/** Fetch fund allocations for a specific event. */
export async function fetchFundAllocations(eventID: string): Promise<FundAllocation[]> {
    if (!eventID) return [];
    const res = await apiRequest(API_ENDPOINTS.fundAllocations.list(eventID));
    if (!res.ok) {
        throw new Error(await extractErrorMessage(res));
    }
    const data = (await res.json()) as unknown;
    return toFundAllocationList(data);
}

/** Fetch a single fund allocation by ID. */
export async function fetchFundAllocationById(id: string): Promise<FundAllocation | null> {
    const res = await apiRequest(API_ENDPOINTS.fundAllocations.byId(id));
    if (!res.ok) {
        throw new Error(await extractErrorMessage(res));
    }
    const [allocation] = toFundAllocationList([await res.json()]);
    return allocation ?? null;
}

/** Fetch user-wise fund allocations via GET /fund-allocations?userId=.... */
export async function fetchUserFundAllocations(
    userId: string
): Promise<FundAllocation[]> {
    if (!userId) return [];
    const res = await apiRequest(API_ENDPOINTS.fundAllocations.userList(userId));
    if (!res.ok) {
        throw new Error(await extractErrorMessage(res));
    }
    const data = (await res.json()) as unknown;
    return toFundAllocationList(data);
}

/**
 * Fetch dropdown options (events or users) from GET /fund-allocations,
 * filtered by account type. Tolerates envelope/wrapped response shapes.
 *
 * EVENT: options are built from { eventId, eventName }.
 * USER:  options are built from { userId, userName } scoped by eventId.
 */
export async function fetchFundAllocationDropdownOptions(
    accountType: "EVENT" | "USER",
    eventId?: string
): Promise<FundAllocationDropdownOption[]> {
    const params: Record<string, string> = { accountType };
    if (eventId) {
        params.eventId = eventId;
    }
    const res = await apiRequest(buildQueryUrl("/api/fund-allocations", params));
    if (!res.ok) {
        throw new Error(await extractErrorMessage(res));
    }
    const data = (await res.json()) as unknown;
    const items = toList<Record<string, unknown>>(data);
    const seen = new Set<string>();
    const options: FundAllocationDropdownOption[] = [];
    for (const item of items) {
        const value =
            accountType === "EVENT"
                ? String(item.eventId ?? item.id ?? "")
                : String(item.userId ?? item.id ?? "");
        if (!value || seen.has(value)) continue;
        seen.add(value);
        const label =
            accountType === "EVENT"
                ? String(item.eventName ?? item.title ?? value)
                : String(item.userName ?? item.name ?? value);
        options.push({ value, label, id: String(item.id ?? "") });
    }
    return options;
}

/** Create a new fund allocation. */
export async function createFundAllocation(body: unknown): Promise<Response> {
    const res = await apiRequest(API_ENDPOINTS.fundAllocations.create, {
        method: "POST",
        body: typeof body === "string" ? body : JSON.stringify(body),
    });
    if (!res.ok) {
        throw new Error(await extractErrorMessage(res));
    }
    return res;
}

/** Update an existing fund allocation. */
export async function updateFundAllocation(
    id: string | number,
    body: unknown
): Promise<Response> {
    const res = await apiRequest(API_ENDPOINTS.fundAllocations.update(id), {
        method: "PUT",
        body: typeof body === "string" ? body : JSON.stringify(body),
    });
    if (!res.ok) {
        throw new Error(await extractErrorMessage(res));
    }
    return res;
}

/** Delete a fund allocation by ID. */
export async function deleteFundAllocation(id: string | number): Promise<Response> {
    const res = await apiRequest(API_ENDPOINTS.fundAllocations.delete(id), {
        method: "DELETE",
    });
    if (!res.ok) {
        throw new Error(await extractErrorMessage(res));
    }
    return res;
}

/* ------------------------------------------------------------------ */
/*  New service functions for Fund Allocation & Tracking module       */
/* ------------------------------------------------------------------ */

/** Fetch user-wise fund allocation summary. */
export async function fetchUserFundSummary(
    userId: string
): Promise<FundEntitySummary | null> {
    const res = await apiRequest(
        buildQueryUrl(API_ENDPOINTS.fundAllocations.userSummary, { userId })
    );
    if (!res.ok) {
        throw new Error(await extractErrorMessage(res));
    }
    return (await res.json()) as FundEntitySummary;
}

/** Fetch event-wise fund allocation summary. */
export async function fetchEventFundSummary(
    eventId: string
): Promise<FundEntitySummary | null> {
    const res = await apiRequest(
        buildQueryUrl(API_ENDPOINTS.fundAllocations.eventSummary, { eventId })
    );
    if (!res.ok) {
        throw new Error(await extractErrorMessage(res));
    }
    return (await res.json()) as FundEntitySummary;
}

/** Fetch fund transactions with optional filters. */
export async function fetchFundTransactions(
    filters: Partial<TransactionFilters>
): Promise<{ transactions: FundTransaction[]; total: number }> {
    const res = await apiRequest(
        buildQueryUrl(API_ENDPOINTS.fundAllocations.transactions, {
            search: filters.search || "",
            type: filters.type || "",
            status: filters.status || "",
            dateFrom: filters.dateFrom || "",
            dateTo: filters.dateTo || "",
            sortBy: filters.sortBy || "date",
            sortOrder: filters.sortOrder || "desc",
            page: filters.page || 0,
            size: filters.pageSize || 10,
        })
    );
    if (!res.ok) {
        throw new Error(await extractErrorMessage(res));
    }
    const data = (await res.json()) as unknown;
    const transactions = toList<FundTransaction>(data);
    return {
        transactions,
        total: transactions.length,
    };
}

/** Transfer funds between users/events. */
export async function transferFund(body: unknown): Promise<Response> {
    const res = await apiRequest(API_ENDPOINTS.fundAllocations.transfer, {
        method: "POST",
        body: typeof body === "string" ? body : JSON.stringify(body),
    });
    if (!res.ok) {
        throw new Error(await extractErrorMessage(res));
    }
    return res;
}

/** Allocate salary to a user for an event. */
export async function allocateSalary(body: unknown): Promise<Response> {
    const res = await apiRequest(API_ENDPOINTS.fundAllocations.salary, {
        method: "POST",
        body: typeof body === "string" ? body : JSON.stringify(body),
    });
    if (!res.ok) {
        throw new Error(await extractErrorMessage(res));
    }
    return res;
}

/** Request a return of unused funds. */
export async function requestReturn(body: unknown): Promise<Response> {
    const res = await apiRequest(API_ENDPOINTS.fundAllocations.return, {
        method: "POST",
        body: typeof body === "string" ? body : JSON.stringify(body),
    });
    if (!res.ok) {
        throw new Error(await extractErrorMessage(res));
    }
    return res;
}

/** Process/complete a return request. */
export async function processReturn(
    returnId: string,
    body: unknown
): Promise<Response> {
    const res = await apiRequest(
        `${API_ENDPOINTS.fundAllocations.return}?id=${encodeURIComponent(returnId)}`,
        {
            method: "PUT",
            body: typeof body === "string" ? body : JSON.stringify(body),
        }
    );
    if (!res.ok) {
        throw new Error(await extractErrorMessage(res));
    }
    return res;
}
