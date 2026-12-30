
"use client";

import { useState,useEffect , useMemo} from "react";
import { Plus, Eye, Pencil, Trash2 } from "lucide-react";
import type { BillItemRow } from "./bill-items-table";
import { indianStates } from "@/constants/indian-states";
import { toast } from "sonner";
import {
     createProformaInvoice,
    fetchProformaInvoicesForEvent,
     updateProformaInvoice,
    deleteProformaInvoice,
    type ProformaInvoicePayload,
} from "@/lib/api/proforma-invoice";
import { Button } from "@/components/ui/button";
import type { EventResponse } from "@/types/event";
import type { Client } from "@/types/client";
import type { EstimateDto } from "@/types/estimate";
import { ProformaInvoicePreviewModal } from "./proforma-invoice-preview-modal";
import { ProformaInvoiceEmailPreviewModal } from "./proforma-invoice-email-preview-modal";
import {
    ProformaInvoiceForm,
  type ProformaInvoiceFormSubmitValues,
} from "./proforma-invoice-form";

function getProformaItems(
    invoice: ProformaInvoicePayload,
): BillItemRow[] {
    if (!Array.isArray(invoice.items)) {
        return [];
    }

    return invoice.items.map((rawItem) => {
        const item = rawItem as Record<string, unknown>;

        return {
            name: String(item.item ?? ""),
            details: String(item.description ?? ""),
            itemType: item.itemType === "HSN" ? "HSN" : "SAC",
            sacHsnCode: String(item.sacHsnCode ?? ""),
            quantity: Number(item.quantity ?? 1),
            days: Number(item.days ?? 1),
            unit: String(item.unit ?? "nos"),
            rate: Number(item.pricePerItem ?? 0),
            amount: Number(item.finalAmt ?? 0),
            vendor: String(item.vendor ?? ""),
        };
    });
}
function getProformaBreakup(invoice: ProformaInvoicePayload) {
    const itemTotal = Number(invoice.billAmt ?? 0);
    const discount = Number(invoice.discount ?? 0);
    const taxableAmount = Math.max(0, itemTotal - discount);

    const igstAmount = Number(invoice.isgst ?? 0);
    const combinedCgstSgst = Number(invoice.scgst ?? 0);

    const cgstAmount = igstAmount > 0 ? 0 : combinedCgstSgst / 2;
    const sgstAmount = igstAmount > 0 ? 0 : combinedCgstSgst / 2;

    const gstAmount = Number(invoice.gst ?? 0);

    return {
        itemTotal,
        discount,
        taxableAmount,
        cgstPercent: taxableAmount > 0
            ? (cgstAmount / taxableAmount) * 100
            : 9,
        cgstAmount,
        sgstPercent: taxableAmount > 0
            ? (sgstAmount / taxableAmount) * 100
            : 9,
        sgstAmount,
        igstPercent: taxableAmount > 0
            ? (igstAmount / taxableAmount) * 100
            : 0,
        igstAmount,
        gstAmount,
        finalAmount: Number(invoice.totalAmt ?? 0),
        advance: Number(invoice.advance ?? 0),
        amountReceived: Number(invoice.advanceAmtReceived ?? 0),
        tdsPaidByClient: Number(invoice.tdsPaidByClient ?? 0),
        balance: Number(invoice.balance ?? 0),
        outstanding: Number(invoice.balance ?? 0),
    };
}
function monthStamp(date: Date = new Date()): string {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    return `${month}-${date.getFullYear()}`;
}

function buildProformaInvoiceNumber(
    eventID: string,
    sequence = 1,
    date: Date = new Date(),
): string {
    return `PI/${eventID}/${monthStamp(date)}/${String(sequence).padStart(3, "0")}`;
}
interface ProformaInvoicePanelProps {
    event: EventResponse;
    client: Client | null;
    estimates: EstimateDto[];
    loading: boolean;
    canGenerate: boolean;
}

