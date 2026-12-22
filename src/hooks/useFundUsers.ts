"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/api/api-client";
import { API_ENDPOINTS } from "@/lib/api/endpoint";
import type { User } from "@/types/user";

interface UseFundUsersOptions {
    pageSize?: number;
    enabled?: boolean;
}

interface UseFundUsersReturn {
    users: User[];
    loading: boolean;
    error: string | null;
    search: string;
    setSearch: (value: string) => void;
    hasMore: boolean;
    loadMore: () => void;
    reset: () => void;
    refetch: () => Promise<void>;
}

/**
 * Search users for fund allocation selection.
 * Uses backend search with pagination (zero-based).
 */
export function useFundUsers({
    pageSize = 10,
    enabled = true,
}: UseFundUsersOptions = {}): UseFundUsersReturn {
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(0);
    const [users, setUsers] = useState<User[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [total, setTotal] = useState<number | undefined>(undefined);
    const [lastPageSize, setLastPageSize] = useState(0);

    const abortRef = useRef<AbortController | null>(null);
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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

    const fetchUsers = useCallback(
        async (nextSearch: string, nextPage: number, append: boolean) => {
            cancel();
            const controller = new AbortController();
            abortRef.current = controller;

            setLoading(true);
            setError(null);

            try {
                const url = new URL(API_ENDPOINTS.users, window.location.origin);
                url.searchParams.set("page", String(nextPage));
                url.searchParams.set("size", String(pageSize));
                url.searchParams.set("search", nextSearch);

                const res = await apiRequest(url.toString(), {
                    signal: controller.signal,
                });
                if (controller.signal.aborted) return;
                if (!mountedRef.current) return;
                if (!res.ok) {
                    throw new Error(`Failed to search users: ${res.statusText}`);
                }

                const data = (await res.json()) as { content?: User[]; totalElements?: number } | User[];
                const items = Array.isArray(data) ? data : (data.content ?? []);
                const totalElements = Array.isArray(data) ? undefined : data.totalElements;

                setUsers(prev => (append ? [...prev, ...items] : items));
                if (totalElements !== undefined) setTotal(totalElements);
                setLastPageSize(items.length);
                setPage(append ? nextPage : 0);
                setLoading(false);
            } catch (err) {
                if (controller.signal.aborted || !mountedRef.current) return;
                setLoading(false);
                setLastPageSize(0);
                setError(err instanceof Error ? err.message : "Search failed");
            }
        },
        [pageSize, cancel]
    );

    useEffect(() => {
        if (!enabled) return;
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => {
            fetchUsers(search, 0, false);
        }, 150);
        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
        };
    }, [search, enabled, fetchUsers]);

    const hasMore =
        total !== undefined
            ? users.length < total
            : lastPageSize === pageSize && lastPageSize > 0;

    const loadMore = useCallback(() => {
        if (loading || !hasMore) return;
        fetchUsers(search, page + 1, true);
    }, [search, page, loading, hasMore, fetchUsers]);

    const reset = useCallback(() => {
        cancel();
        setSearch("");
        setPage(0);
        setUsers([]);
        setTotal(undefined);
        setLastPageSize(0);
        setError(null);
        setLoading(false);
    }, [cancel]);

    const refetch = useCallback(async (): Promise<void> => {
        await fetchUsers(search, 0, false);
    }, [search, fetchUsers]);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            cancel();
        };
    }, [cancel]);

    return {
        users,
        loading,
        error,
        search,
        setSearch,
        hasMore,
        loadMore,
        reset,
        refetch,
    };
}
