
import { apiRequest } from "@/lib/api/api-client";
import { API_ENDPOINTS } from "@/lib/api/endpoint";

export type ProformaInvoicePayload = Record<string, unknown>;

async function handleResponse<T>(response: Response): Promise<T> {
    if (!response.ok) {
        const message = await response.text();
        throw new Error(message || "Proforma Invoice API request failed");
    }

    if (response.status === 204) {
        return undefined as T;
    }

    return response.json() as Promise<T>;
}

// Get all Proforma Invoices for an event
export async function fetchProformaInvoicesForEvent(
    eventID: string | number,
): Promise<ProformaInvoicePayload[]> {
    const response = await apiRequest(
        API_ENDPOINTS.proformaInvoices.byEvent(eventID),
    );

    const data = await handleResponse<ProformaInvoicePayload[]>(response);
    return Array.isArray(data) ? data : [];
}

// Get a Proforma Invoice by ID
export async function fetchProformaInvoice(
    id: string | number,
): Promise<ProformaInvoicePayload> {
    const response = await apiRequest(
        API_ENDPOINTS.proformaInvoices.detail(id),
    );

    return handleResponse<ProformaInvoicePayload>(response);
}

// Create a Proforma Invoice
export async function createProformaInvoice(
    body: ProformaInvoicePayload,
): Promise<ProformaInvoicePayload> {
    const response = await apiRequest(
        API_ENDPOINTS.proformaInvoices.create,
        {
            method: "POST",
            body: JSON.stringify(body),
        },
    );

    return handleResponse<ProformaInvoicePayload>(response);
}

// Update a Proforma Invoice
export async function updateProformaInvoice(
    id: string | number,
    body: ProformaInvoicePayload,
): Promise<ProformaInvoicePayload> {
    const response = await apiRequest(
        API_ENDPOINTS.proformaInvoices.update(id),
        {
            method: "PUT",
            body: JSON.stringify(body),
        },
    );

    return handleResponse<ProformaInvoicePayload>(response);
}

// Delete a Proforma Invoice
export async function deleteProformaInvoice(
    id: string | number,
): Promise<void> {
    const response = await apiRequest(
        API_ENDPOINTS.proformaInvoices.delete(id),
        {
            method: "DELETE",
        },
    );

    await handleResponse<void>(response);
}
