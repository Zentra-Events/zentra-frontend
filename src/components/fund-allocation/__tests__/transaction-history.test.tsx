import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@/test/utils/render";
import { TransactionHistory } from "@/components/fund-allocation/transaction-history";
import { apiRequest } from "@/lib/api/api-client";
import { useServerPagination } from "@/hooks/useServerPagination";
import { __resetUsersCacheForTests } from "@/context/users";
import { toast } from "sonner";
import type { BackendTransaction } from "@/types/fund-allocation";

vi.mock("@/lib/api/api-client", () => ({
    apiRequest: vi.fn(),
}));
vi.mock("@/hooks/useServerPagination", () => ({
    useServerPagination: vi.fn(),
}));
vi.mock("@/context/auth", () => ({
    AuthProvider: ({ children }: { children: React.ReactNode }) => children,
    useAuth: () => ({
        user: {
            id: "user-1",
            name: "Test User",
            email: "test@example.com",
            uid: "uid-1",
            phone: null,
            role: "admin",
            lastLoginTimestamp: null,
        },
        isAuthenticated: true,
        isLoading: false,
        sessionExpired: false,
    }),
}));
vi.mock("sonner", () => ({
    toast: { success: vi.fn(), error: vi.fn() },
}));

const mockApiRequest = vi.mocked(apiRequest);
const mockUseServerPagination = vi.mocked(useServerPagination);

let transactionResponse: Response | (() => Promise<Response>) | null = null;

const okResponse = (body: unknown) =>
    ({
        ok: true,
        status: 200,
        json: async () => body,
        text: async () => "",
    } as unknown as Response);

beforeEach(() => {
    __resetUsersCacheForTests();
    mockApiRequest.mockReset();
    mockUseServerPagination.mockReset();
    mockApiRequest.mockImplementation(async (url: string, _options?: RequestInit) => {
        // UserProvider fetches the full user list on mount.
        if (String(url).includes("/users")) {
            return okResponse([]);
        }
        if (String(url).includes("/transactions") && transactionResponse) {
            const response =
                typeof transactionResponse === "function"
                    ? await transactionResponse()
                    : transactionResponse;
            return response;
        }
        return okResponse([]);
    });
    transactionResponse = null;
});

const buildTx = (overrides: Partial<BackendTransaction>): BackendTransaction => ({
    id: "t-1",
    transactionType: "RETURN_REQUEST",
    transactionStatus: "PENDING",
    amount: 1000,
    transactionDate: "2026-01-15T10:00:00Z",
    ...overrides,
});

const postTransactionsCalls = () =>
    mockApiRequest.mock.calls.filter(([url]) => String(url).includes("/transactions"));

const renderHistory = (tx: BackendTransaction) => {
    mockUseServerPagination.mockReturnValue({
        items: [tx],
        total: 1,
        totalPages: 1,
        currentPage: 1,
        pageSize: 10,
        search: "",
        setSearch: vi.fn(),
        loading: false,
        error: null,
        hasMore: false,
        isFirstPage: true,
        isLastPage: true,
        refetch: vi.fn(),
        reset: vi.fn(),
        setPage: vi.fn(),
        setPageSize: vi.fn(),
    });
    return render(<TransactionHistory selectionType="USER" selectedId="u-1" users={[]} />);
};

const openStatusMenu = async () => {
    fireEvent.click(screen.getByText("Pending"));
    await waitFor(() =>
        expect(screen.getByRole("button", { name: "Completed" })).toBeInTheDocument(),
    );
};

