import { NextRequest, NextResponse } from "next/server";
import {
    getBackendHeaders,
    getBackendUrl,
    addContentType,
} from "@/lib/api/api-server";

export async function POST(request: NextRequest) {
    const BACKEND_URL = getBackendUrl();
    try {
        const body = await request.text();
        const headers = addContentType(getBackendHeaders(request));
        const res = await fetch(`${BACKEND_URL}/fund-allocations/return`, {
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
        console.error("Failed to proxy return request POST:", error);
        return NextResponse.json({ error: "Failed to request return" }, { status: 502 });
    }
}

export async function PUT(request: NextRequest) {
    const BACKEND_URL = getBackendUrl();
    try {
        const url = new URL(request.url);
        const body = await request.text();
        const headers = addContentType(getBackendHeaders(request));
        const backendUrl = `${BACKEND_URL}/fund-allocations/return${url.search}`;
        const res = await fetch(backendUrl, {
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
        console.error("Failed to proxy return PUT:", error);
        return NextResponse.json({ error: "Failed to process return" }, { status: 502 });
    }
}
