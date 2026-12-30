
import { NextRequest, NextResponse } from "next/server";
import {
    addContentType,
    getBackendHeaders,
    getBackendUrl,
} from "@/lib/api/api-server";

const BACKEND_PATH = "/api/perfoma-invoices";

export async function GET(request: NextRequest) {
    const BACKEND_URL = getBackendUrl();

    try {
        const search = request.nextUrl.search || "";
        const headers = getBackendHeaders(request);

        const res = await fetch(
            `${BACKEND_URL}${BACKEND_PATH}${search}`,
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
        console.error("Failed to fetch Proforma Invoices:", error);

        return NextResponse.json(
            { error: "Failed to fetch Proforma Invoices" },
            { status: 502 },
        );
    }
}

export async function POST(request: NextRequest) {
    const BACKEND_URL = getBackendUrl();

    try {
        const body = await request.text();
        const headers = addContentType(getBackendHeaders(request));

        const res = await fetch(`${BACKEND_URL}${BACKEND_PATH}`, {
            method: "POST",
            headers,
            body,
        });

        const text = await res.text();

        if (!res.ok) {
            console.error("PROFORMA INVOICE BACKEND ERROR:", {
                status: res.status,
                response: text,
            });
        }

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
        console.error("Failed to create Proforma Invoice:", error);

        return NextResponse.json(
            { error: "Failed to create Proforma Invoice" },
            { status: 502 },
        );
    }
}
