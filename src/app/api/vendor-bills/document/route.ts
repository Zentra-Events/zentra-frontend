import { NextRequest, NextResponse } from "next/server";
import {
    forwardBackendResponse,
    getBackendHeaders,
    getBackendUrl,
} from "@/lib/api/api-server";

export async function POST(request: NextRequest) {
    try {
        const incomingFormData = await request.formData();
        const files = incomingFormData.getAll("file");
        if (
            files.length !== 1 ||
            !(files[0] instanceof File) ||
            [...incomingFormData.keys()].some(key => key !== "file")
        ) {
            return NextResponse.json(
                { error: 'Exactly one bill document file under the "file" field is required.' },
                { status: 400 },
            );
        }

        const formData = new FormData();
        formData.append("file", files[0]);

        const url = new URL(request.url);
        const res = await fetch(
            `${getBackendUrl()}/api/vendor-bills/document${url.search}`,
            {
                method: "POST",
                body: formData,
                headers: getBackendHeaders(request),
            },
        );
        const body = await res.text();
        const contentType = res.headers.get("content-type");
        return forwardBackendResponse(
            body,
            res.status,
            contentType ? { "content-type": contentType } : {},
        );
    } catch (error) {
        console.error("Failed to upload vendor bill document:", error);
        return NextResponse.json(
            { error: "Failed to upload vendor bill document" },
            { status: 502 },
        );
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const url = new URL(request.url);
        const res = await fetch(
            `${getBackendUrl()}/api/vendor-bills/document${url.search}`,
            {
                method: "DELETE",
                headers: getBackendHeaders(request),
            },
        );
        const body = await res.text();
        const contentType = res.headers.get("content-type");
        return forwardBackendResponse(
            body,
            res.status,
            contentType ? { "content-type": contentType } : {},
        );
    } catch (error) {
        console.error("Failed to delete vendor bill document:", error);
        return NextResponse.json(
            { error: "Failed to delete vendor bill document" },
            { status: 502 },
        );
    }
}

export async function GET(request: NextRequest) {
    try {
        const url = new URL(request.url);
        const res = await fetch(
            `${getBackendUrl()}/api/vendor-bills/document${url.search}`,
            {
                method: "GET",
                headers: getBackendHeaders(request),
            },
        );
        const arrayBuffer = await res.arrayBuffer();
        const contentType = res.headers.get("content-type");
        return new NextResponse(arrayBuffer, {
            status: res.status,
            headers: contentType ? { "content-type": contentType } : {},
        });
    } catch (error) {
        console.error("Failed to fetch vendor bill document:", error);
        return NextResponse.json(
            { error: "Failed to fetch vendor bill document" },
            { status: 502 },
        );
    }
}
