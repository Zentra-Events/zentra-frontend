"use client";

import React, { createContext, useContext, useCallback, useEffect, useState, type ReactNode } from "react";
import { setSecureItem, getSecureItem, removeSecureItem } from "@/lib/secure-storage";
import { resetUsersCache } from "@/context/users";

export interface TenantState {
    tenantCode: string | null;
    isLoading: boolean;
}

interface TenantContextType extends TenantState {
    setTenant: (code: string) => void;
    clearTenant: () => void;
}

const TenantContext = createContext<TenantContextType | undefined>(undefined);

export const TENANT_STORAGE_KEY = "zentra_tenant";

export function TenantProvider({ children }: { children: ReactNode }) {
    const [tenantCode, setTenantCode] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        let mounted = true;
        const resolveTenant = async () => {
            try {
                const stored = getSecureItem<string>(TENANT_STORAGE_KEY);
                const configured = process.env.NEXT_PUBLIC_TENANT_CODE ?? null;
                const code = stored ?? configured;
                if (mounted) {
                    setTenantCode(code);
                    // Persist the configured default so the X-Tenant-ID header is
                    // available on every request even before an explicit login.
                    if (code && !stored) {
                        setSecureItem(TENANT_STORAGE_KEY, code);
                    }
                }
            } catch {
                if (mounted) {
                    setTenantCode(process.env.NEXT_PUBLIC_TENANT_CODE ?? null);
                }
            } finally {
                if (mounted) setIsLoading(false);
            }
        };
        resolveTenant();
        return () => {
            mounted = false;
        };
    }, []);

    const setTenant = useCallback((code: string) => {
        setTenantCode(code);
        setSecureItem(TENANT_STORAGE_KEY, code);
        resetUsersCache();
    }, []);

    const clearTenant = useCallback(() => {
        setTenantCode(null);
        removeSecureItem(TENANT_STORAGE_KEY);
        resetUsersCache();
    }, []);

    const value: TenantContextType = {
        tenantCode,
        isLoading,
        setTenant,
        clearTenant,
    };

    return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>;
}

export function useTenant() {
    const context = useContext(TenantContext);
    if (context === undefined) {
        throw new Error("useTenant must be used within a TenantProvider");
    }
    return context;
}
