import { NextRequest, NextResponse } from "next/server";
import { getBackendHeaders, getBackendUrl, forwardBackendResponse } from "@/lib/api/api-server";

export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const BACKEND_URL = getBackendUrl();
    try {
        const { id } = await params;
        const headers = getBackendHeaders(request);
        const res = await fetch(`${BACKEND_URL}/transactions/${encodeURIComponent(String(id))}`, {
            method: "DELETE",
            headers,
        });

        const text = await res.text();
        const responseHeaders: Record<string, string> = {};
        const contentType = res.headers.get("content-type");
        if (contentType) responseHeaders["content-type"] = contentType;
        return forwardBackendResponse(text, res.status, responseHeaders);
    } catch (error) {
        console.error("Failed to delete transaction:", error);
        return NextResponse.json({ error: "Failed to delete transaction" }, { status: 502 });
    }
}
