"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";

import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/auth";
import { hasPermission } from "@/lib/utils/permissions";
import { useFundUsers } from "@/hooks/useFundUsers";
import { fetchFundAllocationDropdownOptions } from "@/lib/api/fund-allocation";
import type { FundAllocationDropdownOption } from "@/types/fund-allocation";
import { TransactionHistory } from "@/components/fund-allocation/transaction-history";
import type { TransactionHistoryHandle } from "@/components/fund-allocation/transaction-history";

/**
 * Dedicated Transaction History page.
 *
 * Reuses the existing `TransactionHistory` component (and its API integration,
 * pagination, status-update logic, loading/empty/error states) while exposing it
 * as a standalone route. Access is restricted to Super Admin and Admin both at
 * the route level (via config/permissions.ts) and at the page level.
 *
 * Supports `eventId` and `userId` URL query parameters for prefilled filters
 * coming from other sections of the application, and keeps the URL in sync with
 * the applied filters so the page can be refreshed or shared.
 */
export default function TransactionHistoryPage() {
    const { user } = useAuth();
    const router = useRouter();
    const searchParams = useSearchParams();
    const pathname = usePathname();

    const transactionHistoryRef = useRef<TransactionHistoryHandle | null>(null);

    /* ---------------------------------------------------------------- */
    /*  Access control (Super Admin and Admin only)                     */
    /* ---------------------------------------------------------------- */
    const canView = hasPermission(user, ["admin", "super_admin"]);
    const canManage = hasPermission(user, ["super_admin"]);

    /* ---------------------------------------------------------------- */
    /*  Filter state (initialized from URL query parameters)            */
    /* ---------------------------------------------------------------- */
    const [eventId, setEventId] = useState(searchParams.get("eventId") || "");
    const [userId, setUserId] = useState(searchParams.get("userId") || "");
    const [eventOptions, setEventOptions] = useState<FundAllocationDropdownOption[]>([]);
    const [, setEventLoading] = useState(false);

    // Initialize filter state from the URL query parameters on mount so that
    // prefilled filters (e.g. coming from an event or a user's fund allocation)
    // are applied automatically when the page loads.
    useEffect(() => {
        setEventId(searchParams.get("eventId") || "");
        setUserId(searchParams.get("userId") || "");
    }, [searchParams]);

    // Keep the URL query parameters synchronized with the applied filters so the
    // page can be refreshed or shared without losing the filtering conditions.
    useEffect(() => {
        const params = new URLSearchParams(searchParams);
        const eventChanged = eventId ? params.get("eventId") !== eventId : params.has("eventId");
        const userChanged = userId ? params.get("userId") !== userId : params.has("userId");
        if (!eventChanged && !userChanged) return;
        if (eventId) params.set("eventId", eventId);
        else params.delete("eventId");
        if (userId) params.set("userId", userId);
        else params.delete("userId");
        router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    }, [eventId, userId, searchParams, pathname, router]);

    /* ---------------------------------------------------------------- */
    /*  Data                                                            */
    /* ---------------------------------------------------------------- */

    // Event options come from the same data source as the existing EventDropdown
    // (GET /fund-allocations?accountType=EVENT) but rendered with a plain Select
    // because EventDropdown is coupled to a Formik context.
    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            setEventLoading(true);
            try {
                const opts = await fetchFundAllocationDropdownOptions("EVENT");
                if (!cancelled) setEventOptions(opts);
            } catch {
                if (!cancelled) toast.error("Failed to load events.");
            } finally {
                if (!cancelled) setEventLoading(false);
            }
        };
        load();
        return () => {
            cancelled = true;
        };
    }, []);

    const { users: allUsers } = useFundUsers({ enabled: true });

    /* ---------------------------------------------------------------- */
    /*  Unauthorized access                                             */
    /* ---------------------------------------------------------------- */
    if (!canView) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[400px] text-center">
                <h2 className="text-2xl font-bold text-destructive mb-2">
                    Unauthorized Access
                </h2>
                <p className="text-muted-foreground">
                    You don't have permission to access this page.
                </p>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-6 sm:gap-8 h-full">
            <PageHeader
                title="Transaction History"
                description="View and manage transaction records across users and events."
                actions={
                    canManage ? (
                        <Button
                            variant="primary"
                            onClick={() => transactionHistoryRef.current?.openAdd()}
                            className="w-auto sm:w-48"
                        >
                            <Plus size={14} /> Add Transaction
                        </Button>
                    ) : null
                }
            />

            {/* Reuse the existing TransactionHistory component with its API
                integration, pagination, status updates, loading/empty/error states.
                User and Event filters plus the Reset control are rendered inside
                the component's table header (standalone mode). */}
            <TransactionHistory
                ref={transactionHistoryRef}
                users={allUsers}
                eventIdFilter={eventId}
                userIdFilter={userId}
                onUserIdChange={setUserId}
                onEventIdChange={setEventId}
                eventOptions={eventOptions}
                standalone
                canManage={canManage}
            />
        </div>
    );
}
