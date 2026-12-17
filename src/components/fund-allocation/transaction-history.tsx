"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useState } from "react";
import {
    ArrowDown,
    ArrowUp,
    ChevronLeft,
    ChevronRight,
    Receipt,
    RefreshCw,
    Search,
} from "lucide-react";
import { apiRequest } from "@/lib/api/api-client";
import { API_ENDPOINTS } from "@/lib/api/endpoint";
import { buildQueryUrl } from "@/lib/api/query-params";
import { Button } from "@/components/ui/button";
import { MoreVerticalIcon, PencilIcon, TrashIcon } from "@/components/ui/icons";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Loading } from "@/components/ui/loading";
import { Select } from "@/components/ui/select";
import type { SelectOption } from "@/components/ui/select-option";
import { useAuth } from "@/context/auth";
import { toast } from "sonner";
import { formatCurrency } from "@/lib/utils";
import { formatShortDate } from "@/lib/utils/date";
import type { User } from "@/types/user";
import type { BackendTransaction, FundAllocationDropdownOption } from "@/types/fund-allocation";
import { StatusBadge } from "@/components/ui/status-badge";
import { UserSelectDropdown } from "@/components/user-select-dropdown";
import { ConfirmationModal } from "@/components/shared/confirmation-modal";
import { MenuList } from "@/components/ui/menu-list";
import { TransactionModal } from "./transaction-modal";
import { deleteTransaction } from "@/lib/api/transaction";
import {
    ALL_TRANSACTION_STATUSES,
    getStatusBadgeVariant,
    getTransactionStatusLabel,
    getTransactionTypeStyle,
    getTransactionTypeLabel,
    isCreditTransactionType,
    isDebitTransactionType,
    TRANSACTION_TYPE_LABELS,
} from "@/lib/utils/transactions";
import type { BackendTransactionStatus, BackendTransactionType } from "@/lib/utils/transactions";
import { useServerPagination } from "@/hooks/useServerPagination";
import { DEFAULT_PAGE_SIZE } from "@/constants";

type SelectionType = "USER" | "EVENT";

interface TransactionHistoryProps {
    /** Fund Allocation page context: "USER" or "EVENT". Optional for standalone usage. */
    selectionType?: SelectionType;
    /** Fund Allocation page context: the selected user/event id. Optional for standalone usage. */
    selectedId?: string;
    users: User[];
    onRefresh?: () => void;
    /** Standalone event filter (dedicated transaction history page). */
    eventIdFilter?: string;
    /** Standalone user filter (dedicated transaction history page). */
    userIdFilter?: string;
    /** Callback when the user selection changes (dedicated page). */
    onUserIdChange?: (id: string) => void;
    /** Callback when the event selection changes (dedicated page). */
    onEventIdChange?: (id: string) => void;
    /** Event dropdown options (dedicated page). */
    eventOptions?: FundAllocationDropdownOption[];
    /** Renders the compact standalone header (user + event filters, reset button, no title). */
    standalone?: boolean;
    /** Whether the current user may create/update/delete transactions (SUPER_ADMIN only). */
    canManage?: boolean;
    /** Default page size; defaults to 10 for standalone (Transaction History page) and 5 otherwise (Fund Allocation page). */
    defaultPageSize?: number;
}

/** Imperative handle exposed to the dedicated page via ref. */
export interface TransactionHistoryHandle {
    openAdd: () => void;
    openEdit: (tx: BackendTransaction) => void;
    openDelete: (tx: BackendTransaction) => void;
}

const SORT_BY = "createdDate";
const DIRECTION = "desc";

/** Transaction types whose status may be edited from the history table. */
const EDITABLE_TRANSACTION_TYPES: BackendTransactionType[] = ["RETURN_REQUEST"];

const PAGE_SIZE_OPTIONS: SelectOption[] = [
    { label: "5", value: "5" },
    { label: "10", value: "10" },
    { label: "25", value: "25" },
    { label: "50", value: "50" },
];