describe("TransactionHistory editable status", () => {
    it("renders an editable dropdown for RETURN_REQUEST + PENDING", () => {
        const { container } = renderHistory(
            buildTx({ transactionType: "RETURN_REQUEST", transactionStatus: "PENDING" }),
        );
        expect(screen.getByText("RETURN REQUEST")).toBeInTheDocument();
        expect(screen.getByText("Pending")).toBeInTheDocument();
        expect(container.querySelector('[data-testid="status-badge-edit"]')).toBeInTheDocument();
    });

    it("renders a non-editable badge for RETURN_REQUEST + COMPLETED", () => {
        const { container } = renderHistory(buildTx({ transactionStatus: "COMPLETED" }));
        expect(screen.getByText("Completed")).toBeInTheDocument();
        expect(
            container.querySelector('[data-testid="transaction-status-edit"]'),
        ).not.toBeInTheDocument();
    });

    it("renders a non-editable badge for RETURN_REQUEST + REJECTED", () => {
        const { container } = renderHistory(buildTx({ transactionStatus: "REJECTED" }));
        expect(screen.getByText("Rejected")).toBeInTheDocument();
        expect(
            container.querySelector('[data-testid="transaction-status-edit"]'),
        ).not.toBeInTheDocument();
    });

    it("renders a non-editable badge for FUND_ALLOCATION + PENDING", () => {
        const { container } = renderHistory(
            buildTx({ transactionType: "FUND_ALLOCATION", transactionStatus: "PENDING" }),
        );
        expect(screen.getByText("Pending")).toBeInTheDocument();
        expect(
            container.querySelector('[data-testid="transaction-status-edit"]'),
        ).not.toBeInTheDocument();
    });

    it("opens the confirmation modal when a new status is selected", async () => {
        renderHistory(buildTx({ transactionStatus: "PENDING" }));
        await openStatusMenu();
        fireEvent.click(screen.getByRole("button", { name: "Completed" }));
        await waitFor(() =>
            expect(screen.getByText("Confirm Status Change")).toBeInTheDocument(),
        );
        expect(
            screen.getByText(/Are you sure you want to change this transaction's status\?/),
        ).toBeInTheDocument();
        expect(screen.getByText(/cannot be undone\./)).toBeInTheDocument();
        expect(screen.getByText(/Transaction t-1/)).toBeInTheDocument();
        expect(screen.getByText(/Current status: Pending/)).toBeInTheDocument();
        expect(screen.getByText(/New status: Completed/)).toBeInTheDocument();
    });

    it("cancelling confirmation does not call the transaction API", async () => {
        renderHistory(buildTx({ transactionStatus: "PENDING" }));
        await openStatusMenu();
        fireEvent.click(screen.getByRole("button", { name: "Completed" }));
        await waitFor(() =>
            expect(screen.getByText("Confirm Status Change")).toBeInTheDocument(),
        );
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
        await waitFor(() =>
            expect(screen.queryByText("Confirm Status Change")).not.toBeInTheDocument(),
        );
        expect(postTransactionsCalls()).toHaveLength(0);
        // Only the UserProvider's initial /api/users fetch happened.
        expect(mockApiRequest).toHaveBeenCalledTimes(1);
    });

    it("confirming sends exactly one API request with the correct body", async () => {
        transactionResponse = okResponse({
            id: "t-1",
            transactionType: "RETURN_REQUEST",
            transactionStatus: "COMPLETED",
        });
        const { container } = renderHistory(buildTx({ transactionStatus: "PENDING" }));
        await openStatusMenu();
        fireEvent.click(screen.getByRole("button", { name: "Completed" }));
        await waitFor(() =>
            expect(screen.getByText("Confirm Status Change")).toBeInTheDocument(),
        );
        fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
        await waitFor(() => expect(postTransactionsCalls()).toHaveLength(1));

        const [, options] = postTransactionsCalls()[0] as [string, RequestInit];
        expect(postTransactionsCalls()[0]?.[0]).toBe("/api/transactions");
        expect(options.method).toBe("POST");
        const body = JSON.parse(String(options.body));
        expect(body.transactionId).toBe("t-1");
        expect(body.status).toBe("COMPLETED");
        expect(body.currentUserId).toBe("user-1");
        expect(body.transactionDate).toBeUndefined();
        expect(body.paymentMode).toBeUndefined();

        await waitFor(() =>
            expect(container.querySelector('[data-testid="transaction-status-edit"]')).not.toBeInTheDocument(),
        );
        expect(screen.getByText("Completed")).toBeInTheDocument();
        expect(toast.success).toHaveBeenCalledWith("Transaction status updated to Completed");
    });

    it("disables confirm and sends only one request while the API is in flight", async () => {
        let resolveResponse!: (value: Response) => void;
        transactionResponse = () =>
            new Promise<Response>(resolve => {
                resolveResponse = resolve;
            });
        renderHistory(buildTx({ transactionStatus: "PENDING" }));
        await openStatusMenu();
        fireEvent.click(screen.getByRole("button", { name: "Completed" }));
        await waitFor(() =>
            expect(screen.getByText("Confirm Status Change")).toBeInTheDocument(),
        );
        fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
        await waitFor(() => expect(postTransactionsCalls()).toHaveLength(1));
        // Confirm button is disabled while the request is in flight.
        expect(screen.getByRole("button", { name: "Confirm" })).toBeDisabled();
        // Clicking again while in flight is a no-op (guard + disabled button).
        fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
        expect(postTransactionsCalls()).toHaveLength(1);

        resolveResponse(
            okResponse({ id: "t-1", transactionType: "RETURN_REQUEST", transactionStatus: "COMPLETED" }),
        );
        await waitFor(() => expect(postTransactionsCalls()).toHaveLength(1));
    });

    it("keeps the status unchanged and shows an error when the API fails", async () => {
        transactionResponse = ({
            ok: false,
            status: 400,
            text: async () => "currentUserId is required when completing a RETURN_REQUEST",
        } as unknown as Response);
        const { container } = renderHistory(buildTx({ transactionStatus: "PENDING" }));
        await openStatusMenu();
        fireEvent.click(screen.getByRole("button", { name: "Completed" }));
        await waitFor(() =>
            expect(screen.getByText("Confirm Status Change")).toBeInTheDocument(),
        );
        fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
        await waitFor(() => expect(postTransactionsCalls()).toHaveLength(1));

        await waitFor(() =>
            expect(screen.queryByText("Confirm Status Change")).not.toBeInTheDocument(),
        );
        expect(screen.getByText("Pending")).toBeInTheDocument();
        expect(container.querySelector('[data-testid="status-badge-edit"]')).toBeInTheDocument();
        expect(toast.error).toHaveBeenCalled();
        expect(postTransactionsCalls()).toHaveLength(1);
    });
});
