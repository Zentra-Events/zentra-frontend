"use client";

import { apiRequest } from "@/lib/api/api-client";
import { extractErrorMessage } from "@/lib/api/error-response";
import { API_ENDPOINTS } from "@/lib/api/endpoint";
import type {
    BackendTransaction,
    BackendTransactionCreateRequest,
    BackendTransactionUpdateRequest,
} from "@/types/fund-allocation";

/* ------------------------------------------------------------------ */
/*  Transaction CRUD API service                                      */
/*  Proxies requests through the Next.js API layer to the backend.    */
/* ------------------------------------------------------------------ */

/** Create a new transaction (POST /transactions). */
export async function createTransaction(
    body: BackendTransactionCreateRequest
): Promise<BackendTransaction> {
    const res = await apiRequest(API_ENDPOINTS.transactions, {
        method: "POST",
        body: JSON.stringify(body),
    });
    if (!res.ok) {
        throw new Error(await extractErrorMessage(res));
    }
    return (await res.json()) as BackendTransaction;
}

/** Update an existing transaction (PUT /transactions). The body must carry `id`. */
export async function updateTransaction(
    body: BackendTransactionUpdateRequest
): Promise<BackendTransaction> {
    const res = await apiRequest(API_ENDPOINTS.transactions, {
        method: "PUT",
        body: JSON.stringify(body),
    });
    if (!res.ok) {
        throw new Error(await extractErrorMessage(res));
    }
    return (await res.json()) as BackendTransaction;
}

/** Delete a transaction by id (DELETE /transactions/{id}). */
export async function deleteTransaction(id: string): Promise<void> {
    const res = await apiRequest(`${API_ENDPOINTS.transactions}/${encodeURIComponent(id)}`, {
        method: "DELETE",
    });
    if (!res.ok) {
        throw new Error(await extractErrorMessage(res));
    }
}
