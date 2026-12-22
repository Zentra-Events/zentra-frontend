import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { screen, act, fireEvent } from "@testing-library/react";
import { render } from "@/test/utils/render";
import { useTenant, TENANT_STORAGE_KEY } from "@/context/tenant";
import { getSecureItem } from "@/lib/secure-storage";

import { apiRequest } from "@/lib/api/api-client";

vi.mock("@/lib/api/api-client", () => ({
    apiRequest: vi.fn(),
}));
const mockApiRequest = vi.mocked(apiRequest);

function TenantHarness() {
    const { tenantCode, isLoading, setTenant, clearTenant } = useTenant();
    return (
        <div>
            <span data-testid="tenant-code">{tenantCode ?? ""}</span>
            <span data-testid="loading">{String(isLoading)}</span>
            <button data-testid="set-acme" onClick={() => setTenant("ACME")}>
                set acme
            </button>
            <button data-testid="set-other" onClick={() => setTenant("OTHER")}>
                set other
            </button>
            <button data-testid="clear" onClick={() => clearTenant()}>
                clear
            </button>
        </div>
    );
}

describe("TenantProvider", () => {
    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
        mockApiRequest.mockResolvedValue({
            ok: true,
            status: 200,
            headers: new Headers({ "content-type": "application/json" }),
            json: async () => ({ content: [] }),
        } as unknown as Response);
    });

    afterEach(() => {
        localStorage.clear();
        sessionStorage.clear();
        vi.restoreAllMocks();
    });

    it("starts with no tenant and not loading when nothing is stored", () => {
        render(<TenantHarness />);
        expect(screen.getByTestId("loading")).toHaveTextContent("false");
        expect(screen.getByTestId("tenant-code")).toHaveTextContent("");
        expect(getSecureItem<string>(TENANT_STORAGE_KEY)).toBeNull();
    });

    it("persists tenant code to encrypted storage key zentra_tenant", async () => {
        render(<TenantHarness />);
        await act(async () => {
            fireEvent.click(screen.getByTestId("set-acme"));
        });
        expect(screen.getByTestId("tenant-code")).toHaveTextContent("ACME");
        expect(getSecureItem<string>(TENANT_STORAGE_KEY)).toBe("ACME");
    });

    it("clears tenant code and removes storage entry", async () => {
        render(<TenantHarness />);
        await act(async () => {
            fireEvent.click(screen.getByTestId("set-acme"));
        });
        expect(getSecureItem<string>(TENANT_STORAGE_KEY)).toBe("ACME");

        await act(async () => {
            fireEvent.click(screen.getByTestId("clear"));
        });
        expect(screen.getByTestId("tenant-code")).toHaveTextContent("");
        expect(getSecureItem<string>(TENANT_STORAGE_KEY)).toBeNull();
    });

    it("updates tenant code and overwrites storage", async () => {
        render(<TenantHarness />);
        await act(async () => {
            fireEvent.click(screen.getByTestId("set-acme"));
        });
        await act(async () => {
            fireEvent.click(screen.getByTestId("set-other"));
        });
        expect(screen.getByTestId("tenant-code")).toHaveTextContent("OTHER");
        expect(getSecureItem<string>(TENANT_STORAGE_KEY)).toBe("OTHER");
    });
});
