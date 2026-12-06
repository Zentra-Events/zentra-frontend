"use client";

import React, { useEffect, useRef, useState } from "react";
import { Building2, Eye, FileText, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Modal, ModalBody, ModalFooter } from "@/components/ui/modal";
import { useNestedModalEscape } from "@/components/billing/bill-modal-escape";
import { toast } from "sonner";
import { BILL_STATUSES, BILL_STATUS_LABELS } from "@/lib/utils/bill-status";

import {
    createVendorBill,
    updateVendorBill,
} from "@/lib/api/bill";
import { type BillableLine } from "@/lib/utils/billing";
import type { BillStatus, VendorBill } from "@/types/bill";

/* ------------------------------------------------------------------ */
/*  Form values                                                        */
/* ------------------------------------------------------------------ */

export interface VendorBillEntryFormValues {
    status: BillStatus;
    invoiceNumber: string;
    billCreateDate: string;
    eventDate: string;
    name: string;
    phone: string;
    address: string;
    gst: string;
    pan: string;
    gstCertificate: string;
    poc: string;
    email: string;
    accountHolderName: string;
    placeOfSupply: string;
    vendorBankName: string;
    vendorBankAccount: string;
    bankifscCode: string;
}

/* ------------------------------------------------------------------ */
/*  Layout helpers (mirrors the billing confirm modal)                 */
/* ------------------------------------------------------------------ */

function RequiredMark() {
    return (
        <span className="text-error" aria-hidden="true">
            *
        </span>
    );
}

function OptionalBadge() {
    return (
        <span className="inline-flex h-5 shrink-0 items-center whitespace-nowrap rounded-full bg-muted px-2 text-[11px] font-medium leading-none text-muted-foreground">
            Optional
        </span>
    );
}

function SectionHeader({
    id,
    icon,
    eyebrow,
    title,
    description,
    badge,
}: {
    id: string;
    icon: React.ReactNode;
    eyebrow: string;
    title: string;
    description: string;
    badge?: React.ReactNode;
}) {
    return (
        <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-light text-primary">
                {icon}
            </span>
            <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {eyebrow}
                </p>
                <h3 id={id} className="mt-0.5 text-sm font-semibold text-foreground">
                    {title}
                </h3>
                <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{description}</p>
            </div>
            {badge ? <span className="shrink-0">{badge}</span> : null}
        </div>
    );
}

