"use client";

import { useEffect, useMemo, useState } from "react";
import { Field, type FieldProps } from "formik";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils/cn";
import { fetchFundAllocationDropdownOptions } from "@/lib/api/fund-allocation";
import type { FundAllocationDropdownOption } from "@/types/fund-allocation";

interface EventDropdownProps {
    name: string;
    label?: React.ReactNode;
    placeholder?: string;
    isDisabled?: boolean;
    isClearable?: boolean;
    error?: string;
    wrapperClassName?: string;
    selectClassName?: string;
    id?: string;
    /** Option value to exclude from the list (e.g. source event when picking a destination event). */
    excludeValue?: string;
    /** Called with the selected option (or null when cleared) so consumers can keep derived fields in sync. */
    onSelect?: (option: FundAllocationDropdownOption | null) => void;
}

/**
 * Reusable event dropdown backed by the same `/fund-allocations?accountType=EVENT`
 * dropdown API used by the fund transfer modal. Manages its own fetch/loading
 * state and integrates with Formik via `Field`.
 */
export function EventDropdown({
    name,
    label,
    placeholder = "Select event",
    isDisabled = false,
    isClearable = true,
    error,
    wrapperClassName,
    selectClassName,
    id,
    excludeValue,
    onSelect,
}: EventDropdownProps) {
    const [options, setOptions] = useState<FundAllocationDropdownOption[]>([]);
    const [loading, setLoading] = useState(false);
    const [fetchError, setFetchError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            setLoading(true);
            setFetchError(null);
            try {
                const opts = await fetchFundAllocationDropdownOptions("EVENT");
                if (!cancelled) setOptions(opts);
            } catch (err) {
                if (!cancelled)
                    setFetchError(
                        err instanceof Error ? err.message : "Failed to load events.",
                    );
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        load();
        return () => {
            cancelled = true;
        };
    }, []);

    const filteredOptions = useMemo(
        () =>
            excludeValue
                ? options.filter(opt => opt.value !== excludeValue)
                : options,
        [options, excludeValue],
    );

    const selectId = id ?? name;

    return (
        <div className={cn("grid gap-2", wrapperClassName)}>
            <Field name={name}>
                {({ field, meta }: FieldProps<string>) => {
                    const selectedOption = filteredOptions.find(opt => opt.value === field.value);
                    const showError = !!meta.touched && !!meta.error;

                    return (
                        <Select
                            label={label}
                            id={selectId}
                            value={selectedOption || null}
                            onChange={selected => {
                                const option =
                                    selected && !Array.isArray(selected)
                                        ? (selected as FundAllocationDropdownOption)
                                        : null;
                                const value = option ? option.value : "";
                                field.onChange({ target: { name, value } });
                                onSelect?.(option);
                            }}
                            className={selectClassName}
                            options={filteredOptions}
                            placeholder={loading ? "Loading events..." : placeholder}
                            isDisabled={isDisabled || loading}
                            isClearable={isClearable}
                            error={showError ? meta.error : fetchError ?? error ?? undefined}
                            aria-invalid={showError || !!fetchError}
                        />
                    );
                }}
            </Field>
        </div>
    );
}
