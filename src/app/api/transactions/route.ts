import { NextRequest, NextResponse } from "next/server";
import { getBackendHeaders, getBackendUrl, addContentType } from "@/lib/api/api-server";

export async function GET(request: NextRequest) {
    try {
        const url = new URL(request.url);
        const response = await fetch(`${getBackendUrl()}/transactions${url.search}`, {
            headers: getBackendHeaders(request),
        });
        return new NextResponse(await response.text(), {
            status: response.status,
            headers: response.headers.get("content-type")
                ? { "content-type": response.headers.get("content-type")! }
                : undefined,
        });
    } catch (error) {
        console.error("Failed to fetch transactions:", error);
        return NextResponse.json({ error: "Failed to fetch transactions" }, { status: 502 });
    }
}

/**
 * Proxy a transaction status update to POST /transactions/status on the backend.
 *
 * Extracted into its own function so the create and status-update concerns are
 * not conflated in a single handler. `body` is the already-read request body.
 */
async function proxyTransactionStatusUpdate(
    body: string,
    request: NextRequest
): Promise<NextResponse> {
    const BACKEND_URL = getBackendUrl();
    try {
        const headers = addContentType(getBackendHeaders(request));
        const res = await fetch(`${BACKEND_URL}/transactions/status`, {
            method: "POST",
            headers,
            body,
        });

        const text = await res.text();
        const responseHeaders: Record<string, string> = {};
        const contentType = res.headers.get("content-type");
        if (contentType) responseHeaders["content-type"] = contentType;
        return new NextResponse(text, { status: res.status, headers: responseHeaders });
    } catch (error) {
        console.error("Failed to proxy transaction status update:", error);
        return NextResponse.json(
            { error: "Failed to update transaction status" },
            { status: 502 }
        );
    }
}

/**
 * Proxy a POST to the transactions collection.
 *
 * The backend exposes two distinct POST handlers on the `/transactions` base
 * path:
 *   - POST /transactions          -> create a transaction (TransactionCreateRequest)
 *   - POST /transactions/status   -> update a transaction's status
 *
 * Both arrive at this single Next.js route as POST /api/transactions. A create
 * request carries a `TransactionCreateRequest` body (no `transactionId`), while
 * a status-update request carries a `TransactionStatusUpdateRequest` body
 * (with `transactionId`). We inspect the body to delegate to the correct
 * backend path.
 */
export async function POST(request: NextRequest) {
    const BACKEND_URL = getBackendUrl();
    try {
        const body = await request.text();

        let payload: unknown = {};
        try {
            payload = JSON.parse(body);
        } catch {
            // Not JSON; fall back to forwarding as a create.
        }

        const isStatusUpdate =
            payload !== null &&
            typeof payload === "object" &&
            "transactionId" in payload;

        if (isStatusUpdate) {
            return proxyTransactionStatusUpdate(body, request);
        }

        const headers = addContentType(getBackendHeaders(request));
        const res = await fetch(`${BACKEND_URL}/transactions`, {
            method: "POST",
            headers,
            body,
        });

        const text = await res.text();
        const responseHeaders: Record<string, string> = {};
        const contentType = res.headers.get("content-type");
        if (contentType) responseHeaders["content-type"] = contentType;
        return new NextResponse(text, { status: res.status, headers: responseHeaders });
    } catch (error) {
        console.error("Failed to proxy transactions POST:", error);
        return NextResponse.json({ error: "Failed to process transaction" }, { status: 502 });
    }
}

/**
 * Proxy a PUT to update a transaction (POST /transactions on the backend).
 * The request body is a `TransactionUpdateRequest` carrying the transaction id.
 */
export async function PUT(request: NextRequest) {
    const BACKEND_URL = getBackendUrl();
    try {
        const body = await request.text();
        const headers = addContentType(getBackendHeaders(request));
        const res = await fetch(`${BACKEND_URL}/transactions`, {
            method: "PUT",
            headers,
            body,
        });

        const text = await res.text();
        const responseHeaders: Record<string, string> = {};
        const contentType = res.headers.get("content-type");
        if (contentType) responseHeaders["content-type"] = contentType;
        return new NextResponse(text, { status: res.status, headers: responseHeaders });
    } catch (error) {
        console.error("Failed to proxy transactions PUT:", error);
        return NextResponse.json({ error: "Failed to update transaction" }, { status: 502 });
    }
}
