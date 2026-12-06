"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { FileText, Loader2, Pencil, RefreshCw, Trash } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal, ModalBody, ModalFooter } from "@/components/ui/modal";
import { BillTotalsCard } from "@/components/billing/bill-totals-card";
import { BillItemsTable } from "@/components/billing/bill-items-table";
import { InfoRow } from "@/components/ui/info-row";
import { formatShortDate } from "@/lib/utils/date";
import {
    calculateVendorBillTotals,
    getBillableLineAmount,
    type BillableLine,
} from "@/lib/utils/billing";
import { fetchVendorBill, fetchVendorBillDocument } from "@/lib/api/bill";
import { toast } from "sonner";
import type { Vendor } from "@/types/vendor";
import type { VendorBill } from "@/types/bill";

interface VendorBillDetailsModalProps {
    isOpen: boolean;
    onClose: () => void;
    vendorKey: string;
    vendorName: string;
    existingBill: VendorBill | null;
    lineItems: BillableLine[];
    vendor: Vendor | null;
    onEdit: (bill: VendorBill) => void;
    onDelete: () => void;
}

function VendorTypeChip({ vendorKey }: { vendorKey: string }) {
    const label =
        vendorKey === "SELF"
            ? "Inventory (Self)"
            : vendorKey === "UNASSIGNED"
              ? "Unassigned"
              : "External Vendor";
    return (
        <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
            {label}
        </span>
    );
}

function StatusBadge({ status }: { status?: string | null }) {
    const value = status ?? "—";
    const base = "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium";
    const variant =
        value === "PAID"
            ? "border-green/30 bg-green/50 text-green"
            : value === "UNPAID"
              ? "border-error/30 bg-error/50 text-error"
              : value === "CANCELLED"
                ? "border-muted bg-muted/50 text-muted-foreground"
                : "border-border bg-background text-muted-foreground";
    return <span className={`${base} ${variant}`}>{value}</span>;
}

function EmptyState({ vendorName }: { vendorName: string }) {
    return (
        <div className="flex flex-col items-center justify-center py-12 text-center">
            <FileText className="mx-auto w-16 h-16 mb-4 text-muted-foreground" />
            <h3 className="text-base font-semibold text-foreground">No bill recorded</h3>
            <p className="mt-1 text-sm text-muted-foreground">
                No vendor bill has been recorded for{" "}
                <span className="font-medium text-foreground">{vendorName}</span> yet.
            </p>
        </div>
    );
}

function DocumentPanel({
    bill,
    documentUrl,
    isImage,
    viewDocument,
    downloadDocument,
    documentUploading,
}: {
    bill: VendorBill;
    documentUrl: string | null;
    isImage: boolean;
    viewDocument: () => Promise<void>;
    downloadDocument: () => Promise<void>;
    documentUploading: boolean;
}) {
    return (
        <div className="space-y-3">
            <div className="flex items-center gap-3">
                <FileText className="shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground truncate">
                        {bill.billDocumentFileName || "vendor-bill"}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                        {bill.billDocumentContentType || "unknown type"}
                    </p>
                </div>
            </div>
            {isImage && documentUrl && (
                <img
                    alt="Vendor bill document"
                    className="rounded-lg border border-border max-w-full max-h-[340px] object-contain bg-background"
                    src={documentUrl}
                />
            )}
            <div className="flex items-center gap-2 w-full sm:w-auto">
                <Button
                    variant="outline"
                    size="sm"
                    onClick={viewDocument}
                    disabled={documentUploading}
                    className="w-full sm:w-auto"
                >
                    View Document
                </Button>
                <Button
                    variant="outline"
                    size="sm"
                    onClick={downloadDocument}
                    disabled={documentUploading}
                    className="w-full sm:w-auto"
                >
                    Download
                </Button>
            </div>
        </div>
    );
}