function getPageNumbers(currentPage: number, totalPages: number): (number | "...")[] {
    if (totalPages <= 7) {
        return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    if (currentPage <= 3) {
        return [1, 2, 3, "...", totalPages];
    }
    if (currentPage >= totalPages - 2) {
        return [1, "...", totalPages - 2, totalPages - 1, totalPages];
    }
    return [1, "...", currentPage, "...", totalPages];
}

const TransactionHistory = forwardRef<TransactionHistoryHandle, TransactionHistoryProps>(
    (
        {
            selectionType = "USER",
            selectedId = "",
            users,
            onRefresh,
            eventIdFilter = "",
            userIdFilter = "",
            onUserIdChange,
            onEventIdChange,
            eventOptions = [],
            standalone = false,
            canManage = false,
            defaultPageSize = standalone ? DEFAULT_PAGE_SIZE : 5,
        }: TransactionHistoryProps,
        ref,
    ) => {
        const userById = useMemo(() => new Map(users.map(u => [u.id, u.name])), [users]);
        const userNameToId = useMemo(() => new Map(users.map(u => [u.name, u.id])), [users]);
        const userName = useMemo(
            () => (userIdFilter ? (userById.get(userIdFilter) ?? "") : ""),
            [userIdFilter, userById],
        );
        const selectedEventOption = useMemo(
            () =>
                eventOptions.find(o => o.value === eventIdFilter) ??
                (standalone && !eventIdFilter ? { label: "All Events", value: "" } : null),
            [eventIdFilter, eventOptions],
        );

        const [typeFilter, setTypeFilter] = useState("");
        const [statusFilter, setStatusFilter] = useState("");
        const filterSignature = useMemo(
            () =>
                JSON.stringify({
                    type: typeFilter,
                    status: statusFilter,
                    eventId: eventIdFilter,
                    userId: userIdFilter,
                }),
            [typeFilter, statusFilter, eventIdFilter, userIdFilter],
        );

        const hasScope = Boolean(selectedId || eventIdFilter || userIdFilter);

        const {
            items: transactions,
            total,
            totalPages,
            currentPage,
            pageSize,
            search,
            setSearch,
            loading,
            error,
            refetch,
            reset,
            setPage,
            setPageSize,
        } = useServerPagination<BackendTransaction>({
            pageSize: defaultPageSize,
            filterSignature,
            enabled: standalone || hasScope,
            fetchPage: async ({ search: q, page, pageSize: size }) => {
                const params: Record<string, string | number | undefined> = {
                    sortBy: SORT_BY,
                    direction: DIRECTION,
                    page: page - 1,
                    size,
                };
                // Fund Allocation page context: scope by the selected user/event.
                if (selectedId) {
                    if (selectionType === "USER") {
                        params.toUserId = selectedId;
                        params.fromUserId = selectedId;
                    }
                    if (selectionType === "EVENT") {
                        params.toEventId = selectedId;
                        params.fromEventId = selectedId;
                    }
                }
                // Standalone filters (dedicated transaction history page).
                if (eventIdFilter) {
                    params.eventId = eventIdFilter;
                }
                if (standalone && userIdFilter) {
                    params.toUserId = userIdFilter;
                    params.fromUserId = userIdFilter;
                }
                if (typeFilter) {
                    params.transactionType = typeFilter;
                }
                if (statusFilter) {
                    params.transactionStatus = statusFilter;
                }
                if (q) {
                    params.description = q;
                }
                const url = buildQueryUrl(API_ENDPOINTS.transactions, params);
                const res = await apiRequest(url);
                if (!res.ok) {
                    throw new Error(`Could not load transactions (${res.status})`);
                }
                const body = (await res.json()) as
                    | { content?: BackendTransaction[] | null; totalElements?: number }
                    | BackendTransaction[]
                    | null;
                const content = Array.isArray(body) ? body : (body?.content ?? []);
                const totalElements = Array.isArray(body)
                    ? content.length
                    : (body?.totalElements ?? 0);
                return { items: content, total: totalElements };
            },
        });

        // Reset filters and pagination to the first page whenever the account
        // context (user-wise / event-wise entity) changes.
        useEffect(() => {
            setTypeFilter("");
            setStatusFilter("");
            setSearch("");
            refetch();
        }, [selectionType, selectedId, setSearch, refetch]);

        const hasAnyFilter = useMemo(
            () => Boolean(search || userIdFilter || eventIdFilter || typeFilter || statusFilter),
            [search, userIdFilter, eventIdFilter, typeFilter, statusFilter],
        );

        const showActions = useMemo(() => standalone && canManage, [standalone, canManage]);

        // Clears every filter (search, user, event, type, status) and resets
        // pagination to the first page. `reset()` clears the internal search
        // state immediately; the resulting filter-signature change triggers a
        // refetch on page 1 via useServerPagination.
        const handleReset = useCallback(() => {
            reset();
            setTypeFilter("");
            setStatusFilter("");
            onUserIdChange?.("");
            onEventIdChange?.("");
        }, [reset, setTypeFilter, setStatusFilter, onUserIdChange, onEventIdChange]);

        const resolveUserName = (id?: string | null) => (id ? (userById.get(id) ?? id) : null);

        const resolveDescription = (description?: string | null) => {
            if (!description) return description;
            let resolved = description;
            userById.forEach((name, id) => {
                resolved = resolved.replaceAll(id, name);
            });
            return resolved;
        };

        const { user } = useAuth();

        const [confirmOpen, setConfirmOpen] = useState(false);
        const [confirmTx, setConfirmTx] = useState<BackendTransaction | null>(null);
        const [confirmNewStatus, setConfirmNewStatus] = useState<BackendTransactionStatus | null>(
            null,
        );
        const [submittingTxId, setSubmittingTxId] = useState<string | null>(null);
        // Locally applied status overrides so the updated row reflects immediately
        // without refetching and without stale data overwriting it.
        const [overriddenStatuses, setOverriddenStatuses] = useState<
            Map<string, BackendTransactionStatus>
        >(new Map());

        /* ------------------------------------------------------------------ */
        /*  Add / Edit / Delete modal state                                   */
        /* ------------------------------------------------------------------ */
        const [addOpen, setAddOpen] = useState(false);
        const [editOpen, setEditOpen] = useState(false);
        const [editTx, setEditTx] = useState<BackendTransaction | null>(null);
        const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
        const [deleteTx, setDeleteTx] = useState<BackendTransaction | null>(null);
        const [submittingMutation, setSubmittingMutation] = useState(false);

        // Imperative handle exposed to the dedicated page via ref so the PageHeader
        // "Add Transaction" button can open the add modal without lifting modal state.
        useImperativeHandle(
            ref,
            () => ({
                openAdd: () => {
                    setEditTx(null);
                    setAddOpen(true);
                },
                openEdit: (tx: BackendTransaction) => {
                    setEditTx(tx);
                    setEditOpen(true);
                },
                openDelete: (tx: BackendTransaction) => {
                    setDeleteTx(tx);
                    setDeleteConfirmOpen(true);
                },
            }),
            [],
        );

        const effectiveStatus = useCallback(
            (tx: BackendTransaction): BackendTransactionStatus =>
                (overriddenStatuses.get(tx.id) ??
                    tx.transactionStatus ??
                    "PENDING") as BackendTransactionStatus,
            [overriddenStatuses],
        );

        const isStatusEditable = useCallback(
            (tx: BackendTransaction): boolean =>
                EDITABLE_TRANSACTION_TYPES.includes(tx.transactionType as BackendTransactionType) &&
                effectiveStatus(tx) === "PENDING",
            [effectiveStatus],
        );

        interface TransactionStatusUpdateRequest {
            transactionId: string;
            status: BackendTransactionStatus;
            currentUserId?: string;
        }

        const handleStatusSelect = useCallback(
            (tx: BackendTransaction, newStatus: BackendTransactionStatus) => {
                if (newStatus === effectiveStatus(tx)) return;
                setConfirmTx(tx);
                setConfirmNewStatus(newStatus);
                setConfirmOpen(true);
            },
            [effectiveStatus],
        );

        const handleConfirm = useCallback(async () => {
            if (!confirmTx || !confirmNewStatus) return;
            // Prevent multiple submissions while a request for this transaction is in progress.
            if (submittingTxId === confirmTx.id) return;
            setSubmittingTxId(confirmTx.id);
            try {
                const body: TransactionStatusUpdateRequest = {
                    transactionId: confirmTx.id,
                    status: confirmNewStatus,
                };
                // currentUserId is required when completing a RETURN_REQUEST.
                if (
                    confirmTx.transactionType === "RETURN_REQUEST" &&
                    confirmNewStatus === "COMPLETED"
                ) {
                    body.currentUserId = user?.id ?? "";
                }
                const res = await apiRequest(API_ENDPOINTS.transactions, {
                    method: "POST",
                    body: JSON.stringify(body),
                });
                if (!res.ok) {
                    const text = await res.text().catch(() => "");
                    throw new Error(text || `Failed to update status (${res.status})`);
                }
                const updated = (await res.json()) as BackendTransaction;
                setOverriddenStatuses(prev => {
                    const next = new Map(prev);
                    next.set(
                        confirmTx.id,
                        (updated?.transactionStatus ??
                            confirmNewStatus) as BackendTransactionStatus,
                    );
                    return next;
                });
                toast.success(
                    `Transaction status updated to ${getTransactionStatusLabel(confirmNewStatus)}`,
                );
                onRefresh?.();
            } catch (err) {
                const message =
                    err instanceof Error ? err.message : "Failed to update transaction status.";
                toast.error(message);
            } finally {
                setSubmittingTxId(null);
                setConfirmOpen(false);
                setConfirmTx(null);
                setConfirmNewStatus(null);
            }
        }, [confirmTx, confirmNewStatus, user, onRefresh]);

        /* ------------------------------------------------------------------ */
        /*  Add / Edit / Delete handlers                                      */
        /* ------------------------------------------------------------------ */

        const handleEditOpen = useCallback((tx: BackendTransaction) => {
            setEditTx(tx);
            setEditOpen(true);
        }, []);

        const handleDeleteOpen = useCallback((tx: BackendTransaction) => {
            setDeleteTx(tx);
            setDeleteConfirmOpen(true);
        }, []);

        const handleAddSave = useCallback(async () => {
            refetch();
            setAddOpen(false);
        }, [refetch]);

        const handleEditSave = useCallback(async () => {
            refetch();
            setEditOpen(false);
            setEditTx(null);
        }, [refetch]);

        const handleDeleteConfirm = useCallback(async () => {
            if (!deleteTx) return;
            setSubmittingMutation(true);
            try {
                await deleteTransaction(deleteTx.id);
                toast.success("Transaction deleted successfully.");
                refetch();
            } catch (err) {
                const message =
                    err instanceof Error ? err.message : "Failed to delete transaction.";
                toast.error(message);
            } finally {
                setSubmittingMutation(false);
                setDeleteConfirmOpen(false);
                setDeleteTx(null);
            }
        }, [deleteTx, refetch]);

        const typeOptions = useMemo<SelectOption[]>(() => {
            return [
                { label: "All Transaction Types", value: "" },
                ...Object.entries(TRANSACTION_TYPE_LABELS).map(([value, label]) => ({
                    label,
                    value,
                })),
            ];
        }, []);

        const statusOptions = useMemo<SelectOption[]>(
            () => [
                { label: "All Statuses", value: "" },
                { label: "Pending", value: "PENDING" },
                { label: "Completed", value: "COMPLETED" },
                { label: "Rejected", value: "REJECTED" },
                { label: "Cancelled", value: "CANCELLED" },
                { label: "Reversed", value: "REVERSED" },
            ],
            [],
        );

        const statusBadgeOptions = useMemo<{ value: BackendTransactionStatus; label: string }[]>(
            () =>
                ALL_TRANSACTION_STATUSES.map(status => ({
                    value: status,
                    label: getTransactionStatusLabel(status),
                })),
            [],
        );

        const startItem = (currentPage - 1) * pageSize + 1;
        const endItem = Math.min(currentPage * pageSize, total);
        const canPrev = currentPage > 1;
        const canNext = currentPage < totalPages;
        const pageNumbers = getPageNumbers(currentPage, totalPages);

        return (
            <section className="overflow-hidden rounded-lg border border-border bg-surface">
                <header className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    {!standalone && (
                        <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2">
                                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-50 text-primary">
                                    <Receipt size={15} />
                                </span>
                                <h3 className="text-md font-bold text-foreground">
                                    Transaction History
                                </h3>
                            </div>
                            {/* <p className="text-sm text-muted-foreground">
                            Recent credits and debits for {entityName}.
                        </p> */}
                        </div>
                    )}
                    <div
                        className={
                            standalone
                                ? "grid w-full min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[minmax(0,1.7fr)_minmax(130px,0.85fr)_minmax(145px,1fr)_minmax(190px,1.2fr)_minmax(150px,1fr)_minmax(120px,0.8fr)]"
                                : "flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:gap-4"
                        }
                    >
                        <div
                            className={standalone ? "relative min-w-0" : "relative w-full sm:w-72"}
                        >
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                placeholder="Search transactions..."
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                className="h-10 rounded-md pl-10 text-xs"
                            />
                        </div>
                        {standalone && (
                            <div className={standalone ? "min-w-0" : "flex-1 sm:w-72"}>
                                <UserSelectDropdown
                                    value={userName}
                                    onChange={name =>
                                        onUserIdChange?.(userNameToId.get(name) ?? "")
                                    }
                                    placeholder={standalone ? "All Users" : "Select user"}
                                    emptyOptionLabel={standalone ? "All Users" : undefined}
                                    smallLabel
                                    wrapperClassName="w-full"
                                    isClearable={false}
                                />
                            </div>
                        )}
                        {standalone && (
                            <div className={standalone ? "min-w-0" : "flex-1 sm:w-72"}>
                                <Select
                                    options={
                                        standalone
                                            ? [{ label: "All Events", value: "" }, ...eventOptions]
                                            : eventOptions
                                    }
                                    value={selectedEventOption ?? null}
                                    onChange={option =>
                                        onEventIdChange?.(option?.value ? String(option.value) : "")
                                    }
                                    placeholder={standalone ? "All Events" : "Select event"}
                                    isClearable={false}
                                    smallLabel
                                    className="w-full h-10"
                                />
                            </div>
                        )}
                        <Select
                            options={typeOptions}
                            value={typeOptions.find(o => o.value === typeFilter) || null}
                            onChange={option => setTypeFilter(option?.value || "")}
                            placeholder="All Transaction Types"
                            isClearable={false}
                            className={standalone ? "h-10 min-w-0 xl:min-w-[190px]" : "h-10"}
                            smallLabel
                        />
                        <Select
                            options={statusOptions}
                            value={statusOptions.find(o => o.value === statusFilter) || null}
                            onChange={option => setStatusFilter(option?.value || "")}
                            placeholder="All Statuses"
                            isClearable={false}
                            className={standalone ? "h-10 min-w-0" : "h-10"}
                            smallLabel
                        />
                        {standalone ? (
                            <Button
                                variant="outline"
                                size="md"
                                onClick={handleReset}
                                className="w-full"
                                disabled={loading || !hasAnyFilter}
                            >
                                Reset
                            </Button>
                        ) : (
                            <Button
                                variant="outline"
                                size="md"
                                icon={<RefreshCw size={14} />}
                                aria-label="Refresh"
                                onClick={refetch}
                                disabled={loading || !hasScope}
                            />
                        )}
                    </div>
                </header>

                {!standalone && !hasScope ? (
                    <p className="p-6 text-sm text-muted-foreground">
                        Select a {selectionType.toLowerCase()} to view transactions.
                    </p>
                ) : loading ? (
                    <div
                        className="p-6 flex items-center justify-center gap-2 text-sm text-muted-foreground"
                        role="status"
                    >
                        <Loading className="h-5 w-5" /> Loading transactions…
                    </div>
                ) : error ? (
                    <div
                        className="p-6 flex flex-col items-center gap-2 text-center text-error"
                        role="alert"
                    >
                        <p>{error}</p>
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={refetch}
                            icon={<RefreshCw size={14} />}
                        >
                            Try Again
                        </Button>
                    </div>
                ) : transactions.length === 0 ? (
                    <div className="p-6 flex flex-col items-center gap-3 text-center text-muted-foreground">
                        <p>No transactions found.</p>
                    </div>
                ) : (
                    <ul className="divide-y divide-border">
                        {transactions.map(tx => {
                            const isCredit = isCreditTransactionType(tx.transactionType);
                            const isDebit = isDebitTransactionType(tx.transactionType);
                            const typeStyle = getTransactionTypeStyle(tx.transactionType);
                            const status = effectiveStatus(tx);
                            const statusVariant = getStatusBadgeVariant(status);
                            const amount = tx.amount ?? 0;
                            const hasAmount = amount !== 0;
                            const sign = isCredit ? "+" : isDebit ? "-" : "";
                            const fromUserName = resolveUserName(tx.fromUserId);
                            const toUserName = resolveUserName(tx.toUserId);
                            const counterparty = toUserName
                                ? `To: ${toUserName}`
                                : fromUserName
                                  ? `From: ${fromUserName}`
                                  : null;
                            const paymentMode = tx.paymentMode?.replaceAll("_", " ");
                            const date = tx.transactionDate
                                ? formatShortDate(tx.transactionDate)
                                : "";
                            const Icon = isCredit ? ArrowDown : isDebit ? ArrowUp : ArrowDown;
                            const iconRotation = isCredit
                                ? "rotate-45"
                                : isDebit
                                  ? "rotate-45"
                                  : "";
                            return (
                                <li
                                    key={tx.id}
                                    className={`grid gap-3 px-5 py-4 sm:items-center ${showActions ? "sm:grid-cols-[1fr_auto_auto_auto]" : "sm:grid-cols-[1fr_auto_auto]"}`}
                                >
                                    <div className="flex min-w-0 items-center gap-3">
                                        <div
                                            className={`shrink-0 h-10 w-10 flex items-center justify-center rounded-full ${typeStyle.iconClass}`}
                                        >
                                            <Icon size={16} className={iconRotation} />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-foreground text-sm">
                                                {resolveDescription(tx.description) ||
                                                    "No description"}{" "}
                                                {isStatusEditable(tx) && (
                                                    <Badge
                                                        variant="warning"
                                                        className="ml-2 whitespace-nowrap"
                                                    >
                                                        Action Required
                                                    </Badge>
                                                )}
                                            </p>

                                            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                                <Badge
                                                    variant={typeStyle.variant}
                                                    className="whitespace-nowrap"
                                                >
                                                    {getTransactionTypeLabel(tx.transactionType)}
                                                </Badge>
                                                <span>{date}</span>
                                                {paymentMode && (
                                                    <span className="mx-0.5">· {paymentMode}</span>
                                                )}
                                                {counterparty && (
                                                    <span className="mx-0.5">· {counterparty}</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="min-w-[110px] ">
                                        {isStatusEditable(tx) &&
                                        (user?.role === "admin" || user?.role === "super_admin") ? (
                                            <div className="border border-solid border-border border-[1.5px] hover:border-primary-hover pl-2 pr-1 pb-[6px] pt-1 rounded-[6px]">
                                                <StatusBadge
                                                    value={status}
                                                    options={statusBadgeOptions}
                                                    getVariant={getStatusBadgeVariant}
                                                    onChange={newStatus =>
                                                        handleStatusSelect(tx, newStatus)
                                                    }
                                                    disabled={submittingTxId === tx.id}
                                                />
                                            </div>
                                        ) : (
                                            <Badge
                                                variant={statusVariant}
                                                className="whitespace-nowrap"
                                            >
                                                {getTransactionStatusLabel(status)}
                                            </Badge>
                                        )}
                                    </div>
                                    <div className="min-w-[130px] text-right">
                                        <p
                                            className={`font-semibold tabular-nums ${typeStyle.amountClass}`}
                                        >
                                            {sign}
                                            {formatCurrency(amount)}
                                        </p>
                                        {hasAmount && (
                                            <p className="text-xs text-muted-foreground">
                                                {isCredit ? "CREDIT" : "DEBIT"}
                                            </p>
                                        )}
                                    </div>
                                    {showActions && (
                                        <div className="min-w-[44px] text-right">
                                            <MenuList
                                                align="end"
                                                trigger={
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        className="h-8 w-8 p-0"
                                                        aria-label="More actions"
                                                    >
                                                        <MoreVerticalIcon size={16} />
                                                    </Button>
                                                }
                                                items={[
                                                    {
                                                        key: "edit",
                                                        label: "Edit",
                                                        icon: <PencilIcon size={16} />,
                                                        onClick: () => handleEditOpen(tx),
                                                    },
                                                    {
                                                        key: "delete",
                                                        label: "Delete",
                                                        icon: <TrashIcon size={16} />,
                                                        onClick: () => handleDeleteOpen(tx),
                                                        className:
                                                            "text-destructive focus:text-destructive",
                                                    },
                                                ]}
                                            />
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}

                {transactions.length > 0 && (
                    <div className="border-t border-border px-5 py-4 sm:px-6">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                            <div className="flex items-center gap-3">
                                <p className="text-sm text-muted-foreground">
                                    Showing{" "}
                                    <span className="font-semibold text-foreground">
                                        {startItem}
                                    </span>{" "}
                                    to{" "}
                                    <span className="font-semibold text-foreground">{endItem}</span>{" "}
                                    of{" "}
                                    <span className="font-semibold text-foreground">{total}</span>{" "}
                                    transactions
                                </p>
                                <div className="flex items-center gap-2">
                                    <span className="text-xs text-muted-foreground">
                                        Rows per page:
                                    </span>
                                    <Select
                                        options={PAGE_SIZE_OPTIONS}
                                        value={
                                            PAGE_SIZE_OPTIONS.find(
                                                o => o.value === String(pageSize),
                                            ) || null
                                        }
                                        onChange={option => {
                                            const value = option?.value;
                                            if (value) {
                                                setPageSize(Number(value));
                                            }
                                        }}
                                        placeholder={String(pageSize)}
                                        isClearable={false}
                                        className="w-[80px] h-10"
                                        smallLabel
                                    />
                                </div>
                            </div>
                            <div className="flex items-center gap-1">
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={!canPrev || (!standalone && !hasScope)}
                                    onClick={() => setPage(currentPage - 1)}
                                    className="h-8 w-8 p-0"
                                >
                                    <ChevronLeft size={14} />
                                </Button>
                                {pageNumbers.map((page, index) =>
                                    page === "..." ? (
                                        <span
                                            key={`ellipsis-${index}`}
                                            className="flex h-8 w-8 items-center justify-center text-sm text-muted-foreground"
                                        >
                                            ...
                                        </span>
                                    ) : (
                                        <Button
                                            key={page}
                                            variant={page === currentPage ? "primary" : "ghost"}
                                            size="sm"
                                            onClick={() => setPage(page as number)}
                                            className="h-8 w-8 p-0"
                                        >
                                            {page}
                                        </Button>
                                    ),
                                )}
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={!canNext || (!standalone && !hasScope)}
                                    onClick={() => setPage(currentPage + 1)}
                                    className="h-8 w-8 p-0"
                                >
                                    <ChevronRight size={14} />
                                </Button>
                            </div>
                        </div>
                    </div>
                )}
                {confirmTx && confirmNewStatus && (
                    <ConfirmationModal
                        open={confirmOpen}
                        onClose={() => {
                            setConfirmOpen(false);
                        }}
                        onConfirm={handleConfirm}
                        title="Confirm Status Change"
                        description={`Transaction ${confirmTx.id} (${getTransactionTypeLabel(
                            confirmTx.transactionType,
                        )})
Current status: ${getTransactionStatusLabel(effectiveStatus(confirmTx))}
New status: ${getTransactionStatusLabel(confirmNewStatus)}

Are you sure you want to change this transaction's status?
This action cannot be undone.`}
                        confirmText="Confirm"
                        cancelText="Cancel"
                        variant="primary"
                        isLoading={submittingTxId === confirmTx.id}
                    />
                )}
                <TransactionModal
                    open={addOpen || editOpen}
                    onClose={() => {
                        setAddOpen(false);
                        setEditOpen(false);
                        setEditTx(null);
                    }}
                    onSave={editTx ? handleEditSave : handleAddSave}
                    transaction={editTx}
                    users={users}
                    eventOptions={eventOptions}
                />
                {deleteTx && (
                    <ConfirmationModal
                        open={deleteConfirmOpen}
                        onClose={() => {
                            setDeleteConfirmOpen(false);
                            setDeleteTx(null);
                        }}
                        onConfirm={handleDeleteConfirm}
                        title="Delete Transaction"
                        description={`Are you sure you want to delete transaction ${deleteTx.id}? This action cannot be undone.`}
                        confirmText="Delete"
                        cancelText="Cancel"
                        variant="destructive"
                        isLoading={submittingMutation}
                    />
                )}
            </section>
        );
    },
);

export { TransactionHistory };
