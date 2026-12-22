"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/api/api-client";
import { API_ENDPOINTS } from "@/lib/api/endpoint";
import type { Event } from "@/types/event";
import { toList } from "@/lib/utils";
import { pickFirst } from "@/lib/utils";

interface UseFundEventsOptions {
    pageSize?: number;
    enabled?: boolean;
}

interface UseFundEventsReturn {
    events: Event[];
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
 * Search events for fund allocation selection.
 * Fetches events from the backend and filters client-side by name.
 */
export function useFundEvents({
    pageSize = 10,
    enabled = true,
}: UseFundEventsOptions = {}): UseFundEventsReturn {
    const [search, setSearch] = useState("");
    const [events, setEvents] = useState<Event[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [total, setTotal] = useState<number | undefined>(undefined);
    const [lastPageSize, setLastPageSize] = useState(0);
    const [page, setPage] = useState(0);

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

    const fetchEvents = useCallback(
        async (nextSearch: string, nextPage: number, append: boolean) => {
            cancel();
            const controller = new AbortController();
            abortRef.current = controller;

            setLoading(true);
            setError(null);

            try {
                const url = new URL(API_ENDPOINTS.events.list, window.location.origin);
                url.searchParams.set("page", String(nextPage));
                url.searchParams.set("size", String(pageSize));
                if (nextSearch) url.searchParams.set("search", nextSearch);

                const res = await apiRequest(url.toString(), {
                    signal: controller.signal,
                });
                if (controller.signal.aborted) return;
                if (!mountedRef.current) return;
                if (!res.ok) {
                    throw new Error(`Failed to fetch events: ${res.statusText}`);
                }

                const data = await res.json();
                const list = toList<Event>(data, ["events"]);
                const enriched = list.map(event => {
                    const id = pickFirst<string>(event, ["eventID", "id"]);
                    const title =
                        pickFirst<string>(event, ["title", "eventName", "name"]) ??
                        (id ? String(id) : "");
                    return { ...event, id, title };
                });

                const q = nextSearch.toLowerCase();
                const filtered = enriched.filter(
                    e => !q || String(e.title || "").toLowerCase().includes(q)
                );

                setEvents(prev => (append ? [...prev, ...filtered] : filtered));
                setTotal(filtered.length);
                setLastPageSize(filtered.length);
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
            fetchEvents(search, 0, false);
        }, 150);
        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
        };
    }, [search, enabled, fetchEvents]);

    const hasMore =
        total !== undefined
            ? events.length < total
            : lastPageSize === pageSize && lastPageSize > 0;

    const loadMore = useCallback(() => {
        if (loading || !hasMore) return;
        fetchEvents(search, page + 1, true);
    }, [search, page, loading, hasMore, fetchEvents]);

    const reset = useCallback(() => {
        cancel();
        setSearch("");
        setPage(0);
        setEvents([]);
        setTotal(undefined);
        setLastPageSize(0);
        setError(null);
        setLoading(false);
    }, [cancel]);

    const refetch = useCallback(async (): Promise<void> => {
        await fetchEvents(search, 0, false);
    }, [search, fetchEvents]);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            cancel();
        };
    }, [cancel]);

    return {
        events,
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
