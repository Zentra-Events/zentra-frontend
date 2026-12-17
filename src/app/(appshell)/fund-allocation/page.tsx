"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import {
    RefreshCw,
    Wallet,
    Users,
    Calendar,
    CreditCard,
    ArrowRight,
    ArrowLeftRight,
    Receipt,
    Search,
    Zap,
    Info,
    Edit,
    MoreVertical,
    Trash2,
    Grid,
    List,
    ChevronDown,
    ChevronRight,
} from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { MenuList } from "@/components/ui";
import { Input } from "@/components/ui/input";
import { Loading } from "@/components/ui/loading";
import { CopyButton } from "@/components/ui/copy-button";
import { ConfirmationModal } from "@/components/shared/confirmation-modal";
import { AccessButton } from "@/components/shared/access-button";
import { useAuth } from "@/context/auth";
import { hasPermission } from "@/lib/utils/permissions";
import { formatCurrency } from "@/lib/utils";
import { formatShortDate } from "@/lib/utils/date";
import type {
    FundAllocation,
    FundViewMode,
    FundEntitySummary,
    FundSummaryRow,
} from "@/types/fund-allocation";
import type { User } from "@/types/user";
import type { Event } from "@/types/event";
import { useFundUsers } from "@/hooks/useFundUsers";
import { useFundEvents } from "@/hooks/useFundEvents";
import {
    fetchFundAllocations,
    fetchUserFundAllocations,
    deleteFundAllocation,
} from "@/lib/api/fund-allocation";
import { buildSummaryRows, balanceColorClass } from "@/lib/utils/fund-calculations";
import { FundAllocationModal } from "@/components/fund-allocation-modal";
import { FundTransferModal } from "@/components/fund-allocation/fund-transfer-modal";
import { FundSalaryModal } from "@/components/fund-allocation/fund-salary-modal";
import { FundReturnModal } from "@/components/fund-allocation/fund-return-modal";
import { TransactionHistory } from "@/components/fund-allocation/transaction-history";

