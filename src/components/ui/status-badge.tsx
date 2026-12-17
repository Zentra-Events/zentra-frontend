"use client";

import { ChevronDownIcon } from "@/components/ui/icons";
import { Badge } from "@/components/ui/badge";
import { MenuList } from "@/components/ui/menu-list";
import type { MenuItem } from "@/types";

type StatusBadgeVariant = "default" | "success" | "warning" | "danger" | "info";

interface StatusBadgeOption<TValue extends string> {
    value: TValue;
    label: string;
}

interface StatusBadgeProps<TValue extends string> {
    /** Current value. */
    value: TValue | string | null | undefined;
    /** Available options with their display labels. Caller supplies these so labels/mappings are not duplicated. */
    options: StatusBadgeOption<TValue>[];
    /** Optional resolver for the badge variant per value. */
    getVariant?: (value: TValue) => StatusBadgeVariant;
    /** When provided, the badge opens a dropdown menu to change the value. */
    onChange?: (value: TValue) => void;
    /** Disables the dropdown editor while a request is in flight. */
    disabled?: boolean;
    className?: string;
}

/**
 * Generic status badge. Displays a non-editable badge by default. When `onChange`
 * is provided and not disabled, the badge opens a dropdown menu (styled like a
 * badge with a chevron indicator) allowing the value to be changed. Callers own
 * the options, labels, and color mapping so there are no duplicate definitions.
 */
export function StatusBadge<TValue extends string>({
    value,
    options,
    getVariant,
    onChange,
    disabled = false,
    className,
}: StatusBadgeProps<TValue>) {
    const currentOption = options.find(o => o.value === value);
    const currentValue = (currentOption?.value ?? value) as TValue | string;
    const currentLabel = currentOption?.label ?? String(value ?? "");
    const variant =
        getVariant && currentOption
            ? getVariant(currentOption.value)
            : ("default" as StatusBadgeVariant);

    if (!onChange || disabled) {
        return (
            <Badge variant={variant} className={className}>
                {currentLabel}
            </Badge>
        );
    }

    const items: MenuItem[] = options.map(option => ({
        key: option.value,
        label: option.label,
        onClick: () => onChange(option.value),
        className: option.value === currentValue ? "font-medium text-primary" : undefined,
    }));

    return (
        <MenuList
            align="start"
            items={items}
            trigger={
                <span
                    className="hover:cursor-pointer inline-flex items-center gap-1"
                    data-testid="status-badge-edit"
                >
                    <Badge variant={variant} className={className}>
                        {currentLabel}
                    </Badge>
                    <ChevronDownIcon size={12} className="text-muted-foreground" />
                </span>
            }
        />
    );
}