function BillContent({
    bill,
    vendorKey,
    vendorName,
    vendor,
    lineItems,
    documentUrl,
    isImage,
    viewDocument,
    downloadDocument,
    documentUploading,
}: {
    bill: VendorBill;
    vendorKey: string;
    vendorName: string;
    vendor: Vendor | null;
    lineItems: BillableLine[];
    documentUrl: string | null;
    isImage: boolean;
    viewDocument: () => Promise<void>;
    downloadDocument: () => Promise<void>;
    documentUploading: boolean;
}) {
    const effectiveItems = bill.items ?? lineItems ?? [];

    const subtotal = useMemo(
        () => effectiveItems.reduce((sum, line) => sum + getBillableLineAmount(line), 0),
        [effectiveItems],
    );

    const totals = useMemo(
        () =>
            calculateVendorBillTotals({
                subtotal,
                gstPercent: vendor?.gst ?? 0,
                tdsPercent: vendor?.tds ?? 0,
                advanceAmount: 0,
            }),
        [subtotal, vendor?.gst, vendor?.tds],
    );

    const billItemRows = useMemo(
        () =>
            effectiveItems.map(line => ({
                name: line.item ?? "—",
                details: line.description ?? undefined,
                quantity: line.quantity ?? 0,
                unit: line.unit ?? "nos",
                rate: line.pricePerItem ?? 0,
                amount: getBillableLineAmount(line),
                vendor: line.vendor ?? undefined,
            })),
        [effectiveItems],
    );

    return (
        <>
            <section className="space-y-3">
                <div>
                    <h2 className="text-base font-semibold text-foreground">
                        Vendor &amp; Bill Information
                    </h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                        Contact and billing details for this vendor.
                    </p>
                </div>
                <div className="grid min-w-0 gap-x-8 gap-y-1 rounded-lg border border-border bg-muted/20 p-4 sm:grid-cols-2 sm:p-5">
                    <InfoRow label="Vendor" value={bill.name ?? vendorName} />
                    <InfoRow label="Vendor Type" value={<VendorTypeChip vendorKey={vendorKey} />} />
                    <InfoRow
                        label="Bill Number"
                        value={<span className="break-all">{bill.invoiceNumber ?? "—"}</span>}
                    />
                    <InfoRow
                        label="Bill Date"
                        value={formatShortDate(bill.billCreateDate) || "—"}
                    />
                    <InfoRow label="Event Date" value={formatShortDate(bill.eventDate) || "—"} />
                    <InfoRow label="Status" value={<StatusBadge status={bill.status} />} />
                    <InfoRow label="Contact Person" value={bill.poc ?? "—"} />
                    <InfoRow label="Phone" value={bill.phone ?? "—"} isPhone />
                    <InfoRow label="Email" value={bill.email ?? "—"} />
                    <InfoRow label="Billing Address" value={bill.address ?? "—"} />
                </div>
            </section>

            <section className="space-y-3">
                <h2 className="text-base font-semibold text-foreground">Financial Summary</h2>
                <BillTotalsCard
                    title="Amounts"
                    rows={[
                        { label: "Subtotal", value: totals.subtotal },
                        {
                            label: "GST",
                            value: totals.gstAmount,
                            hint: `GST @ ${totals.gstPercent}%`,
                        },
                        {
                            label: "TDS",
                            value: totals.tdsAmount,
                            deduction: true,
                            hint: `TDS @ ${totals.tdsPercent}%`,
                        },
                        {
                            label: "Total Bill Amount",
                            value: totals.totalAmount,
                            emphasis: "total",
                        },
                    ]}
                />
            </section>

            <section className="space-y-3">
                <h2 className="text-base font-semibold text-foreground">Bill Items</h2>
                <BillItemsTable
                    items={billItemRows}
                    emptyMessage="No billable items recorded for this bill."
                />
            </section>

            <section className="space-y-3">
                <h2 className="text-base font-semibold text-foreground">Uploaded Bill</h2>
                <div className="rounded-lg border border-border bg-muted/20 p-4">
                    <DocumentPanel
                        bill={bill}
                        documentUrl={documentUrl}
                        isImage={isImage}
                        viewDocument={viewDocument}
                        downloadDocument={downloadDocument}
                        documentUploading={documentUploading}
                    />
                </div>
            </section>

            <section className="space-y-3">
                <h2 className="text-base font-semibold text-foreground">Additional Information</h2>
                <div className="grid min-w-0 gap-x-8 gap-y-1 rounded-lg border border-border bg-muted/20 p-4 sm:grid-cols-2 sm:p-5">
                    <InfoRow label="GSTIN" value={bill.gst ?? "—"} />
                    <InfoRow label="PAN" value={bill.pan ?? "—"} />
                    <InfoRow label="GST Certificate" value={bill.gstCertificate ?? "—"} />
                    <InfoRow label="Place of Supply" value={bill.placeOfSupply ?? "—"} />
                    <InfoRow label="Account Holder Name" value={bill.accountHolderName ?? "—"} />
                    <InfoRow label="Bank Name" value={bill.vendorBankName ?? "—"} />
                    <InfoRow label="Bank Account" value={bill.vendorBankAccount ?? "—"} />
                    <InfoRow label="IFSC Code" value={bill.bankifscCode ?? "—"} />
                </div>
            </section>
        </>
    );
}

