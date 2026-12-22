"use client";

import { useCallback } from "react";
import { toast } from "sonner";
import { CopyIcon } from "./icons";

interface CopyButtonProps {
    text: string | number;
    label?: string;
    className?: string;
    iconSize?: number;
}

export function CopyButton({ text, label, className, iconSize = 14 }: CopyButtonProps) {
    const handleCopy = useCallback(async () => {
        try {
            await navigator.clipboard.writeText(String(text));
            toast.success(label ? `${label} copied` : "Copied to clipboard");
        } catch {
            toast.error("Failed to copy");
        }
    }, [text, label]);

    return (
        <button
            onClick={handleCopy}
            className={`inline-flex items-center justify-center rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground hover:bg-muted cursor-pointer ${className ?? ""}`}
            aria-label={`Copy ${label || "value"}`}
        >
            <CopyIcon size={iconSize} />
        </button>
    );
}