export function ProformaInvoicePanel({
    event,
    client,
    estimates,
    loading,
    canGenerate,
}: ProformaInvoicePanelProps) {
    const [formOpen, setFormOpen] = useState(false);
    const [editingInvoice, setEditingInvoice] =
    useState<ProformaInvoicePayload | null>(null);
    const [companyConfig, setCompanyConfig] = useState<Record<string, unknown> | null>(null);
    useEffect(() => {
    const fetchCompanyConfig = async () => {
        try {
            const response = await fetch("/api/company-config");
            if (!response.ok) throw new Error("Failed to fetch company configuration");

            const data = await response.json();
            setCompanyConfig(data);
        } catch (error) {
            console.error("Failed to load company configuration:", error);
        }
    };

    fetchCompanyConfig();
}, []);
const [emailValues, setEmailValues] =
    useState<ProformaInvoiceFormSubmitValues | null>(null);

const [emailOpen, setEmailOpen] = useState(false);
const [previewValues, setPreviewValues] =
    useState<ProformaInvoiceFormSubmitValues | null>(null);
    const [previewOpen, setPreviewOpen] = useState(false);
    const proformaInitialValues = useMemo(
    () => ({
        clientName: client?.name ?? event.client ?? "",
        gst: client?.gst ?? "",
        pan: client?.pan ?? event.pan ?? "",
        contact: client?.poc ?? "",
        phone: client?.phone ?? "",
        billingAddress: client?.address ?? event.billingAddress ?? "",
        state: client?.state ?? "",
        stateCode: client?.stateCode ?? "",
        customerType: client?.customerType ?? "REGULAR",
        isSez: client?.isSez ?? false,

        bankName:
            typeof companyConfig?.bankName === "string"
                ? companyConfig.bankName
                : "",
        accountNumber:
            typeof companyConfig?.bankAccountNumber === "string"
                ? companyConfig.bankAccountNumber
                : "",
        ifscCode:
            typeof companyConfig?.bankIfscCode === "string"
                ? companyConfig.bankIfscCode
                : "",
        branch:
            typeof companyConfig?.branch === "string"
                ? companyConfig.branch
                : "",
    }),
    [client, event, companyConfig]
);
const [proformaInvoices, setProformaInvoices] =
    useState<ProformaInvoicePayload[]>([]);
const [invoicesLoading, setInvoicesLoading] = useState(true);
const eventID = event.eventID ?? event.id;

const currentPrefix = `PI/${eventID}/${monthStamp()}/`;

const existingSequences = proformaInvoices
    .map((invoice) => String(invoice.billNo ?? ""))
    .filter((number) => number.startsWith(currentPrefix))
    .map((number) => Number(number.slice(currentPrefix.length)))
    .filter((number) => Number.isFinite(number));

const nextSequence = Math.max(0, ...existingSequences) + 1;

const proformaInvoiceNumber = eventID
    ? buildProformaInvoiceNumber(String(eventID), nextSequence)
    : "";
useEffect(() => {
    const eventID = event.eventID ?? event.id;

    if (!eventID) {
        setInvoicesLoading(false);
        return;
    }

    let cancelled = false;

    const loadInvoices = async () => {
        try {
            setInvoicesLoading(true);

            const data = await fetchProformaInvoicesForEvent(eventID);

            if (!cancelled) {
                setProformaInvoices(data);
            }
        } catch (error) {
            console.error("Failed to load Proforma Invoices:", error);
        } finally {
            if (!cancelled) {
                setInvoicesLoading(false);
            }
        }
    };

    void loadInvoices();

    return () => {
        cancelled = true;
    };
}, [event.eventID, event.id]);
   if (loading || invoicesLoading) {
    return (
        <div className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">
            Loading Proforma Invoice data...
        </div>
    );
}

const handleSave = async (values: ProformaInvoiceFormSubmitValues) => {
    try {
        const eventID = event.eventID ?? event.id;

        if (!eventID) {
            throw new Error("Event ID is missing");
        }

        const body = {
            eventID: String(eventID),
            event: event.title ?? "",
            eventDate: event.eventStartDate ?? "",
            phonecompany: companyConfig?.phone ?? "",
            enquiryCordinate: event.enquiryId ?? "",
            billNo: editingInvoice?.billNo ?? proformaInvoiceNumber,
            invoiceNumber:
                editingInvoice?.invoiceNumber ?? proformaInvoiceNumber,
            estimateNo: values.estimateNo,
            billDate: `${values.details.invoiceDate}T00:00:00`,
            status: values.details.status,
            clientName: values.details.clientName,
            gstn: values.details.gst,
            pan: values.details.pan,
            contact: values.details.contact,
            phone: values.details.phone,
            billAddress: values.details.billingAddress,
            bankName: values.details.bankName,
            accountNumber: values.details.accountNumber,
            ifscCode: values.details.ifscCode,
            branch: values.details.branch,
            stateCode: values.details.stateCode,
            customerType: values.details.customerType,
            isSez: values.details.isSez,
            billAmt: values.breakup.itemTotal,
            discount: values.breakup.discount,
            gst: values.breakup.gstAmount,
            isgst: values.breakup.igstAmount,
            scgst:
                values.breakup.cgstAmount +
                values.breakup.sgstAmount,
            totalAmt: values.breakup.finalAmount,
            advance: values.breakup.advance,
            advanceAmtReceived: values.breakup.amountReceived,
            tdsPaidByClient: values.breakup.tdsPaidByClient,
            balance: values.breakup.balance,
            items: values.items.map((item) => ({
                item: item.name,
                description: item.details ?? "",
                itemType: item.itemType,
                sacHsnCode: item.sacHsnCode ?? "",
                quantity: item.quantity,
                days: item.days ?? 1,
                unit: item.unit ?? "nos",
                pricePerItem: item.rate,
                finalAmt: item.amount,
                vendor: item.vendor ?? "",
            })),
        };

        if (editingInvoice?.id == null) {
            const saved = await createProformaInvoice(body);
            setProformaInvoices((previous) => [...previous, saved]);
        } else {
            const updated = await updateProformaInvoice(
                String(editingInvoice.id),
                body,
            );

            setProformaInvoices((previous) =>
                previous.map((invoice) =>
                    invoice.id === editingInvoice.id ? updated : invoice,
                ),
            );
        }

        setFormOpen(false);
        setEditingInvoice(null);
    } catch (error) {
        console.error("Failed to save Proforma Invoice:", error);
    }
};
const handleEdit = (invoice: ProformaInvoicePayload) => {
    setPreviewOpen(false);
    setEmailOpen(false);
    setEditingInvoice(invoice);
    setFormOpen(true);
};
const handleDelete = async (invoice: ProformaInvoicePayload) => {
    if (invoice.id == null) {
        console.error("Invoice ID is missing");
        return;
    }

    const confirmed = window.confirm(
        "Are you sure you want to delete this Proforma Invoice?",
    );

    if (!confirmed) return;

    try {
        await deleteProformaInvoice(String(invoice.id));
toast.success("Proforma Invoice deleted successfully");
        setProformaInvoices((previous) =>
            previous.filter(
                (item) => item.id !== invoice.id,
            ),
        );
    } catch (error) {
        console.error("Failed to delete Proforma Invoice:", error);
    }
};
const handleView = (invoice: ProformaInvoicePayload) => {
    setFormOpen(false);
    setEditingInvoice(null);
    setEmailOpen(false);

    setPreviewValues({
        details: {
            ...proformaInitialValues,
            invoiceDate: String(invoice.billDate ?? "").slice(0, 10),
            status: String(invoice.status ?? "DRAFT"),
            clientName: String(invoice.clientName ?? ""),
            gst: String(invoice.gstn ?? ""),
            pan: String(invoice.pan ?? ""),
            contact: String(invoice.contact ?? ""),
            phone: String(invoice.phone ?? ""),
            billingAddress: String(invoice.billAddress ?? ""),
            stateCode: String(invoice.stateCode ?? ""),
            bankName: String(invoice.bankName ?? ""),
            accountNumber: String(invoice.accountNumber ?? ""),
            ifscCode: String(invoice.ifscCode ?? ""),
            branch: String(invoice.branch ?? ""),
        },
        estimateId: "",
        estimateNo: String(invoice.estimateNo ?? ""),
        items: getProformaItems(invoice),
        breakup: getProformaBreakup(invoice),
    });

    setPreviewOpen(true);
};
   if (formOpen) {
    return (
        <>
            <ProformaInvoiceForm
    key={String(editingInvoice?.id ?? "new")}
    invoiceNumber={
        editingInvoice
            ? String(editingInvoice.invoiceNumber ?? editingInvoice.billNo ?? "")
            : ""
    }
    formTitle={
        editingInvoice
            ? "Edit Proforma Invoice"
            : "Create Proforma Invoice"
    }
    submitLabel={
    editingInvoice
        ? "Update Proforma Invoice"
        : "Save Proforma Invoice"
}
    onBack={() => {
        setFormOpen(false);
        setEditingInvoice(null);
    }}
    onSave={handleSave}
    onPreview={(values) => {
        setPreviewValues(values);
        setPreviewOpen(true);
    }}
    onSend={(values) => {
        setEmailValues(values);
        setEmailOpen(true);
    }}
    estimates={estimates}
   initialValues={
    editingInvoice
        ? {
              ...proformaInitialValues,
              invoiceDate: String(editingInvoice.billDate ?? "").slice(0, 10),
              status: String(editingInvoice.status ?? "DRAFT"),
              clientName: String(editingInvoice.clientName ?? ""),
              gst: String(editingInvoice.gstn ?? ""),
              pan: String(editingInvoice.pan ?? ""),
              contact: String(editingInvoice.contact ?? ""),
              phone: String(editingInvoice.phone ?? ""),
              billingAddress: String(editingInvoice.billAddress ?? ""),
              customerType: String(editingInvoice.customerType ?? "REGULAR"),
              isSez:
    editingInvoice.customerType === "SEZ_UNIT" ||
    editingInvoice.customerType === "SEZ_DEVELOPER",
              state: String(
    indianStates.find(
        (item) => String(item.code) === String(editingInvoice.stateCode ?? ""),
    )?.value ?? "",
),
stateCode: String(editingInvoice.stateCode ?? ""),
              bankName: String(editingInvoice.bankName ?? ""),
              accountNumber: String(editingInvoice.accountNumber ?? ""),
              ifscCode: String(editingInvoice.ifscCode ?? ""),
              branch: String(editingInvoice.branch ?? ""),
          }
        : proformaInitialValues
}
    initialItems={
    editingInvoice ? getProformaItems(editingInvoice) : undefined
}
    initialBreakup={
    editingInvoice
        ? getProformaBreakup(editingInvoice)
        : undefined
}
/>

            <ProformaInvoicePreviewModal
                open={previewOpen}
                onClose={() => setPreviewOpen(false)}
                values={previewValues}
                invoiceNumber={proformaInvoiceNumber}
                companyConfig={companyConfig}
            />
            <ProformaInvoiceEmailPreviewModal
    open={emailOpen}
    onClose={() => setEmailOpen(false)}
    onSuccess={() => {
        setEmailOpen(false);
    }}
    values={emailValues}
    invoiceNumber={proformaInvoiceNumber}
    companyConfig={companyConfig}
/>
        </>
    );
}
return (
    <>
        <div className="space-y-4">
            <div className="flex items-center justify-between">
    <div>
        <h3 className="text-base font-semibold text-foreground">
            Proforma Invoices
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
            Create and manage Proforma Invoices independently of Client Bills.
        </p>
    </div>

    <Button
        size="sm"
        icon={<Plus size={15} />}
        onClick={() => {
    setEditingInvoice(null);
    setFormOpen(true);
}}
        disabled={!canGenerate}
    >
        Create Proforma Invoice
    </Button>
</div>

{!canGenerate && (
    <p className="text-xs text-muted-foreground">
        You have read-only access.
    </p>
)}
           {proformaInvoices.length === 0 ? (
    <div className="rounded-lg border border-border bg-surface p-6 text-center">
        <p className="text-sm text-muted-foreground">
            No Proforma Invoice created yet.
        </p>
    </div>
) : (
    <div className="overflow-x-auto rounded-lg border border-border bg-surface">
        <table className="w-full text-sm">
            <thead className="bg-muted/50">
                <tr className="border-b border-border">
                    <th className="px-4 py-3 text-left font-semibold">
                        Invoice Number
                    </th>
                    <th className="px-4 py-3 text-left font-semibold">
                        Bill Date
                    </th>
                    <th className="px-4 py-3 text-right font-semibold">
                        Bill Amount
                    </th>
                    <th className="px-4 py-3 text-center font-semibold">
                        Status
                    </th>
                    <th className="px-4 py-3 text-center font-semibold">
                        Action
                    </th>
                </tr>
            </thead>

            <tbody>
                {proformaInvoices.map((invoice, index) => (
                    <tr
                        key={String(invoice.id ?? index)}
                        className="border-b border-border last:border-0 hover:bg-muted/30"
                    >
                        <td className="px-4 py-3 font-medium">
                            {String(
                                invoice.invoiceNumber ??
                                invoice.billNo ??
                                "—",
                            )}
                        </td>

                        <td className="px-4 py-3">
                            {invoice.billDate
                                ? new Date(
                                      String(invoice.billDate),
                                  ).toLocaleDateString("en-IN")
                                : "—"}
                        </td>

                        <td className="px-4 py-3 text-right">
                            ₹{Number(invoice.totalAmt ?? 0).toLocaleString("en-IN")}
                        </td>

                        <td className="px-4 py-3 text-center">
                            {String(invoice.status ?? "—")}
                        </td>

                        <td className="px-4 py-3">
                            <div className="flex items-center justify-center gap-2">
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    title="View"
                                    onClick={() => handleView(invoice)}
                                >
                                    <Eye className="h-4 w-4" />
                                </Button>

                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    title="Edit"
                                    onClick={() => handleEdit(invoice)}
                                >
                                    <Pencil className="h-4 w-4" />
                                </Button>

                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    title="Delete"
                                    onClick={() => handleDelete(invoice)}
                                >
                                    <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                            </div>
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    </div>
)}
            <p className="text-xs text-muted-foreground">
                Event: {event.title ?? "—"} · Available estimates: {estimates.length}
            </p>
               </div>

        <ProformaInvoicePreviewModal
            open={previewOpen}
            onClose={() => setPreviewOpen(false)}
            values={previewValues}
            invoiceNumber={proformaInvoiceNumber}
            companyConfig={companyConfig}
        />
    </>
    );
}
