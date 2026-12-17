"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/api/api-client";
import { API_ENDPOINTS } from "@/lib/api/endpoint";
import { toList } from "@/lib/utils";
import type { FundTransaction } from "@/types/fund-allocation";
import type { TransactionFilters } from "@/types/fund-allocation";

interface UseFundTransactionsOptions {
    pageSize?: number;
    enabled?: boolean;
}

interface UseFundTransactionsReturn {
    transactions: FundTransaction[];
    loading: boolean;
    error: string | null;
    total: number;
    filters: TransactionFilters;
    setFilters: (updates: Partial<TransactionFilters>) => void;
    refetch: () => Promise<void>;
    reset: () => void;
}

/**
 * Fetch fund transactions with server-side filtering and pagination.
 */
export function useFundTransactions({
    pageSize = 10,
    enabled = true,
}: UseFundTransactionsOptions = {}): UseFundTransactionsReturn {
    const [filters, setFilters] = useState<TransactionFilters>({
        search: "",
        type: "",
        status: "",
        dateFrom: null,
        dateTo: null,
        sortBy: "date",
        sortOrder: "desc",
        page: 0,
        pageSize,
    });
    const [transactions, setTransactions] = useState<FundTransaction[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [total, setTotal] = useState(0);

    const abortRef = useRef<AbortController | null>(null);
    const mountedRef = useRef(true);

    const cancel = useCallback(() => {
        if (abortRef.current) {
            try {
                abortRef.current.abort();
            } catch {
                // Abort on an already-settled controller is harmless.
            }
            abortRef.current = null;
        }
    }, []);

    const refetch = useCallback(async () => {
        cancel();
        const controller = new AbortController();
        abortRef.current = controller;

        setLoading(true);
        setError(null);

        try {
            const res = await apiRequest(
                API_ENDPOINTS.fundAllocations.transactions,
                {
                    signal: controller.signal,
                }
            );
            if (controller.signal.aborted) return;
            if (!mountedRef.current) return;
            if (!res.ok) {
                throw new Error(`Failed to fetch transactions: ${res.statusText}`);
            }

            const data = await res.json();
            const list = toList<FundTransaction>(data);
            setTransactions(list);
            setTotal(list.length);
            setLoading(false);
        } catch (err) {
            if (controller.signal.aborted || !mountedRef.current) return;
            setLoading(false);
            setError(err instanceof Error ? err.message : "Failed to load transactions");
        }
    }, [cancel]);

    useEffect(() => {
        if (enabled) {
            void refetch();
        }
    }, [refetch, enabled]);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            cancel();
        };
    }, [cancel]);

    const setFiltersBatch = useCallback((updates: Partial<TransactionFilters>) => {
        setFilters(prev => ({ ...prev, ...updates }));
    }, []);

    const reset = useCallback(() => {
        setFilters({
            search: "",
            type: "",
            status: "",
            dateFrom: null,
            dateTo: null,
            sortBy: "date",
            sortOrder: "desc",
            page: 0,
            pageSize,
        });
    }, [pageSize]);

    return {
        transactions,
        loading,
        error,
        total,
        filters,
        setFilters: setFiltersBatch,
        refetch,
        reset,
    };
}