function QuickInfoRow({
    label,
    value,
    color,
    muted = false,
}: {
    label: string;
    value: number;
    color: string;
    muted?: boolean;
}) {
    return (
        <div className="group flex items-center justify-between gap-3 rounded-md px-1.5 py-1 transition-colors hover:bg-slate-50">
            <span className="flex min-w-0 items-center gap-2 text-xs text-slate-600">
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${color}`} />
                <span className="truncate">{label}</span>
            </span>
            <span
                className={`shrink-0 text-xs font-semibold tabular-nums ${muted && value === 0 ? "text-slate-400" : "text-slate-900"}`}
            >
                {formatCurrency(value)}
            </span>
        </div>
    );
}

export default function FundAllocationPage() {
    const { user } = useAuth();
    const rightColumnRef = useRef<HTMLElement>(null);
    const [rightColumnHeight, setRightColumnHeight] = useState(0);

    useEffect(() => {
        const rightColumn = rightColumnRef.current;
        if (!rightColumn) return;

        const updateHeight = () => {
            setRightColumnHeight(rightColumn.getBoundingClientRect().height);
        };

        updateHeight();
        const observer = new ResizeObserver(updateHeight);
        observer.observe(rightColumn);
        return () => observer.disconnect();
    }, []);

    const canView = hasPermission(user, undefined, ["r:fundAllocations"]);
    const canAllocate = hasPermission(user, undefined, ["w:fundAllocations"]);
    const canTransfer = hasPermission(user, undefined, ["w:fundAllocations"]);
    const canSalary = hasPermission(user, undefined, ["w:fundAllocations"]);
    const canReturn = hasPermission(user, undefined, ["w:fundAllocations"]);

    /* ---------------------------------------------------------------- */
    /*  View mode & selection state                                     */
    /* ---------------------------------------------------------------- */

    const [viewMode, setViewMode] = useState<FundViewMode>("user-wise");
    const [displayMode, setDisplayMode] = useState<"cards" | "compact">("compact");
    const [selectedUserId, setSelectedUserId] = useState<string>("");
    const [selectedUserName, setSelectedUserName] = useState<string>("");
    const [selectedEventId, setSelectedEventId] = useState<string>("");
    const [selectedEventName, setSelectedEventName] = useState<string>("");
    const [quickInfoInflowsOpen, setQuickInfoInflowsOpen] = useState(true);
    const [quickInfoOutflowsOpen, setQuickInfoOutflowsOpen] = useState(true);
    const [quickInfoReferenceOpen, setQuickInfoReferenceOpen] = useState(true);

    const selectedEntityId = viewMode === "user-wise" ? selectedUserId : selectedEventId;
    const selectedEntityName = viewMode === "user-wise" ? selectedUserName : selectedEventName;
    const hasSelection = Boolean(selectedEntityId);

    /* ---------------------------------------------------------------- */
    /*  Data fetching                                                   */
    /* ---------------------------------------------------------------- */

    const {
        users: allUsers,
        loading: usersLoading,
        error: usersError,
        setSearch: setUserSearch,
        refetch: refetchUsers,
    } = useFundUsers({ enabled: true });

    const {
        events: allEvents,
        loading: eventsLoading,
        error: eventsError,
        setSearch: setEventSearch,
        refetch: refetchEvents,
    } = useFundEvents({ enabled: true });

    /* ---------------------------------------------------------------- */
    /*  Derived data                                                    */
    /* ---------------------------------------------------------------- */

    const [allocations, setAllocations] = useState<FundAllocation[]>([]);

    const refetchAllocations = useCallback(async () => {
        if (!hasSelection) {
            setAllocations([]);
            return;
        }
        try {
            const data =
                viewMode === "event-wise"
                    ? await fetchFundAllocations(selectedEventId!)
                    : await fetchUserFundAllocations(selectedUserId!);
            setAllocations(data);
        } catch (err) {
            console.error("Failed to load fund allocations:", err);
            toast.error(
                err instanceof Error ? err.message : "Failed to load fund allocations.",
            );
            setAllocations([]);
        }
    }, [viewMode, selectedUserId, selectedEventId, hasSelection]);

    useEffect(() => {
        refetchAllocations();
    }, [refetchAllocations]);

    // Allocations for summary: both view modes use the GET /fund-allocations endpoint,
    // scoped by eventId (event-wise) or userId (user-wise).
    const summaryAllocations = useMemo(() => {
        if (!hasSelection) return [];
        return allocations;
    }, [allocations, hasSelection]);

    const entitySummary = useMemo<FundEntitySummary | null>(() => {
        if (!hasSelection) return null;

        if (viewMode === "event-wise") {
            // EVENT: only the single accountType === "EVENT" allocation drives the cards.
            // USER data is not accounted for in this tab.
            const eventAlloc = summaryAllocations.find(a => a.accountType === "EVENT");
            if (!eventAlloc) return null;
            return {
                entityId: selectedEntityId,
                entityName: selectedEntityName,
                totalAllocated: eventAlloc.totalAllocated ?? 0,
                totalExpenses: eventAlloc.totalExpenses ?? 0,
                totalSalary: 0,
                totalReturned: eventAlloc.totalReturned ?? 0,
                totalTransferIn: 0,
                totalTransferOut: eventAlloc.totalTransferredOut ?? 0,
                availableBalance: eventAlloc.availableBalance ?? 0,
                returnPending: 0,
            };
        }

        // USER: sum across all allocations (user may be allocated against multiple events).
        const totalAllocated = summaryAllocations.reduce(
            (sum, a) => sum + (a.totalAllocated ?? 0),
            0,
        );
        const totalExpenses = summaryAllocations.reduce(
            (sum, a) => sum + (a.totalExpenses ?? 0),
            0,
        );
        const totalTransferIn = summaryAllocations.reduce(
            (sum, a) => sum + (a.totalTransferredIn ?? 0),
            0,
        );
        const totalTransferOut = summaryAllocations.reduce(
            (sum, a) => sum + (a.totalTransferredOut ?? 0),
            0,
        );
        const totalReturned = summaryAllocations.reduce(
            (sum, a) => sum + (a.totalReturned ?? 0),
            0,
        );
        const availableBalance = summaryAllocations.reduce(
            (sum, a) => sum + (a.availableBalance ?? 0),
            0,
        );

        return {
            entityId: selectedEntityId,
            entityName: selectedEntityName,
            totalAllocated,
            totalExpenses,
            totalSalary: 0,
            totalReturned,
            totalTransferIn,
            totalTransferOut,
            availableBalance,
            returnPending: 0,
        };
    }, [summaryAllocations, selectedEntityId, selectedEntityName, viewMode, hasSelection]);

    const summaryRows = useMemo<FundSummaryRow[]>(() => {
        if (!hasSelection) return [];
        const rows = buildSummaryRows(
            summaryAllocations,
            viewMode === "user-wise" ? "eventId" : "userId",
            viewMode === "user-wise" ? "eventName" : "assignedUserId",
        );
        return viewMode === "event-wise"
            ? rows.map(row => ({
                  ...row,
                  name: allUsers.find(person => person.id === row.id)?.name ?? row.name,
              }))
            : rows;
    }, [summaryAllocations, viewMode, hasSelection, allUsers]);

    /* Find the underlying allocation for a summary row so the edit modal can update it. */
    const findAllocationForRow = useCallback(
        (row: FundSummaryRow): FundAllocation | null => {
            return (
                allocations.find(a => {
                    if (viewMode === "user-wise") {
                        return a.eventId === row.id;
                    }
                    return a.assigneeUserId === row.id || a.assignedUserId === row.id;
                }) ?? null
            );
        },
        [allocations, viewMode],
    );

    /* ---------------------------------------------------------------- */
    /*  Selection handlers                                              */
    /* ---------------------------------------------------------------- */

    const handleSelectUser = useCallback((userItem: User) => {
        setViewMode("user-wise");
        setSelectedUserId(userItem.id);
        setSelectedUserName(userItem.name);
        setSelectedEventId("");
        setSelectedEventName("");
    }, []);

    const handleSelectEvent = useCallback((eventItem: Event) => {
        const id = String(eventItem.eventID ?? eventItem.id);
        setViewMode("event-wise");
        setSelectedEventId(id);
        setSelectedEventName(eventItem.title || id);
        setSelectedUserId("");
        setSelectedUserName("");
    }, []);

    /* ---------------------------------------------------------------- */
    /*  Transaction handlers                                            */
    /* ---------------------------------------------------------------- */

    const [allocModalOpen, setAllocModalOpen] = useState(false);
    const [allocIsUserWise, setAllocIsUserWise] = useState(false);
    const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
    const [transferModalOpen, setTransferModalOpen] = useState(false);
    const [salaryModalOpen, setSalaryModalOpen] = useState(false);
    const [returnModalOpen, setReturnModalOpen] = useState(false);
    const [editAllocModalOpen, setEditAllocModalOpen] = useState(false);
    const [editingAllocation, setEditingAllocation] = useState<FundAllocation | null>(null);
    const [editingIsEventWise, setEditingIsEventWise] = useState(false);

    /* Per-card "More actions" modal preselection state.
     * Keeps each card's fund record isolated so opening an action from one
     * card never leaks stale data from a previously opened card. */
    const [transferCard, setTransferCard] = useState<{
        eventId: string;
        eventName: string;
        userId: string;
        userName: string;
    } | null>(null);
    const [salaryCard, setSalaryCard] = useState<{
        eventId: string;
        eventName: string;
        userId: string;
        userName: string;
        parentAccountId: string;
    } | null>(null);
    const [returnCard, setReturnCard] = useState<{
        eventId: string;
        eventName: string;
        userId: string;
        userName: string;
    } | null>(null);

    /* Delete confirmation state */
    const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
    const [deletingAllocationId, setDeletingAllocationId] = useState<string | null>(null);
    const [deletingName, setDeletingName] = useState("");
    const [deleting, setDeleting] = useState(false);

    const handleTransactionSaved = useCallback(async () => {
        setAllocModalOpen(false);
        setTransferModalOpen(false);
        setSalaryModalOpen(false);
        setReturnModalOpen(false);
        setTransferCard(null);
        setSalaryCard(null);
        setReturnCard(null);
        void refetchAllocations();
        setHistoryRefreshKey(key => key + 1);
        toast.success("Transaction saved successfully");
    }, [refetchAllocations]);
    /* ---------------------------------------------------------------- */
    /*  Edit / Delete handlers                                          */
    /* ---------------------------------------------------------------- */

    const handleEditRow = useCallback(
        (row: FundSummaryRow) => {
            const alloc = findAllocationForRow(row);
            setEditingAllocation(alloc);
            // Breakdown rows always represent user allocations, so editing a row
            // must open the USER fund allocation edit modal (not the EVENT one).
            // The EVENT edit modal is opened only from the "Edit Fund Allocation"
            // button on the EVENT tab.
            setEditingIsEventWise(false);
            setEditAllocModalOpen(true);
        },
        [findAllocationForRow],
    );

    const handleDeleteRow = useCallback(
        (row: FundSummaryRow) => {
            const alloc = findAllocationForRow(row);
            if (!alloc) return;
            setDeletingAllocationId(alloc.id);
            setDeletingName(row.name);
            setDeleteConfirmOpen(true);
        },
        [findAllocationForRow],
    );

    /* Resolve the event + user behind a breakdown row from its allocation record. */
    const resolveCardFund = useCallback(
        (
            row: FundSummaryRow,
        ): { eventId: string; userId: string; parentAccountId: string } | null => {
            const alloc = findAllocationForRow(row);
            if (!alloc) return null;
            return {
                eventId: alloc.eventId,
                userId: alloc.assigneeUserId ?? alloc.assignedUserId ?? "",
                parentAccountId: alloc.parentAccountId ?? "",
            };
        },
        [findAllocationForRow],
    );

    const handleTransferCard = useCallback(
        (row: FundSummaryRow) => {
            const fund = resolveCardFund(row);
            if (!fund) return;
            const user = allUsers.find(u => u.id === fund.userId);
            setTransferCard({
                eventId: fund.eventId,
                eventName: "",
                userId: fund.userId,
                userName: user?.name ?? "",
            });
            setTransferModalOpen(true);
        },
        [allUsers, resolveCardFund],
    );

    const handleSalaryCard = useCallback(
        (row: FundSummaryRow) => {
            const fund = resolveCardFund(row);
            if (!fund) return;
            const user = allUsers.find(u => u.id === fund.userId);
            setSalaryCard({
                eventId: fund.eventId,
                eventName: "",
                userId: fund.userId,
                userName: user?.name ?? "",
                parentAccountId: fund.parentAccountId,
            });
            setSalaryModalOpen(true);
        },
        [allUsers, resolveCardFund],
    );

    const handleReturnCard = useCallback(
        (row: FundSummaryRow) => {
            const fund = resolveCardFund(row);
            if (!fund) return;
            const user = allUsers.find(u => u.id === fund.userId);
            setReturnCard({
                eventId: fund.eventId,
                eventName: "",
                userId: fund.userId,
                userName: user?.name ?? "",
            });
            setReturnModalOpen(true);
        },
        [allUsers, resolveCardFund],
    );

    const handleDeleteEventAllocation = useCallback(() => {
        const eventAlloc = allocations.find(a => a.accountType === "EVENT");
        if (!eventAlloc) return;
        setDeletingAllocationId(eventAlloc.id);
        setDeletingName(selectedEventName);
        setDeleteConfirmOpen(true);
    }, [allocations, selectedEventName]);

    const handleDeleteConfirm = useCallback(async () => {
        const id = deletingAllocationId;
        if (!id) return;
        setDeleting(true);
        try {
            await deleteFundAllocation(id);
            toast.success("Fund allocation deleted successfully");
            void refetchAllocations();
            setHistoryRefreshKey(key => key + 1);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to delete fund allocation");
            console.error("Failed to delete fund allocation:", err);
        } finally {
            setDeleting(false);
            setDeleteConfirmOpen(false);
            setDeletingAllocationId(null);
        }
    }, [deletingAllocationId, refetchAllocations]);

    const deleteTargetDescription = useMemo(() => {
        if (!deletingAllocationId) return "";
        const type = viewMode === "user-wise" ? "user" : "event";
        const name = deletingName;
        return `Are you sure you want to delete the ${type} fund allocation for "${name}"? This action cannot be undone.`;
    }, [deletingAllocationId, deletingName, viewMode]);

    /* ---------------------------------------------------------------- */
    /*  Quick info derived values                                       */
    /* ---------------------------------------------------------------- */

    const quickInfo = useMemo(() => {
        if (!hasSelection) return null;

        if (viewMode === "event-wise") {
            const eventAlloc = allocations.find(a => a.accountType === "EVENT");
            if (!eventAlloc) return null;
            return {
                totalTransferredIn: eventAlloc.totalTransferredIn ?? 0,
                totalTransferredOut: eventAlloc.totalTransferredOut ?? 0,
                totalReturned: eventAlloc.totalReturned ?? 0,
                totalSalaryAdvanced: eventAlloc.totalSalaryAdvanced ?? 0,
                totalExpenses: eventAlloc.totalExpenses ?? 0,
                totalBalance: eventAlloc.totalBalance ?? 0,
                totalReservedAmount: eventAlloc.reservedAmount ?? 0,
            };
        }

        return {
            totalTransferredIn: allocations.reduce(
                (sum, a) => sum + (a.totalTransferredIn ?? 0),
                0,
            ),
            totalTransferredOut: allocations.reduce(
                (sum, a) => sum + (a.totalTransferredOut ?? 0),
                0,
            ),
            totalReturned: allocations.reduce((sum, a) => sum + (a.totalReturned ?? 0), 0),
            totalSalaryAdvanced: allocations.reduce(
                (sum, a) => sum + (a.totalSalaryAdvanced ?? 0),
                0,
            ),
            totalExpenses: allocations.reduce((sum, a) => sum + (a.totalExpenses ?? 0), 0),
            totalBalance: allocations.reduce((sum, a) => sum + (a.totalBalance ?? 0), 0),
            totalReservedAmount: allocations.reduce((sum, a) => sum + (a.reservedAmount ?? 0), 0),
        };
    }, [allocations, viewMode, hasSelection]);

    /* ---------------------------------------------------------------- */
    /*  Render                                                          */
    /* ---------------------------------------------------------------- */

    if (!canView) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[400px] text-center">
                <h2 className="text-2xl font-bold text-destructive mb-2">Unauthorized Access</h2>
                <p className="text-muted-foreground">
                    You don't have permission to access this page.
                </p>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-6 sm:gap-8 h-full">
            {/* Page Header */}
            <PageHeader
                title="Fund Allocation"
                description="Manage, allocate, transfer, and track funds across users and events."
            />

            {/* Selection Mode Tabs */}
            <div className="flex flex-col gap-1">
                <div className="flex w-full items-center rounded-lg border border-border bg-surface p-1 shadow-sm">
                    <Button
                        variant={viewMode === "user-wise" ? "primary" : "ghost"}
                        size="md"
                        onClick={() => {
                            setViewMode("user-wise");
                            setSelectedUserId("");
                            setSelectedUserName("");
                            setSelectedEventId("");
                            setSelectedEventName("");
                        }}
                        className="min-w-40 rounded-lg"
                        icon={<Users size={14} />}
                    >
                        User-wise
                    </Button>
                    <Button
                        variant={viewMode === "event-wise" ? "primary" : "ghost"}
                        size="md"
                        onClick={() => {
                            setViewMode("event-wise");
                            setSelectedUserId("");
                            setSelectedUserName("");
                            setSelectedEventId("");
                            setSelectedEventName("");
                        }}
                        className="min-w-40 rounded-lg"
                        icon={<Calendar size={14} />}
                    >
                        Event-wise
                    </Button>
                </div>
            </div>

            {/* Main Three-Panel Layout */}
            <div
                className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(240px,1fr)_minmax(460px,1.5fr)_minmax(240px,1fr)]"
                style={
                    {
                        "--fund-right-column-height": `${rightColumnHeight || 620}px`,
                    } as CSSProperties
                }
            >
                {/* Entity picker */}
                <section className="flex min-h-0 max-h-[calc(100vh-220px)] flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-sm xl:max-h-[var(--fund-right-column-height)]">
                    <div className="flex flex-col gap-3 p-4 pb-3">
                        <h2 className="flex items-center gap-2 text-lg font-bold text-foreground">
                            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-50 text-primary">
                                <Users size={15} />
                            </span>
                            Select {viewMode === "user-wise" ? "User" : "Event"}
                        </h2>
                        <div className="relative">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                            {viewMode === "user-wise" ? (
                                <Input
                                    placeholder="Search users by name..."
                                    onChange={e => setUserSearch(e.target.value)}
                                    className="h-11 rounded-lg pl-10 text-sm"
                                />
                            ) : (
                                <Input
                                    placeholder="Search events by name..."
                                    onChange={e => setEventSearch(e.target.value)}
                                    className="h-11 rounded-lg pl-10 text-sm"
                                />
                            )}
                        </div>
                    </div>

                    {(() => {
                        const isLoading = viewMode === "user-wise" ? usersLoading : eventsLoading;
                        const isError =
                            viewMode === "user-wise" ? Boolean(usersError) : Boolean(eventsError);
                        const errorMsg = viewMode === "user-wise" ? usersError : eventsError;
                        const refetchFn = viewMode === "user-wise" ? refetchUsers : refetchEvents;

                        if (isLoading) {
                            return (
                                <div className="flex min-h-[200px] items-center justify-center">
                                    <Loading />
                                </div>
                            );
                        }
                        if (isError) {
                            return (
                                <div className="flex min-h-[200px] flex-col items-center justify-center gap-3 text-center">
                                    <p className="text-sm text-error">{errorMsg}</p>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={refetchFn}
                                        icon={<RefreshCw size={14} />}
                                    >
                                        Try Again
                                    </Button>
                                </div>
                            );
                        }
                        return (
                            <div className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-2">
                                {viewMode === "user-wise" ? (
                                    allUsers.length === 0 ? (
                                        <div className="p-6 text-center text-sm text-muted-foreground">
                                            No users found.
                                        </div>
                                    ) : (
                                        allUsers.map(u => (
                                            <Button
                                                key={u.id}
                                                variant="ghost"
                                                size="md"
                                                onClick={() => handleSelectUser(u)}
                                                className={`mb-1 h-auto min-h-[68px] w-full justify-between rounded-lg border border-transparent px-3 text-left hover:bg-primary-light ${selectedUserId === u.id ? "border-primary/15 bg-primary-light" : ""}`}
                                            >
                                                <div className="flex w-full items-center gap-3">
                                                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary-light text-primary">
                                                        {u.name.charAt(0).toUpperCase()}
                                                    </div>
                                                    <div className="min-w-0 max-w-[220px] flex-1">
                                                        <p className="truncate text-sm font-semibold text-foreground">
                                                            {u.name}
                                                        </p>
                                                        <p className="truncate text-xs text-muted-foreground">
                                                            {u.email}
                                                        </p>
                                                    </div>
                                                </div>
                                            </Button>
                                        ))
                                    )
                                ) : allEvents.length === 0 ? (
                                    <div className="p-6 text-center text-sm text-muted-foreground">
                                        No events found.
                                    </div>
                                ) : (
                                    allEvents.map(e => {
                                        const id = String(e.eventID ?? e.id);
                                        return (
                                            <Button
                                                key={id}
                                                variant="ghost"
                                                size="md"
                                                onClick={() => handleSelectEvent(e as Event)}
                                                className={`mb-1 h-auto min-h-[68px] w-full justify-between rounded-lg border border-transparent px-3 text-left hover:bg-primary-light ${selectedEventId === id ? "border-primary/15 bg-primary-light" : ""}`}
                                            >
                                                <div className="flex w-full items-center gap-3">
                                                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary-light text-primary">
                                                        <Calendar size={16} aria-hidden="true" />
                                                    </div>
                                                    <div className="min-w-0 max-w-[220px] flex-1">
                                                        <p className="truncate text-sm font-semibold text-foreground">
                                                            {e.title || id}
                                                        </p>
                                                        <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                                                            <Calendar
                                                                size={13}
                                                                aria-hidden="true"
                                                            />
                                                            {e.eventStartDate
                                                                ? formatShortDate(e.eventStartDate)
                                                                : "—"}
                                                        </p>
                                                    </div>
                                                </div>
                                            </Button>
                                        );
                                    })
                                )}
                            </div>
                        );
                    })()}
                </section>

                {/* Financial overview */}
                <section className="flex min-h-0 min-w-0 max-h-[calc(100vh-220px)] flex-col gap-5 overflow-hidden xl:max-h-[var(--fund-right-column-height)]">
                    {/* Summary Cards */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="flex min-h-[116px] items-center gap-4 rounded-lg border border-border bg-surface p-4 shadow-sm">
                            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-600">
                                <Wallet size={28} />
                            </div>
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                    Total Allocated
                                </p>
                                <p className="mt-1 text-sm font-bold text-foreground">
                                    {entitySummary
                                        ? formatCurrency(entitySummary.totalAllocated)
                                        : "—"}
                                </p>
                            </div>
                        </div>
                        <div className="flex min-h-[116px] items-center gap-4 rounded-lg border border-border bg-surface p-4 shadow-sm">
                            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                                <Receipt size={28} />
                            </div>
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                    Total Expenses
                                </p>
                                <p className="mt-1 text-sm font-bold text-destructive">
                                    {entitySummary
                                        ? formatCurrency(entitySummary.totalExpenses)
                                        : "—"}
                                </p>
                            </div>
                        </div>
                        {viewMode === "user-wise" ? (
                            <div className="flex min-h-[116px] items-center gap-4 rounded-lg border border-border bg-surface p-4 shadow-sm">
                                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600">
                                    <ArrowLeftRight size={28} />
                                </div>
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                        Fund Credited
                                    </p>
                                    <p className="mt-1 text-sm font-bold text-foreground">
                                        {entitySummary
                                            ? formatCurrency(entitySummary.totalTransferIn)
                                            : "—"}
                                    </p>
                                </div>
                            </div>
                        ) : (
                            <div className="flex min-h-[116px] items-center gap-4 rounded-lg border border-border bg-surface p-4 shadow-sm">
                                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600">
                                    <ArrowLeftRight size={28} />
                                </div>
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                        Transferred Fund
                                    </p>
                                    <p className="mt-1 text-sm font-bold text-foreground">
                                        {entitySummary
                                            ? formatCurrency(entitySummary.totalTransferOut)
                                            : "—"}
                                    </p>
                                </div>
                            </div>
                        )}
                        <div className="flex min-h-[116px] items-center gap-4 rounded-lg border border-border bg-surface p-4 shadow-sm">
                            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                                <CreditCard size={28} />
                            </div>
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                    Available Balance
                                </p>
                                <p
                                    className={`mt-1 text-sm font-bold ${balanceColorClass(entitySummary?.availableBalance ?? 0)}`}
                                >
                                    {entitySummary
                                        ? formatCurrency(entitySummary.availableBalance)
                                        : "—"}
                                </p>
                            </div>
                        </div>
                    </div>

                    {entitySummary && entitySummary.returnPending > 0 && (
                        <div className="rounded-lg border border-border bg-warning-light p-4">
                            <div className="flex items-center gap-2">
                                <span className="text-warning">&#9888;</span>
                                <p className="text-sm text-warning-foreground">
                                    Return Pending: {formatCurrency(entitySummary.returnPending)}
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Event Fund Breakdown */}
                    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-sm">
                        <div className="p-5 border-b border-border">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                <div>
                                    <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
                                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-50 text-primary">
                                            <Grid size={15} />
                                        </span>
                                        Fund Breakdown
                                    </h3>
                                </div>
                                <div className="flex items-center rounded-lg border gap-1 border-border bg-surface p-1">
                                    <Button
                                        variant={displayMode === "compact" ? "primary" : "ghost"}
                                        size="sm"
                                        onClick={() => setDisplayMode("compact")}
                                        className="rounded-lg"
                                        icon={<List size={14} />}
                                    >
                                        List
                                    </Button>
                                    <Button
                                        variant={displayMode === "cards" ? "primary" : "ghost"}
                                        size="sm"
                                        onClick={() => setDisplayMode("cards")}
                                        className="rounded-lg"
                                        icon={<Grid size={14} />}
                                    >
                                        Cards
                                    </Button>
                                </div>
                            </div>
                        </div>
                        <div className="min-h-0 flex-1 overflow-y-auto p-4">
                            {summaryRows.length > 0 ? (
                                displayMode === "cards" ? (
                                    <div className="grid gap-3">
                                        {summaryRows.map(row => {
                                            const utilization =
                                                row.allocated > 0
                                                    ? Math.round(
                                                          ((row.expenses + row.salary) /
                                                              row.allocated) *
                                                              100,
                                                      )
                                                    : 0;
                                            return (
                                                <div
                                                    key={row.id}
                                                    className="rounded-lg border border-border bg-white p-4"
                                                >
                                                    <div className="flex justify-between items-start mb-3">
                                                        <div className="flex flex-col items-start gap-1">
                                                            <div className="flex items-center gap-2">
                                                                <span className="h-2 w-2 rounded-full bg-destructive" />
                                                                <span className="font-semibold text-foreground">
                                                                    {row.name}
                                                                </span>
                                                            </div>
                                                            <p className="text-xs text-muted-foreground truncate">
                                                                {formatShortDate(
                                                                    findAllocationForRow(row)
                                                                        ?.allocatedDate ??
                                                                        undefined,
                                                                )}
                                                            </p>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <span className="rounded-full bg-emerald-50/50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-100 whitespace-nowrap">
                                                                Balance:{" "}
                                                                {formatCurrency(row.balance)}
                                                            </span>
                                                            <MenuList
                                                                align="end"
                                                                items={[
                                                                    {
                                                                        key: "edit",
                                                                        label: "Edit",
                                                                        icon: <Edit size={14} />,
                                                                        onClick: () =>
                                                                            handleEditRow(row),
                                                                        scopes: [
                                                                            "w:fundAllocations",
                                                                        ],
                                                                    },
                                                                    {
                                                                        key: "transfer",
                                                                        label: "Transfer Fund",
                                                                        icon: (
                                                                            <ArrowLeftRight
                                                                                size={14}
                                                                            />
                                                                        ),
                                                                        onClick: () =>
                                                                            handleTransferCard(row),
                                                                        scopes: [
                                                                            "w:fundAllocations",
                                                                        ],
                                                                    },
                                                                    {
                                                                        key: "salary",
                                                                        label: "Allocate Salary",
                                                                        icon: (
                                                                            <CreditCard size={14} />
                                                                        ),
                                                                        onClick: () =>
                                                                            handleSalaryCard(row),
                                                                        scopes: [
                                                                            "w:fundAllocations",
                                                                        ],
                                                                    },
                                                                    {
                                                                        key: "return",
                                                                        label: "Request Return",
                                                                        icon: (
                                                                            <ArrowRight size={14} />
                                                                        ),
                                                                        onClick: () =>
                                                                            handleReturnCard(row),
                                                                        scopes: [
                                                                            "w:fundAllocations",
                                                                        ],
                                                                    },
                                                                    {
                                                                        key: "delete",
                                                                        label: "Delete",
                                                                        icon: <Trash2 size={14} />,
                                                                        onClick: () =>
                                                                            handleDeleteRow(row),
                                                                        className:
                                                                            "text-destructive focus:text-destructive",
                                                                        scopes: [
                                                                            "w:fundAllocations",
                                                                        ],
                                                                        dividerAfter: false,
                                                                    },
                                                                ]}
                                                                trigger={
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        className="h-8 w-8 p-0 rounded-lg"
                                                                    >
                                                                        <MoreVertical size={16} />
                                                                    </Button>
                                                                }
                                                            />
                                                        </div>
                                                    </div>
                                                    <div className="mb-3">
                                                        <div className="flex justify-between text-xs mb-1">
                                                            <span className="text-muted-foreground">
                                                                Utilization
                                                            </span>
                                                            <span className="font-medium text-foreground">
                                                                {utilization}% used
                                                            </span>
                                                        </div>
                                                        <div className="h-1.5 w-full rounded-full bg-border overflow-hidden">
                                                            <div
                                                                className="h-full bg-primary"
                                                                style={{ width: utilization }}
                                                            />
                                                        </div>
                                                    </div>
                                                    <div className="grid grid-cols-4 gap-4 text-xs">
                                                        <div>
                                                            <p className="text-muted-foreground uppercase tracking-wide">
                                                                Allocated
                                                            </p>
                                                            <p className="font-semibold text-foreground">
                                                                {formatCurrency(row.allocated)}
                                                            </p>
                                                        </div>
                                                        <div>
                                                            <p className="text-muted-foreground uppercase tracking-wide">
                                                                Expenses
                                                            </p>
                                                            <p className="font-semibold text-destructive">
                                                                {formatCurrency(row.expenses)}
                                                            </p>
                                                        </div>
                                                        <div>
                                                            <p className="text-muted-foreground uppercase tracking-wide">
                                                                Salary
                                                            </p>
                                                            <p className="font-semibold text-foreground">
                                                                {formatCurrency(row.salary)}
                                                            </p>
                                                        </div>
                                                        <div>
                                                            <p className="text-muted-foreground uppercase tracking-wide">
                                                                Returned
                                                            </p>
                                                            <p className="font-semibold text-foreground">
                                                                {formatCurrency(row.returned)}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {summaryRows.map(row => (
                                            <div
                                                key={row.id}
                                                className="flex items-center justify-between px-3 py-2.5 rounded-lg border border-border hover:bg-primary-light/30 transition-colors"
                                            >
                                                <div className="min-w-0 flex-1">
                                                    <p className="font-semibold text-foreground truncate">
                                                        {row.name}
                                                    </p>
                                                    <p className="text-xs text-muted-foreground truncate">
                                                        {formatShortDate(
                                                            findAllocationForRow(row)
                                                                ?.allocatedDate ?? undefined,
                                                        )}
                                                    </p>
                                                    <p className="text-xs text-muted-foreground truncate">
                                                        Alloc: {formatCurrency(row.allocated)} ·
                                                        Exp: {formatCurrency(row.expenses)} · Sal:{" "}
                                                        {formatCurrency(row.salary)} · Ret:{" "}
                                                        {formatCurrency(row.returned)}
                                                    </p>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <span className="rounded-full bg-emerald-50/50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-100 whitespace-nowrap">
                                                        {formatCurrency(row.balance)}
                                                    </span>
                                                    <MenuList
                                                        align="end"
                                                        items={[
                                                            {
                                                                key: "edit",
                                                                label: "Edit",
                                                                icon: <Edit size={14} />,
                                                                onClick: () => handleEditRow(row),
                                                                scopes: ["w:fundAllocations"],
                                                            },
                                                            {
                                                                key: "transfer",
                                                                label: "Transfer Fund",
                                                                icon: <ArrowLeftRight size={14} />,
                                                                onClick: () =>
                                                                    handleTransferCard(row),
                                                                scopes: ["w:fundAllocations"],
                                                            },
                                                            {
                                                                key: "salary",
                                                                label: "Allocate Salary",
                                                                icon: <CreditCard size={14} />,
                                                                onClick: () =>
                                                                    handleSalaryCard(row),
                                                                scopes: ["w:fundAllocations"],
                                                            },
                                                            {
                                                                key: "return",
                                                                label: "Request Return",
                                                                icon: <ArrowRight size={14} />,
                                                                onClick: () =>
                                                                    handleReturnCard(row),
                                                                scopes: ["w:fundAllocations"],
                                                            },
                                                            {
                                                                key: "delete",
                                                                label: "Delete",
                                                                icon: <Trash2 size={14} />,
                                                                onClick: () => handleDeleteRow(row),
                                                                className:
                                                                    "text-destructive focus:text-destructive",
                                                                scopes: ["w:fundAllocations"],
                                                            },
                                                        ]}
                                                        trigger={
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                className="h-8 w-8 p-0 rounded-lg"
                                                            >
                                                                <MoreVertical size={16} />
                                                            </Button>
                                                        }
                                                    />
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )
                            ) : (
                                <div className="flex min-h-[80px] items-center justify-center gap-3 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-5 text-center text-base font-medium text-blue-700">
                                    <Info size={22} className="shrink-0 fill-blue-600 text-white" />
                                    <span>No fund summary data available.</span>
                                </div>
                            )}
                        </div>
                    </div>
                </section>

                {/* Transaction actions and quick info */}
                <aside ref={rightColumnRef} className="flex min-w-0 flex-col gap-5">
                    <div className="rounded-lg border border-primary/20 bg-primary-light/40 p-4 sm:p-5">
                        <h4 className="mb-4 flex items-center gap-3 text-md font-bold text-primary">
                            <Zap size={20} />
                            Transaction Actions
                        </h4>
                        <div className="flex flex-col gap-3">
                            {canAllocate && (
                                <>
                                    {viewMode === "event-wise" && allocations.length > 0 ? (
                                        <>
                                            <AccessButton
                                                scope={["w:fundAllocations"]}
                                                disabled={!hasSelection}
                                                onClick={() => {
                                                    setEditingAllocation(allocations[0] || null);
                                                    setEditingIsEventWise(true);
                                                    setEditAllocModalOpen(true);
                                                }}
                                                icon={<Edit size={16} />}
                                                className="w-full justify-start rounded-lg bg-gradient-to-r from-[#a61948] to-[#aa2551] px-5 text-sm font-semibold shadow-md hover:from-[#92133d] hover:to-[#991e48]"
                                            >
                                                Edit Fund Allocation
                                            </AccessButton>
                                            <AccessButton
                                                scope={["w:fundAllocations"]}
                                                disabled={!hasSelection}
                                                onClick={handleDeleteEventAllocation}
                                                icon={<Trash2 size={16} />}
                                                className="w-full justify-start rounded-lg bg-gradient-to-r from-red-600 to-red-700 px-5 text-sm font-semibold shadow-md hover:from-red-700 hover:to-red-800 text-white"
                                            >
                                                Delete Fund Allocation
                                            </AccessButton>
                                            <AccessButton
                                                scope={["w:fundAllocations"]}
                                                disabled={!hasSelection}
                                                onClick={() => {
                                                    setAllocIsUserWise(true);
                                                    setAllocModalOpen(true);
                                                }}
                                                icon={<Wallet size={16} />}
                                                className="w-full justify-start rounded-lg bg-gradient-to-r from-[#a61948] to-[#aa2551] px-5 text-sm font-semibold shadow-md hover:from-[#92133d] hover:to-[#991e48]"
                                            >
                                                Allocate User Fund
                                            </AccessButton>
                                        </>
                                    ) : (
                                        <AccessButton
                                            scope={["w:fundAllocations"]}
                                            disabled={!hasSelection}
                                            onClick={() => {
                                                setAllocIsUserWise(false);
                                                setAllocModalOpen(true);
                                            }}
                                            icon={<Wallet size={16} />}
                                            className="w-full justify-start rounded-lg bg-gradient-to-r from-[#a61948] to-[#aa2551] px-5 text-sm font-semibold shadow-md hover:from-[#92133d] hover:to-[#991e48]"
                                        >
                                            Allocate Fund
                                        </AccessButton>
                                    )}
                                </>
                            )}
                            {canTransfer && (
                                <AccessButton
                                    scope={["w:fundAllocations"]}
                                    disabled={!hasSelection}
                                    onClick={() => setTransferModalOpen(true)}
                                    icon={<ArrowLeftRight size={16} />}
                                    className="w-full justify-start rounded-lg bg-gradient-to-r from-[#a61948] to-[#aa2551] px-5 text-sm font-semibold shadow-md hover:from-[#92133d] hover:to-[#991e48]"
                                >
                                    Transfer Fund
                                </AccessButton>
                            )}
                            {canSalary && viewMode === "user-wise" && (
                                <AccessButton
                                    scope={["w:fundAllocations"]}
                                    disabled={!hasSelection}
                                    onClick={() => setSalaryModalOpen(true)}
                                    icon={<CreditCard size={16} />}
                                    className="w-full justify-start rounded-lg bg-gradient-to-r from-[#a61948] to-[#aa2551] px-5 text-sm font-semibold shadow-md hover:from-[#92133d] hover:to-[#991e48]"
                                >
                                    Allocate Salary
                                </AccessButton>
                            )}
                            {canReturn && viewMode === "user-wise" && (
                                <AccessButton
                                    scope={["w:fundAllocations"]}
                                    disabled={!hasSelection}
                                    onClick={() => setReturnModalOpen(true)}
                                    icon={<ArrowRight size={16} />}
                                    className="w-full justify-start rounded-lg bg-gradient-to-r from-[#a61948] to-[#aa2551] px-5 text-sm font-semibold shadow-md hover:from-[#92133d] hover:to-[#991e48]"
                                >
                                    Request Return
                                </AccessButton>
                            )}
                        </div>
                    </div>

                    <div className="flex min-h-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 xl:min-h-[520px] xl:flex-none">
                        <div className="mb-4 flex items-center justify-between">
                            <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-50 text-primary">
                                    <Info size={15} />
                                </span>
                                Quick Info
                            </h4>
                        </div>
                        {!hasSelection && (
                            <p className="mb-4 text-sm text-muted-foreground">
                                Select a {viewMode === "user-wise" ? "user" : "event"} to view their
                                fund details.
                            </p>
                        )}
                        {hasSelection && (
                            <div className="flex flex-col">
                                {(() => {
                                    const allocated = entitySummary?.totalAllocated ?? 0;
                                    const transferredIn = quickInfo?.totalTransferredIn ?? 0;
                                    const transferredOut = quickInfo?.totalTransferredOut ?? 0;
                                    const expenses = entitySummary?.totalExpenses ?? 0;
                                    const salary =
                                        viewMode === "user-wise"
                                            ? (quickInfo?.totalSalaryAdvanced ?? 0)
                                            : 0;
                                    const totalIn = allocated + transferredIn;
                                    const totalOut = expenses + transferredOut + salary;
                                    const totalBalance = quickInfo?.totalBalance ?? totalIn;
                                    const usedPercent =
                                        totalBalance + totalOut > 0
                                            ? Math.min(
                                                  100,
                                                  Math.round(
                                                      (totalOut / (totalBalance + totalOut)) * 100,
                                                  ),
                                              )
                                            : 0;

                                    return (
                                        <>
                                            <div className="mb-4 rounded-xl border border-primary/20 bg-primary-light/40 p-3.5">
                                                <div className="mb-1 flex items-center justify-between gap-2">
                                                    <span className="text-xs font-medium text-primary">
                                                        Total Balance
                                                    </span>
                                                    <span className="rounded-full border border-primary/20 bg-surface/80 px-2 py-0.5 text-[10px] font-semibold text-primary">
                                                        {usedPercent}% used
                                                    </span>
                                                </div>
                                                <p className="text-2xl font-bold tracking-tight text-primary">
                                                    {formatCurrency(totalBalance)}
                                                </p>
                                                <div
                                                    className="mt-3 h-1.5 overflow-hidden rounded-full bg-primary/10"
                                                    role="progressbar"
                                                    aria-label="Funds used"
                                                    aria-valuemin={0}
                                                    aria-valuemax={100}
                                                    aria-valuenow={usedPercent}
                                                >
                                                    <div
                                                        className="h-full rounded-full bg-primary transition-[width] duration-500"
                                                        style={{ width: `${usedPercent}%` }}
                                                    />
                                                </div>
                                                <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px]">
                                                    <span className="flex items-center gap-1 text-primary/75">
                                                        Available Balance <ChevronRight size={13} />
                                                    </span>
                                                    <span className={`font-bold text-primary`}>
                                                        {formatCurrency(
                                                            entitySummary?.availableBalance ?? 0,
                                                        )}
                                                    </span>
                                                </div>
                                                {/* viewMode === "event-wise" */}
                                                {viewMode === "event-wise" &&
                                                    !!quickInfo?.totalReservedAmount && (
                                                        <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px]">
                                                            <span className="flex items-center gap-1 text-primary/75">
                                                                Reserved Amount{" "}
                                                                <ChevronRight size={13} />
                                                            </span>
                                                            <span
                                                                className={`font-bold text-primary`}
                                                            >
                                                                {formatCurrency(
                                                                    quickInfo?.totalReservedAmount,
                                                                )}
                                                            </span>
                                                        </div>
                                                    )}
                                            </div>

                                            <div className="border-b border-slate-100 pb-2.5">
                                                <button
                                                    type="button"
                                                    aria-expanded={quickInfoInflowsOpen}
                                                    onClick={() =>
                                                        setQuickInfoInflowsOpen(open => !open)
                                                    }
                                                    className="flex w-full items-center justify-between rounded-md py-1 text-left text-[10px] font-semibold uppercase tracking-wide text-slate-400 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                                                >
                                                    <span>Inflows (+)</span>
                                                    {quickInfoInflowsOpen ? (
                                                        <ChevronDown size={14} />
                                                    ) : (
                                                        <ChevronRight size={14} />
                                                    )}
                                                </button>
                                                {quickInfoInflowsOpen && (
                                                    <div className="mt-1 space-y-1">
                                                        <QuickInfoRow
                                                            label="Total Allocated"
                                                            value={allocated}
                                                            color="bg-emerald-500"
                                                        />
                                                        <QuickInfoRow
                                                            label="Transferred In"
                                                            value={transferredIn}
                                                            color="bg-blue-500"
                                                        />
                                                    </div>
                                                )}
                                            </div>

                                            <div className="pt-2.5">
                                                <button
                                                    type="button"
                                                    aria-expanded={quickInfoOutflowsOpen}
                                                    onClick={() =>
                                                        setQuickInfoOutflowsOpen(open => !open)
                                                    }
                                                    className="flex w-full items-center justify-between rounded-md py-1 text-left text-[10px] font-semibold uppercase tracking-wide text-slate-400 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                                                >
                                                    <span>Outflows (−)</span>
                                                    {quickInfoOutflowsOpen ? (
                                                        <ChevronDown size={14} />
                                                    ) : (
                                                        <ChevronRight size={14} />
                                                    )}
                                                </button>
                                                {quickInfoOutflowsOpen && (
                                                    <div className="mt-1 space-y-1">
                                                        <QuickInfoRow
                                                            label="Total Expenses"
                                                            value={expenses}
                                                            color="bg-rose-400"
                                                            muted
                                                        />
                                                        <QuickInfoRow
                                                            label="Transferred Out"
                                                            value={transferredOut}
                                                            color="bg-amber-400"
                                                            muted
                                                        />
                                                        {viewMode === "user-wise" && (
                                                            <QuickInfoRow
                                                                label="Returned"
                                                                value={
                                                                    quickInfo?.totalReturned ?? 0
                                                                }
                                                                color="bg-rose-400"
                                                                muted
                                                            />
                                                        )}
                                                        {viewMode === "user-wise" && (
                                                            <QuickInfoRow
                                                                label="Salary Advanced"
                                                                value={salary}
                                                                color="bg-purple-400"
                                                                muted
                                                            />
                                                        )}
                                                        {!!entitySummary?.returnPending &&
                                                            entitySummary.returnPending > 0 && (
                                                                <QuickInfoRow
                                                                    label="Return Pending"
                                                                    value={
                                                                        entitySummary.returnPending
                                                                    }
                                                                    color="bg-yellow-400"
                                                                    muted
                                                                />
                                                            )}
                                                    </div>
                                                )}
                                            </div>
                                            <div className="pt-2.5">
                                                <button
                                                    type="button"
                                                    aria-expanded={quickInfoReferenceOpen}
                                                    onClick={() =>
                                                        setQuickInfoReferenceOpen(open => !open)
                                                    }
                                                    className="flex w-full items-center justify-between rounded-md py-1 text-left text-[10px] font-semibold uppercase tracking-wide text-slate-400 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                                                >
                                                    <span>Reference</span>
                                                    {quickInfoReferenceOpen ? (
                                                        <ChevronDown size={14} />
                                                    ) : (
                                                        <ChevronRight size={14} />
                                                    )}
                                                </button>
                                                {quickInfoReferenceOpen && (
                                                    <div className="mt-1 space-y-1">
                                                        <div className="flex items-center justify-between rounded-md px-2.5 py-1 text-xs text-slate-900 bg-slate-50">
                                                            <span className="truncate">
                                                                {viewMode === "user-wise"
                                                                    ? selectedUserName
                                                                    : selectedEventName}
                                                            </span>
                                                            <CopyButton
                                                                text={selectedEntityId}
                                                                label="ID"
                                                                className="ml-1"
                                                            />
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </>
                                    );
                                })()}
                            </div>
                        )}
                        {!hasSelection && (
                            <div className="flex flex-1 items-center justify-center overflow-hidden">
                                <div className="relative flex h-36 w-56 items-center justify-center rounded-[50%] bg-gradient-to-br from-blue-50 to-indigo-50 text-slate-500">
                                    <div className="absolute -left-2 top-8 h-12 w-12 rounded-full bg-blue-50" />
                                    <div className="absolute -right-3 bottom-5 h-14 w-14 rounded-full bg-indigo-50" />
                                    <Wallet className="relative z-10 h-20 w-20 stroke-[1.3] drop-shadow-sm" />
                                    <span className="absolute right-8 top-2 text-2xl text-violet-300">
                                        ✦
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>
                </aside>
            </div>

            <TransactionHistory
                key={historyRefreshKey}
                selectionType={viewMode === "user-wise" ? "USER" : "EVENT"}
                selectedId={selectedEntityId}
                users={allUsers}
                onRefresh={refetchAllocations}
            />

            {/* Modals */}
            <FundAllocationModal
                isOpen={allocModalOpen}
                onClose={() => {
                    setAllocModalOpen(false);
                    setAllocIsUserWise(false);
                }}
                onSave={handleTransactionSaved}
                eventID={selectedEventId}
                eventName={selectedEventName}
                users={allUsers}
                editing={null}
                eventWise={viewMode === "event-wise"}
                userAllocationWithPreselectedEvent={allocIsUserWise}
                assigneeUserId={selectedUserId}
                assigneeUserName={selectedUserName}
            />

            {/* Edit Fund Allocation (event-wise only when an allocation exists) */}
            <FundAllocationModal
                isOpen={editAllocModalOpen}
                onClose={() => setEditAllocModalOpen(false)}
                onSave={handleTransactionSaved}
                eventID={editingAllocation?.eventId ?? selectedEventId}
                eventName={editingAllocation?.eventName ?? selectedEventName}
                users={allUsers}
                editing={editingAllocation}
                eventWise={editingIsEventWise}
            />

            <FundTransferModal
                isOpen={transferModalOpen}
                onClose={() => {
                    setTransferModalOpen(false);
                    setTransferCard(null);
                }}
                onSave={handleTransactionSaved}
                viewMode="user-wise"
                sourceUserId={transferCard?.userId ?? selectedUserId}
                sourceUserName={transferCard?.userName ?? selectedUserName}
                sourceEventId={transferCard?.eventId ?? selectedEventId}
                sourceEventName={transferCard?.eventName ?? selectedEventName}
                users={allUsers}
            />

            <FundSalaryModal
                isOpen={salaryModalOpen}
                onClose={() => {
                    setSalaryModalOpen(false);
                    setSalaryCard(null);
                }}
                onSave={handleTransactionSaved}
                userId={salaryCard?.userId ?? selectedUserId}
                userName={salaryCard?.userName ?? selectedUserName}
                eventId={salaryCard?.eventId ?? selectedEventId}
                eventName={salaryCard?.eventName ?? selectedEventName}
                parentAccountId={salaryCard?.parentAccountId ?? ""}
                users={allUsers}
            />

            <FundReturnModal
                isOpen={returnModalOpen}
                onClose={() => {
                    setReturnModalOpen(false);
                    setReturnCard(null);
                }}
                onSave={handleTransactionSaved}
                userId={returnCard?.userId ?? selectedUserId}
                userName={returnCard?.userName ?? selectedUserName}
                eventId={returnCard?.eventId ?? selectedEventId}
                eventName={returnCard?.eventName ?? selectedEventName}
                users={allUsers}
                events={allEvents}
            />

            <ConfirmationModal
                open={deleteConfirmOpen}
                onClose={() => {
                    setDeleteConfirmOpen(false);
                    setDeletingAllocationId(null);
                    setDeletingName("");
                }}
                onConfirm={handleDeleteConfirm}
                title="Delete Fund Allocation"
                description={deleteTargetDescription}
                confirmText="Delete"
                cancelText="Cancel"
                variant="destructive"
                isLoading={deleting}
            />
        </div>
    );
}
