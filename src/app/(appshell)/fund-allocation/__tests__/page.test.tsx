import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, waitFor, fireEvent } from "@/test/utils/render";
import FundAllocationPage from "@/app/(appshell)/fund-allocation/page";
import { apiRequest } from "@/lib/api/api-client";

vi.mock("@/lib/api/api-client", () => ({
    apiRequest: vi.fn(),
}));

vi.mock("@/context/auth", () => ({
    AuthProvider: ({ children }: { children: React.ReactNode }) => children,
    useAuth: () => ({
        user: {
            id: "test-user-1",
            name: "Test User",
            email: "test@example.com",
            uid: "uid-123",
            phone: null,
            role: "admin",
            lastLoginTimestamp: null,
        },
        isAuthenticated: true,
        isLoading: false,
        sessionExpired: false,
    }),
}));

const mockApiRequest = vi.mocked(apiRequest);

const MOCK_USERS = [
    { id: "u-1", name: "John Doe", role: "admin", phone: "9000000001", email: "john@example.com", uid: "u1", status: "active" },
    { id: "u-2", name: "Jane Smith", role: "user", phone: "9000000002", email: "jane@example.com", uid: "u2", status: "active" },
];

const MOCK_EVENTS = [
    { id: "e-1", eventID: "EVT-001", title: "Annual Conference 2026", eventStartDate: "2026-03-15", eventEndDate: "2026-03-17" },
    { id: "e-2", eventID: "EVT-002", title: "Product Launch", eventStartDate: "2026-04-10", eventEndDate: "2026-04-12" },
];

const MOCK_TRANSACTIONS = [
    {
        id: "t-1",
        reference: "REF-001",
        type: "allocation",
        status: "completed",
        userId: "u-1",
        userName: "John Doe",
        eventId: "EVT-001",
        eventName: "Annual Conference 2026",
        amount: 50000,
        transactionDate: "2026-01-15T10:00:00Z",
        remarks: "Initial allocation",
        recordedBy: "admin",
        createdAt: "2026-01-15T10:00:00Z",
        updatedAt: null,
    },
];

describe("FundAllocationPage", () => {
    beforeEach(() => {
        mockApiRequest.mockReset();
        mockApiRequest.mockImplementation(async (url: string) => {
            const parsed = new URL(url, "http://localhost");
            if (url.includes("/users")) {
                const search = (parsed.searchParams.get("search") || "").toLowerCase();
                const results = MOCK_USERS.filter(u => !search || u.name.toLowerCase().includes(search));
                return {
                    ok: true,
                    statusText: "OK",
                    json: async () => ({ content: results, totalElements: results.length }),
                } as unknown as Response;
            }
            if (url.includes("/events")) {
                const search = (parsed.searchParams.get("search") || "").toLowerCase();
                const results = MOCK_EVENTS.filter(e => !search || (e.title || "").toLowerCase().includes(search));
                return {
                    ok: true,
                    statusText: "OK",
                    json: async () => results,
                } as unknown as Response;
            }
            if (url.includes("/transactions")) {
                return {
                    ok: true,
                    statusText: "OK",
                    json: async () => MOCK_TRANSACTIONS,
                } as unknown as Response;
            }
            return { ok: true, statusText: "OK", json: async () => [] } as unknown as Response;
        });
    });

    it("renders the page header and view selector", async () => {
        render(<FundAllocationPage />);

        await waitFor(() => expect(screen.getByText("Fund Allocation")).toBeInTheDocument());
        await waitFor(() => expect(screen.getByText("User-wise")).toBeInTheDocument());
        await waitFor(() => expect(screen.getByText("Event-wise")).toBeInTheDocument());
    });

    it("loads users in user-wise mode", async () => {
        render(<FundAllocationPage />);

        await waitFor(() => expect(screen.getByText("John Doe")).toBeInTheDocument());
        await waitFor(() => expect(screen.getByText("Jane Smith")).toBeInTheDocument());
    });

    it("switches to event-wise mode and loads events", async () => {
        render(<FundAllocationPage />);

        await waitFor(() => expect(screen.getByText("John Doe")).toBeInTheDocument());

        fireEvent.click(screen.getByText("Event-wise"));

        await waitFor(() => expect(screen.getByText("Annual Conference 2026")).toBeInTheDocument());
        await waitFor(() => expect(screen.getByText("Product Launch")).toBeInTheDocument());
    });

    it("shows transaction history section", async () => {
        render(<FundAllocationPage />);

        await waitFor(() => expect(screen.getByText("Transaction History")).toBeInTheDocument());
    });

    it("shows refresh button", async () => {
        render(<FundAllocationPage />);

        await waitFor(() => {
            expect(screen.getByRole("button", { name: /refresh/i })).toBeInTheDocument();
        });
    });
});
