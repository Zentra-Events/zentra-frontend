
import { NextRequest, NextResponse } from "next/server";
import {
    getBackendHeaders,
    getBackendUrl,
} from "@/lib/api/api-server";

type RouteContext = {
    params: Promise<{ eventID: string }>;
};

export async function GET(
    request: NextRequest,
    context: RouteContext,
) {
    const { eventID } = await context.params;
    const BACKEND_URL = getBackendUrl();

    try {
        const headers = getBackendHeaders(request);

        const res = await fetch(
            `${BACKEND_URL}/api/perfoma-invoices/event/${encodeURIComponent(eventID)}`,
            { headers },
        );

        const text = await res.text();
        const responseHeaders: Record<string, string> = {};
        const contentType = res.headers.get("content-type");

        if (contentType) {
            responseHeaders["content-type"] = contentType;
        }

        return new NextResponse(text, {
            status: res.status,
            headers: responseHeaders,
        });
    } catch (error) {
        console.error("Failed to fetch event Proforma Invoices:", error);

        return NextResponse.json(
            { error: "Failed to fetch event Proforma Invoices" },
            { status: 502 },
        );
    }
}