function ErrorBanner({ message, title }: { message: string; title: string }) {
    return (
        <div
            role="alert"
            className="flex items-start gap-3 rounded-lg border border-error/30 bg-error-light px-4 py-3 text-sm text-error"
        >
            <span className="text-error" aria-hidden="true">
                !
            </span>
            <div className="min-w-0">
                <p className="font-semibold">{title}</p>
                <p className="mt-0.5 break-words opacity-90">{message}</p>
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Vendor bill entry modal (create / edit)                            */
/* ------------------------------------------------------------------ */

export interface VendorBillEntryModalProps {
    open: boolean;
    onClose: () => void;
    mode: "create" | "edit";
    eventID: string;
    lineItems: BillableLine[];
    editingBill: VendorBill | null;
    defaultValues: VendorBillEntryFormValues;
    onSaved: (billId?: string) => void;
    openDocument: (bill: VendorBill) => Promise<void>;
    downloadDocument: (bill: VendorBill) => Promise<void>;
    documentUploading: boolean;
    setDocumentUploading: (value: boolean) => void;
}

export function VendorBillEntryModal({
    open,
    onClose,
    mode,
    eventID,
    lineItems,
    editingBill,
    defaultValues,
    onSaved,
    openDocument,
    downloadDocument,
    documentUploading,
    setDocumentUploading,
}: VendorBillEntryModalProps) {
    const isEdit = mode === "edit";
    const [values, setValues] = useState<VendorBillEntryFormValues>(defaultValues);
    const [errors, setErrors] = useState<Partial<Record<keyof VendorBillEntryFormValues, string>>>(
        {},
    );
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [documentFile, setDocumentFile] = useState<File | null>(null);
    const [removeDocument, setRemoveDocument] = useState(false);

    const defaultValuesRef = useRef<VendorBillEntryFormValues>(defaultValues);
    defaultValuesRef.current = defaultValues;

    useEffect(() => {
        if (open) {
            setValues(defaultValuesRef.current);
            setErrors({});
            setSubmitError(null);
            setDocumentFile(null);
            setRemoveDocument(false);
        }
    }, [open]);

    useNestedModalEscape(open, onClose);

    const update = <K extends keyof VendorBillEntryFormValues>(
        field: K,
        value: VendorBillEntryFormValues[K],
    ) => {
        setValues(prev => ({ ...prev, [field]: value }));
        setErrors(prev => ({ ...prev, [field]: undefined }));
    };

    const handleSubmit = async () => {
        const nextErrors: Partial<Record<keyof VendorBillEntryFormValues, string>> = {};
        if (!values.invoiceNumber.trim()) {
            nextErrors.invoiceNumber = "Invoice number is required";
        }
        if (!values.billCreateDate.trim()) {
            nextErrors.billCreateDate = "Bill date is required";
        }
        if (!values.name.trim()) {
            nextErrors.name = "Vendor name is required";
        }

        if (Object.keys(nextErrors).length > 0) {
            setErrors(nextErrors);
            return;
        }

        setSubmitError(null);
        setSaving(true);
        try {
            setDocumentUploading(true);
            // On edit the stored line items are kept so nothing is silently
            // overwritten; otherwise the bill carries the vendor's purchase
            // order line items derived from the event.
            const billItems = editingBill?.items?.length ? editingBill.items : lineItems;

            let receiptValue:
                | { type: number; data: string }
                | null
                | undefined = undefined;
            if (documentFile) {
                receiptValue = { type: 0, data: await fileToBase64(documentFile) };
            } else if (isEdit && removeDocument) {
                receiptValue = null;
            }

            const body = {
                name: values.name.trim(),
                phone: values.phone.trim() || undefined,
                address: values.address.trim() || undefined,
                gst: values.gst.trim() || undefined,
                pan: values.pan.trim() || undefined,
                gstCertificate: values.gstCertificate.trim() || undefined,
                poc: values.poc.trim() || undefined,
                email: values.email.trim() || undefined,
                accountHolderName: values.accountHolderName.trim() || undefined,
                placeOfSupply: values.placeOfSupply.trim() || undefined,
                vendorBankName: values.vendorBankName.trim() || undefined,
                vendorBankAccount: values.vendorBankAccount.trim() || undefined,
                bankifscCode: values.bankifscCode.trim() || undefined,
                invoiceNumber: values.invoiceNumber.trim(),
                billCreateDate: values.billCreateDate.trim() || null,
                eventDate: values.eventDate.trim() || null,
                items: billItems,
                status: values.status,
                receipt: receiptValue,
            };

            let billId: string | undefined;
            let res: Response;
            if (isEdit) {
                billId = editingBill?.id;
                if (!billId) throw new Error("No bill id to update");
                res = await updateVendorBill(billId, body, eventID);
            } else {
                res = await createVendorBill(body, eventID);
                const created = (await res.json()) as { id?: string } | null;
                billId = created?.id;
            }

            if (!res.ok) {
                const errText = await res.text().catch(() => "Unknown error");
                throw new Error(errText || `Failed to ${isEdit ? "update" : "create"} vendor bill`);
            }
            if (!billId) throw new Error("No bill id returned from the backend");

            toast.success(
                isEdit ? "Vendor bill updated successfully" : "Vendor bill created successfully",
            );

            onSaved(billId);
            onClose();
        } catch (err) {
            setSubmitError(
                err instanceof Error
                    ? err.message
                    : `Failed to ${isEdit ? "update" : "create"} the vendor bill. Please try again.`,
            );
            toast.error(`Failed to ${isEdit ? "update" : "create"} vendor bill`);
        } finally {
            setSaving(false);
            setDocumentUploading(false);
        }
    };

    const handleDocumentFileChange = (
        e: React.ChangeEvent<HTMLInputElement>,
    ) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const validTypes = [
            "image/jpeg",
            "image/jpg",
            "image/png",
            "application/pdf",
        ];
        if (!validTypes.includes(file.type)) {
            toast.error(
                `Invalid file type "${file.type}". Only JPG, JPEG, PNG, and PDF files are allowed.`,
            );
            e.target.value = "";
            return;
        }
        if (file.size > 25 * 1024 * 1024) {
            toast.error("File too large. Maximum size is 25 MB.");
            e.target.value = "";
            return;
        }
        setDocumentFile(file);
    };

    const removeDocumentFile = () => {
        setDocumentFile(null);
    };

    const fileToBase64 = (file: File): Promise<string> =>
        new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
                const arrayBuffer = reader.result as ArrayBuffer;
                const bytes = new Uint8Array(arrayBuffer);
                let binary = "";
                for (let i = 0; i < bytes.byteLength; i++) {
                    binary += String.fromCharCode(bytes[i]);
                }
                resolve(btoa(binary));
            };
            reader.onerror = reject;
            reader.readAsArrayBuffer(file);
        });

    const existingDocument = editingBill
        ? {
              file: editingBill.billDocument,
              fileName: editingBill.billDocumentFileName,
              contentType: editingBill.billDocumentContentType,
          }
        : null;

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={isEdit ? "Edit vendor bill" : "Add vendor bill"}
            description={
                isEdit
                    ? "Update the vendor's billing details and save the changes."
                    : "Record the bill received from the vendor for this event."
            }
            size="xl"
            showCloseIcon
            closeOnEscape={false}
        >
            <ModalBody className="space-y-5">
                {submitError && (
                    <ErrorBanner title="Unable to save the vendor bill" message={submitError} />
                )}
                <div className="grid gap-5">
                    <div className="space-y-5">
                        <section
                            id="vendor-bill-entry-details-heading"
                            className="flex flex-col rounded-xl border border-border bg-background p-4 sm:p-5"
                        >
                            <SectionHeader
                                id="vendor-bill-entry-details-heading"
                                icon={<Eye size={18} aria-hidden="true" />}
                                eyebrow="Step 1"
                                title="Bill Details"
                                description="The reference and the dates printed on the bill."
                                badge={
                                    <span className="text-[11px] font-semibold text-error">
                                        Required
                                    </span>
                                }
                            />
                            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                                <Input
                                    id="vendor-bill-entry-invoice-number"
                                    label={
                                        <span className="inline-flex items-center gap-1">
                                            Invoice Number <RequiredMark />
                                        </span>
                                    }
                                    value={values.invoiceNumber}
                                    onChange={e => update("invoiceNumber", e.target.value)}
                                    error={errors.invoiceNumber}
                                    placeholder="VB/EVENT-1/VENDOR-1/10-2026"
                                />
                                <Input
                                    id="vendor-bill-entry-bill-date"
                                    label={
                                        <span className="inline-flex items-center gap-1">
                                            Bill Date <RequiredMark />
                                        </span>
                                    }
                                    type="date"
                                    value={values.billCreateDate}
                                    onChange={e => update("billCreateDate", e.target.value)}
                                    error={errors.billCreateDate}
                                />
                                <Input
                                    id="vendor-bill-entry-event-date"
                                    label="Event Date"
                                    type="date"
                                    value={values.eventDate}
                                    onChange={e => update("eventDate", e.target.value)}
                                />
                                <Input
                                    id="vendor-bill-entry-account-holder"
                                    label="Account Holder Name"
                                    value={values.accountHolderName}
                                    onChange={e => update("accountHolderName", e.target.value)}
                                    placeholder="Name on the vendor bank account"
                                />
                                <Select
                                    inputId="vendor-bill-entry-status"
                                    label="Payment Status"
                                    hint="Choose the current payment state for this bill."
                                    options={BILL_STATUSES.map(status => ({
                                        value: status,
                                        label: BILL_STATUS_LABELS[status],
                                    }))}
                                    value={{
                                        value: values.status,
                                        label: BILL_STATUS_LABELS[values.status],
                                    }}
                                    onChange={option => {
                                        if (option) update("status", option.value as BillStatus);
                                    }}
                                />
                            </div>
                        </section>

                        <section
                            id="vendor-bill-entry-vendor-heading"
                            className="flex flex-col rounded-xl border border-border bg-background p-4 sm:p-5"
                        >
                            <SectionHeader
                                id="vendor-bill-entry-vendor-heading"
                                icon={<Building2 size={18} aria-hidden="true" />}
                                eyebrow="Step 2"
                                title="Vendor Details"
                                description="Who the bill is raised against and their tax details."
                            />
                            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                                <Input
                                    id="vendor-bill-entry-name"
                                    label={
                                        <span className="inline-flex items-center gap-1">
                                            Vendor Name <RequiredMark />
                                        </span>
                                    }
                                    value={values.name}
                                    onChange={e => update("name", e.target.value)}
                                    error={errors.name}
                                    placeholder="Vendor name"
                                />
                                <Input
                                    id="vendor-bill-entry-phone"
                                    label="Contact Number"
                                    value={values.phone}
                                    onChange={e => update("phone", e.target.value)}
                                    placeholder="Contact number of the vendor"
                                />
                                <div className="md:col-span-2">
                                    <Input
                                        id="vendor-bill-entry-address"
                                        label="Billing Address"
                                        value={values.address}
                                        onChange={e => update("address", e.target.value)}
                                        placeholder="Billing address of the vendor"
                                    />
                                </div>
                                <Input
                                    id="vendor-bill-entry-gst"
                                    label={
                                        <span className="inline-flex items-center gap-1.5">
                                            GSTIN <OptionalBadge />
                                        </span>
                                    }
                                    value={values.gst}
                                    onChange={e => update("gst", e.target.value)}
                                    placeholder="GST identification number"
                                />
                                <Input
                                    id="vendor-bill-entry-pan"
                                    label="PAN"
                                    value={values.pan}
                                    onChange={e => update("pan", e.target.value)}
                                    placeholder="Permanent Account Number"
                                />
                                <Input
                                    id="vendor-bill-entry-gst-certificate"
                                    label={
                                        <span className="inline-flex items-center gap-1.5">
                                            GST Certificate <OptionalBadge />
                                        </span>
                                    }
                                    value={values.gstCertificate}
                                    onChange={e => update("gstCertificate", e.target.value)}
                                    placeholder="Reference of the GST certificate"
                                />
                                <Input
                                    id="vendor-bill-entry-place-of-supply"
                                    label={
                                        <span className="inline-flex items-center gap-1.5">
                                            Place of Supply <OptionalBadge />
                                        </span>
                                    }
                                    value={values.placeOfSupply}
                                    onChange={e => update("placeOfSupply", e.target.value)}
                                    placeholder="State where supply occurs"
                                />
                                <Input
                                    id="vendor-bill-entry-bank-name"
                                    label={
                                        <span className="inline-flex items-center gap-1.5">
                                            Bank Name <OptionalBadge />
                                        </span>
                                    }
                                    value={values.vendorBankName}
                                    onChange={e => update("vendorBankName", e.target.value)}
                                    placeholder="Vendor bank name"
                                />
                                <Input
                                    id="vendor-bill-entry-bank-account"
                                    label={
                                        <span className="inline-flex items-center gap-1.5">
                                            Bank Account <OptionalBadge />
                                        </span>
                                    }
                                    value={values.vendorBankAccount}
                                    onChange={e => update("vendorBankAccount", e.target.value)}
                                    placeholder="Vendor bank account number"
                                />
                                <Input
                                    id="vendor-bill-entry-ifsc"
                                    label={
                                        <span className="inline-flex items-center gap-1.5">
                                            IFSC Code <OptionalBadge />
                                        </span>
                                    }
                                    value={values.bankifscCode}
                                    onChange={e => update("bankifscCode", e.target.value)}
                                    placeholder="IFSC code of the bank branch"
                                />
                                <Input
                                    id="vendor-bill-entry-email"
                                    label={
                                        <span className="inline-flex items-center gap-1.5">
                                            Email <OptionalBadge />
                                        </span>
                                    }
                                    value={values.email}
                                    onChange={e => update("email", e.target.value)}
                                    placeholder="Vendor contact email"
                                />
                            </div>
                        </section>

                        <section
                            id="vendor-bill-entry-document-heading"
                            className="flex flex-col rounded-xl border border-border bg-background p-4 sm:p-5"
                        >
                            <SectionHeader
                                id="vendor-bill-entry-document-heading"
                                icon={<Upload size={18} aria-hidden="true" />}
                                eyebrow="Step 3"
                                title="Vendor Bill Document"
                                description="Upload the actual bill (invoice) received from the vendor."
                            />
                            <div className="mt-4 space-y-3">
                                {existingDocument && existingDocument.file && (
                                    <div
                                        className="flex items-center gap-2 rounded-md border border-border-hover bg-muted/50 p-3"
                                    >
                                        <FileText size={16} className="text-primary shrink-0" />
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm text-foreground truncate">
                                                {existingDocument.fileName ||
                                                    "vendor-bill"}
                                            </p>
                                            <p className="text-xs text-muted-foreground truncate">
                                                {existingDocument.contentType ||
                                                    "unknown"}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-1">
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() =>
                                                    openDocument(editingBill!)
                                                }
                                                disabled={documentUploading}
                                                className="h-8 px-2"
                                            >
                                                View
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() =>
                                                    downloadDocument(editingBill!)
                                                }
                                                disabled={documentUploading}
                                                className="h-8 px-2"
                                            >
                                                Download
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() => setRemoveDocument(true)}
                                                disabled={documentUploading}
                                                className="h-8 px-2 text-destructive hover:text-destructive"
                                            >
                                                Remove
                                            </Button>
                                        </div>
                                    </div>
                                )}
                                <div className="flex items-center gap-2">
                                    <input
                                        type="file"
                                        id="vendor-bill-entry-document"
                                        accept=".jpg,.jpeg,.png,.pdf"
                                        onChange={handleDocumentFileChange}
                                        disabled={saving || documentUploading}
                                        className="sr-only"
                                    />
                                    <label
                                        htmlFor="vendor-bill-entry-document"
                                        className="inline-flex items-center gap-2 rounded-md border border-border-hover bg-muted/50 px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-accent cursor-pointer"
                                    >
                                        <Upload size={14} className="shrink-0" aria-hidden="true" />
                                        <span>
                                            {documentFile ? (
                                                <span className="text-primary">Replace</span>
                                            ) : (
                                                <span>Attach Bill Document</span>
                                            )}
                                        </span>
                                    </label>
                                    {documentFile && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={removeDocumentFile}
                                            disabled={saving || documentUploading}
                                            className="h-8 px-2 text-destructive hover:text-destructive"
                                        >
                                            Remove
                                        </Button>
                                    )}
                                    {documentFile && (
                                        <div className="text-xs text-muted-foreground">
                                            {documentFile.name} ·
                                            {((documentFile.size / 1024).toFixed(1))} KB
                                        </div>
                                    )}
                                </div>
                                {removeDocument && existingDocument && (
                                    <p className="text-xs text-muted-foreground">
                                        The existing document will be removed on save.
                                    </p>
                                )}
                            </div>
                        </section>
                    </div>
                </div>
            </ModalBody>
            <ModalFooter className="flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[11px] text-muted-foreground">
                    Fields marked <span className="font-semibold text-error">*</span> are required.
                </p>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={onClose}
                        disabled={saving}
                        className="w-full sm:w-auto"
                    >
                        Cancel
                    </Button>
                    <Button
                        size="sm"
                        isLoading={saving}
                        disabled={saving}
                        onClick={handleSubmit}
                        className="w-full sm:w-auto"
                    >
                        {saving
                            ? isEdit
                                ? "Saving changes..."
                                : "Creating bill..."
                            : isEdit
                              ? "Save changes"
                              : "Create bill"}
                    </Button>
                </div>
            </ModalFooter>
        </Modal>
    );
}