export function VendorBillDetailsModal({
    isOpen,
    onClose,
    vendorKey,
    vendorName,
    existingBill,
    lineItems,
    vendor,
    onEdit,
    onDelete,
}: VendorBillDetailsModalProps) {
    const [bill, setBill] = useState<VendorBill | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [documentUrl, setDocumentUrl] = useState<string | null>(null);
    const [documentUploading, setDocumentUploading] = useState(false);

    const hasBill = Boolean(existingBill?.id);

    useEffect(() => {
        if (!isOpen) {
            setBill(null);
            setError(null);
            setLoading(false);
            setDocumentUrl(null);
            return;
        }
        if (hasBill) {
            void loadBill();
        } else {
            setBill(null);
            setError(null);
            setLoading(false);
            setDocumentUrl(null);
        }
    }, [isOpen, hasBill]);

    const loadBill = useCallback(async () => {
        if (!existingBill?.id) return;
        setLoading(true);
        setError(null);
        try {
            const detail = await fetchVendorBill(existingBill.id);
            setBill(detail);
        } catch (err) {
            const message =
                err instanceof Error ? err.message : "Failed to load vendor bill details.";
            setError(message);
            toast.error("Failed to load vendor bill details");
        } finally {
            setLoading(false);
        }
    }, [existingBill?.id]);

    useEffect(() => {
        if (!bill?.billDocument || !bill.id) {
            setDocumentUrl(null);
            return;
        }
        const billId = bill.id;
        let cancelled = false;
        (async () => {
            try {
                const res = await fetchVendorBillDocument(billId);
                if (!res.ok) return;
                const blob = await res.blob();
                if (cancelled) return;
                setDocumentUrl(URL.createObjectURL(blob));
            } catch {
                // Inline preview is optional; view/download remain available on demand.
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [bill, bill?.id, bill?.billDocument]);

    useEffect(() => {
        return () => {
            if (documentUrl) URL.revokeObjectURL(documentUrl);
        };
    }, [documentUrl]);

    const viewDocument = useCallback(async () => {
        if (!bill?.id) return;
        const billId = bill.id;
        setDocumentUploading(true);
        try {
            const res = await fetchVendorBillDocument(billId);
            if (!res.ok) throw new Error("Failed to fetch vendor bill document");
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            window.open(url, "_blank");
            URL.revokeObjectURL(url);
        } catch {
            toast.error("Failed to open vendor bill document");
        } finally {
            setDocumentUploading(false);
        }
    }, [bill]);

    const downloadDocument = useCallback(async () => {
        if (!bill?.id) return;
        const billId = bill.id;
        setDocumentUploading(true);
        try {
            const res = await fetchVendorBillDocument(billId);
            if (!res.ok) throw new Error("Failed to fetch vendor bill document");
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = bill.billDocumentFileName || "vendor-bill";
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        } catch {
            toast.error("Failed to download vendor bill document");
        } finally {
            setDocumentUploading(false);
        }
    }, [bill]);

    const retry = useCallback(() => {
        if (hasBill) void loadBill();
    }, [hasBill, loadBill]);

    const isImage = Boolean(bill?.billDocumentContentType?.startsWith("image/"));

    if (loading) {
        return (
            <Modal open={isOpen} onClose={onClose} title="Vendor Bill Details" size="xxl">
                <ModalBody className="flex items-center justify-center py-10">
                    <Loader2 className="w-8 h-8 animate-spin" />
                </ModalBody>
            </Modal>
        );
    }

    if (error) {
        return (
            <Modal open={isOpen} onClose={onClose} title="Vendor Bill Details" size="xxl">
                <ModalBody className="flex flex-col items-center justify-center py-10 text-center">
                    <RefreshCw
                        className="w-8 h-8 text-muted-foreground mb-2"
                        onClick={retry}
                        style={{ cursor: "pointer" }}
                    />
                    <p className="text-sm text-foreground">{error}</p>
                    <Button variant="outline" size="sm" onClick={retry} className="mt-3">
                        Retry
                    </Button>
                </ModalBody>
            </Modal>
        );
    }

    const content = !hasBill ? (
        <EmptyState vendorName={vendorName} />
    ) : bill ? (
        <BillContent
            bill={bill}
            vendorKey={vendorKey}
            vendorName={vendorName}
            vendor={vendor}
            lineItems={lineItems}
            documentUrl={documentUrl}
            isImage={isImage}
            viewDocument={viewDocument}
            downloadDocument={downloadDocument}
            documentUploading={documentUploading}
        />
    ) : null;

    return (
        <Modal
            open={isOpen}
            onClose={onClose}
            title="Vendor Bill Details"
            description={vendorName}
            size="xl"
        >
            <ModalBody className="max-h-[calc(100vh-190px)] space-y-6 overflow-y-auto py-5 sm:py-6">
                {content}
            </ModalBody>
            <ModalFooter className="px-4 py-3 sm:px-6">
                <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-3">
                    <Button variant="outline" onClick={onClose}>
                        Close
                    </Button>
                    {hasBill && bill ? (
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                            <Button icon={<Pencil size={16} />} onClick={() => onEdit(bill)}>
                                Edit
                            </Button>
                            <Button
                                icon={<Trash size={16} />}
                                variant="destructive"
                                onClick={onDelete}
                            >
                                Delete
                            </Button>
                        </div>
                    ) : null}
                </div>
            </ModalFooter>
        </Modal>
    );
}
