
import { NextRequest, NextResponse } from "next/server";
import {
    addContentType,
    getBackendHeaders,
    getBackendUrl,
} from "@/lib/api/api-server";

type RouteContext = {
    params: Promise<{ id: string }>;
};

export async function GET(
    request: NextRequest,
    context: RouteContext,
) {
    const { id } = await context.params;

    try {
        const res = await fetch(
            `${getBackendUrl()}/api/perfoma-invoices/${encodeURIComponent(id)}`,
            { headers: getBackendHeaders(request) },
        );

        const text = await res.text();
        const headers: Record<string, string> = {};
        const contentType = res.headers.get("content-type");

        if (contentType) headers["content-type"] = contentType;

        return new NextResponse(text, {
            status: res.status,
            headers,
        });
    } catch (error) {
        console.error("Failed to fetch Proforma Invoice:", error);
        return NextResponse.json(
            { error: "Failed to fetch Proforma Invoice" },
            { status: 502 },
        );
    }
}

export async function PUT(
    request: NextRequest,
    context: RouteContext,
) {
    const { id } = await context.params;

    try {
        const body = await request.text();
        const res = await fetch(
            `${getBackendUrl()}/api/perfoma-invoices/${encodeURIComponent(id)}`,
            {
                method: "PUT",
                headers: addContentType(getBackendHeaders(request)),
                body,
            },
        );

        const text = await res.text();
        const headers: Record<string, string> = {};
        const contentType = res.headers.get("content-type");

        if (contentType) headers["content-type"] = contentType;

        return new NextResponse(text, {
            status: res.status,
            headers,
        });
    } catch (error) {
        console.error("Failed to update Proforma Invoice:", error);
        return NextResponse.json(
            { error: "Failed to update Proforma Invoice" },
            { status: 502 },
        );
    }
}

export async function DELETE(
    request: NextRequest,
    context: RouteContext,
) {
    const { id } = await context.params;

    try {
        const res = await fetch(
            `${getBackendUrl()}/api/perfoma-invoices/${encodeURIComponent(id)}`,
            {
                method: "DELETE",
                headers: getBackendHeaders(request),
            },
        );

        const text = await res.text();
        const headers: Record<string, string> = {};
        const contentType = res.headers.get("content-type");

        if (contentType) headers["content-type"] = contentType;

        if (res.status === 204) {
    return new NextResponse(null, {
        status: 204,
        headers,
    });
}

return new NextResponse(text, {
    status: res.status,
    headers,
});
    } catch (error) {
        console.error("Failed to delete Proforma Invoice:", error);
        return NextResponse.json(
            { error: "Failed to delete Proforma Invoice" },
            { status: 502 },
        );
    }
}
