"use client";

import { useMemo, useState, useEffect } from "react";
import { AlertCircle, Eye, Send, Pencil, Receipt, Trash2 } from "lucide-react";
import { ClientBillEmailPreviewModal } from "./client-bill-email-preview-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loading } from "@/components/ui/loading";
import type { BillItemRow } from "./bill-items-table";
import { indianStates } from "@/constants/indian-states";
import { ClientBillConfirmModal, type ClientBillFormValues } from "./bill-confirm-modal";
import { DeleteBillConfirmationModal } from "./delete-bill-confirmation-modal";
import { BillPreviewModal } from "./bill-preview-modal";
import type { BillTotalRow } from "./bill-totals-card";
import { buildClientBillNumber } from "@/lib/api/bill";
import type { ClientFormData } from "@/types/client";
import { updateClient } from "@/lib/api/client";
import { billSummaryRow, toFilenameFragment } from "@/lib/billing-export/bill-document";
import { ClientBillForm as ClientBillFormComponent } from "./client-bill-form";
import type { BillDocumentConfig } from "@/lib/billing-export/bill-document";
import { formatShortDate, toDatePart, toLocalDateTime } from "@/lib/utils/date";
import { InlineUnitSelect } from "@/components/ui";
import { QUANTITY_UNITS } from "@/lib/utils/artifact-utils";
import { BILL_STATUSES, BILL_STATUS_LABELS, normalizeBillStatus } from "@/lib/utils/bill-status";
import {
    calculateClientBillTotals,
    calculateEventProfitAndLoss,
    flattenEstimateItems,
    getEstimateItemAmount,
    getEstimateItemDetails,
    getEstimateItemName,
    getEstimateItemRate,
    getEstimateItemUnit,
    selectBillableEstimates,
} from "@/lib/utils/billing";
import type { BillStatus, ClientBill } from "@/types/bill";
import type { Client } from "@/types/client";
import type { EstimateDto } from "@/types/estimate";
import type { EventResponse } from "@/types/event";

const CLIENT_BILL_UNIT_OPTIONS = [...QUANTITY_UNITS, "Lump Sum"] as const;
interface ClientBillsPanelProps {
    event: EventResponse;
    client: Client | null;
    /** Every estimate version of the event. */
    estimates: EstimateDto[];
    clientBills: ClientBill[];
    loading: boolean;
    generating: boolean;
    /** `true` while a bill is being deleted. */
    deleting: boolean;
    /** `true` while a bill is being updated. */
    updating: boolean;
    /** `true` while the status of a bill is being updated. */
    updatingStatus?: boolean;
    onGenerate: (body: Partial<ClientBill>) => Promise<boolean>;
    /** Updates an already generated client bill. */
    onEdit: (bill: ClientBill, body: Partial<ClientBill>) => Promise<boolean>;
    /** Deletes an already generated client bill. */
    onDelete: (bill: ClientBill) => Promise<boolean>;
    /** Updates the status of an already generated client bill. */
    onStatusChange?: (bill: ClientBill, status: BillStatus) => void | Promise<boolean>;
    /** Opens the billing details editor of the event. */
    onEditBillingDetails?: () => void;
    /** Whether the user may raise a bill. */
    canGenerate: boolean;
}

/**
 * Client billing section of the manage billing modal.
 *
 * The billable amount comes from the estimate versions that are part of the
 * event (the estimate the event was created from plus every additional
 * estimate merged into it). The tax, service charge, discount and received
 * amount come from the event's billing details.
 */
export function ClientBillsPanel({
    event,
    client,
    estimates,
    clientBills,
    loading,
    generating,
    deleting,
    updating,
    onGenerate,
    onEdit,
    onDelete,
    canGenerate,
}: ClientBillsPanelProps) {
    const [previewOpen, setPreviewOpen] = useState(false);
    const [sendBillOpen, setSendBillOpen] = useState(false);
    const [showBillForm, setShowBillForm] = useState(false);
    const [, setTaxDetails] = useState({
        state: "",
        isSez: false,
    });
    const [editedClientDetails, setEditedClientDetails] = useState({
        clientName: client?.name ?? event.client ?? "",
        gst: client?.gst ?? "",
        pan: client?.pan ?? event.pan ?? "",
        contact: client?.poc ?? "",
        phone: client?.phone ?? "",
        billingAddress: client?.address ?? event.billingAddress ?? "",
        state: client?.state ?? "",
        stateCode: client?.stateCode ?? "",
        isSez: client?.isSez ?? false,
        customerType: client?.customerType ?? "REGULAR",
        companyName: "",
        bankName: "",
        accountNumber: "",
        ifscCode: "",
        branch: "",
    });

    const [companyConfig, setCompanyConfig] = useState<{
        companyName: string;
        stateCode: string;
        logo: string;
        seal?: string;
        signature?: string;
        address: string;
        phone: string;
        website?: string;
        pan: string;
        gstin: string;
        bankName: string;
        bankAccountNumber: string;
        bankIfscCode: string;
        branch?: string;
    } | null>(null);

    const [confirmOpen, setConfirmOpen] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [selectedBillId, setSelectedBillId] = useState<string | null>(null);
    // `true` when the confirmation modal edits the existing bill instead of
    // creating a new one.
    const [editing, setEditing] = useState(false);
    // Estimate item picker
    const [pickItemsFromEstimate, setPickItemsFromEstimate] = useState(false);
    const [estimatePickerOpen, setEstimatePickerOpen] = useState(false);
    const [selectedEstimateKey, setSelectedEstimateKey] = useState(
        estimates[0]?.id ?? estimates[0]?.versionTitle ?? "",
    );
    const [additionalItems, setAdditionalItems] = useState<BillItemRow[]>([]);
    const [billItems, setBillItems] = useState<BillItemRow[]>([]);
    const [billBreakUpValues, setBillBreakUpValues] = useState({
        itemTotal: 0,
        gstPercent: 0,
        discount: 0,
        taxableAmount: 0,

        cgstPercent: 9,
        cgstAmount: 0,

        sgstPercent: 9,
        sgstAmount: 0,

        igstPercent: 0,
        igstAmount: 0,

        gstAmount: 0,
        finalAmount: 0,
        balance: 0,
        advance: 0,
        outstanding: 0,
    });
    const [editingBillItemIndex, setEditingBillItemIndex] = useState<number | null>(null);
    const [editingBillItemDraft, setEditingBillItemDraft] = useState<BillItemRow | null>(null);
    const [selectedEstimateItemIndexes, setSelectedEstimateItemIndexes] = useState<number[]>([]);
    const [draftEstimateItemIndexes, setDraftEstimateItemIndexes] = useState<number[]>([]);
    const [draftAdditionalItems, setDraftAdditionalItems] = useState<
        {
            name: string;
            details: string;
            itemType: "SAC" | "HSN";
            sacHsnCode: string;
            quantity: number;
            days: number;
            unit: string;
            rate: number;
            amount: number;
        }[]
    >([]);

    const [draggedCode, setDraggedCode] = useState<{
        sourceIndex: number;
        code: string;
        itemType: "SAC" | "HSN";
    } | null>(null);

    const handleAddBillItem = () => {
        const newItem: BillItemRow = {
            name: "",
            details: "",
            itemType: "SAC",
            sacHsnCode: "",
            quantity: 0,
            days: 0,
            unit: "nos",
            rate: 0,
            amount: 0,
        };

        setEditingBillItemIndex(billItems.length);
        setEditingBillItemDraft({ ...newItem });
        setBillItems(previous => [...previous, newItem]);
    };

    const handleEditBillItem = (index: number) => {
        setEditingBillItemIndex(index);
        setEditingBillItemDraft({ ...billItems[index] });
    };

const handleUpdateBillItem = (field: keyof BillItemRow, value: string | number) => {
    if (!editingBillItemDraft) return;

    const updated = {
        ...editingBillItemDraft,
        [field]: value,
    };

    const quantity =
        updated.unit?.trim() === "Lump Sum"
            ? 1
            : Number(updated.quantity);

    const updatedItem = {
        ...updated,
        quantity,
        amount: quantity * Number(updated.days ?? 1) * Number(updated.rate),
    };

    setEditingBillItemDraft(updatedItem);

    const currentItems = billItems.map((item, index) =>
        index === editingBillItemIndex ? updatedItem : item,
    );

    const itemTotal = currentItems.reduce(
        (sum, item) => sum + (Number(item.amount) || 0),
        0,
    );

    setBillBreakUpValues(previous => {
        const next = {
            ...previous,
            itemTotal,
        };

        return recalculateCreateBill(
            next,
            Math.max(0, itemTotal - next.discount),
        );
    });
};

    const handleUpdateItemCode = (
        index: number,
        field: "itemType" | "sacHsnCode",
        value: string,
    ) => {
        const itemType = field === "itemType" ? (value as "SAC" | "HSN") : undefined;

        if (editingBillItemIndex === index) {
            setEditingBillItemDraft(previous => {
                if (!previous) return previous;

                return {
                    ...previous,
                    [field]: value,
                    ...(itemType ? { sacHsnCode: "" } : {}),
                };
            });
            return;
        }

        setBillItems(previous =>
            previous.map((item, itemIndex) =>
                itemIndex === index
                    ? {
                          ...item,
                          [field]: value,
                          ...(itemType ? { sacHsnCode: "" } : {}),
                      }
                    : item,
            ),
        );
    };

    const handleCodeDrop = (targetIndex: number) => {
        if (!draggedCode) return;

        const { sourceIndex, code, itemType } = draggedCode;

        const startIndex = Math.min(sourceIndex, targetIndex);
        const endIndex = Math.max(sourceIndex, targetIndex);

        setBillItems(previous =>
            previous.map((item, index) =>
                index >= startIndex && index <= endIndex
                    ? {
                          ...item,
                          itemType,
                          sacHsnCode: code,
                      }
                    : item,
            ),
        );

        // Keep the currently edited draft in sync if it is in the dragged range.
        if (
            editingBillItemIndex !== null &&
            editingBillItemIndex >= startIndex &&
            editingBillItemIndex <= endIndex
        ) {
            setEditingBillItemDraft(previous =>
                previous ? { ...previous, itemType, sacHsnCode: code } : previous,
            );
        }

        setDraggedCode(null);
    };

    const handleSaveBillItem = () => {
        if (editingBillItemIndex === null || !editingBillItemDraft) return;

        if (!editingBillItemDraft.name.trim()) return;

        setBillItems(previous =>
            previous.map((item, index) =>
                index === editingBillItemIndex ? editingBillItemDraft : item,
            ),
        );

        setEditingBillItemIndex(null);
        setEditingBillItemDraft(null);
    };

    const handleCancelBillItem = () => {
        setEditingBillItemIndex(null);
        setEditingBillItemDraft(null);
    };

    const handleDeleteBillItem = (index: number) => {
        setBillItems(previous => previous.filter((_, itemIndex) => itemIndex !== index));
    };
    const eventID = event.eventID ?? event.id ?? "";

    useEffect(() => {
        setSelectedBillId(null);
        setPickItemsFromEstimate(false);
        setEstimatePickerOpen(false);
        setAdditionalItems([]);
        setSelectedEstimateKey(estimates[0]?.id ?? estimates[0]?.versionTitle ?? "");
        setSelectedEstimateItemIndexes([]);
    }, [eventID]);

    const billableEstimates = useMemo(() => selectBillableEstimates(estimates), [estimates]);

    const baseAmount = useMemo(
        () => billItems.reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
        [billItems],
    );

    const totals = useMemo(
        () =>
            calculateClientBillTotals({
                baseAmount,
                serviceChargePercent: event.serviceCharge ?? 0,
                discountAmount: event.discounts ?? 0,
                gstPercent: event.gst ?? 0,
                tdsPercent: event.tds ?? 0,
                receivedAmount: event.advanceAmt ?? 0,
            }),
        [baseAmount, event.serviceCharge, event.discounts, event.gst, event.tds, event.advanceAmt],
    );

    // Profit / net hand use the shared event P&L rule so the figures match the
    // profit summary shown on the purchase order preview.
    const profitAndLoss = useMemo(
        () =>
            calculateEventProfitAndLoss({
                totalEstimatedCost: baseAmount,
                gstPercent: event.gst ?? 0,
                tdsPercent: event.tds ?? 0,
                serviceChargePercent: event.serviceCharge ?? 0,
                discountAmount: event.discounts ?? 0,
                vendorSummaries: event.vendorSummary ?? [],
            }),
        [
            baseAmount,
            event.gst,
            event.tds,
            event.serviceCharge,
            event.discounts,
            event.vendorSummary,
        ],
    );

    const items = useMemo<BillItemRow[]>(() => {
        const firstEstimate = billableEstimates[0];

        if (!firstEstimate) return [];

        return flattenEstimateItems(firstEstimate).map(line => ({
            name: getEstimateItemName(line),
            details: getEstimateItemDetails(line),
            itemType: "SAC",
            sacHsnCode: "",
            quantity: line.quantity ?? 0,
            days: line.days ?? 1,
            unit: getEstimateItemUnit(line),
            rate: getEstimateItemRate(line),
            amount: getEstimateItemAmount(line),
        }));
    }, [billableEstimates]);

    const selectedEstimate = useMemo(() => {
        const index = estimates.findIndex(
            (estimate, i) =>
                (estimate.id ?? estimate.versionTitle ?? String(i)) === selectedEstimateKey,
        );

        return index >= 0 ? estimates[index] : undefined;
    }, [estimates, selectedEstimateKey]);

    const selectedEstimateItems = useMemo(
        () => (selectedEstimate ? flattenEstimateItems(selectedEstimate) : []),
        [selectedEstimate],
    );

    // const billItems = useMemo(
    //     () =>
    //         pickItemsFromEstimate
    //             ? [...items, ...additionalItems]
    //             : items,
    //     [items, additionalItems, pickItemsFromEstimate],
    // );
    // The user can select an existing bill to view or edit.
    // When no bill is selected, the panel is ready to create a new bill.

    const existingBill = useMemo(
        () => clientBills.find(bill => bill.id === selectedBillId) ?? null,
        [clientBills, selectedBillId],
    );

    useEffect(() => {
        if (!editing || !existingBill) return;

        const savedStateCode = existingBill.stateCode ?? "";

        const savedState = indianStates.find(state => state.code === savedStateCode);

        setEditedClientDetails(previous => ({
            ...previous,
            state: savedState?.value ?? previous.state,
            stateCode: savedStateCode || previous.stateCode,

            customerType:
                existingBill.customerType ??
                client?.customerType ??
                previous.customerType ??
                "REGULAR",

            isSez: existingBill.isSez ?? client?.isSez ?? previous.isSez,

            bankName: existingBill.bankName ?? "",
            accountNumber: existingBill.accountNumber ?? "",
            ifscCode: existingBill.ifscCode ?? "",
            branch: existingBill.branch ?? "",
        }));
    }, [existingBill, editing, client]);
    useEffect(() => {
        const fetchCompanyConfig = async () => {
            try {
                const response = await fetch("/api/company-config");

                if (!response.ok) {
                    throw new Error("Failed to fetch company configuration");
                }

                const data = await response.json();
                setCompanyConfig(data);
            } catch (error) {
                console.error("Failed to load company configuration:", error);
            }
        };

        fetchCompanyConfig();
    }, []);

    useEffect(() => {
        if (!editing || !existingBill) return;

        setBillItems(
            (existingBill.items ?? []).map(item => ({
                name: item.item ?? "",
                details: item.description ?? "",
                itemType: item.itemType ?? "SAC",
                sacHsnCode: item.sacHsnCode ?? "",
                reverseChargeApplicable: item.reverseChargeApplicable ?? false,
                quantity: item.quantity ?? 0,
                days: item.days ?? 1,
                unit: item.unit ?? "nos",
                rate: item.pricePerItem ?? 0,
                amount: item.finalAmt ?? 0,
                vendor: item.vendor ?? "",
            })),
        );
    }, [existingBill, editing]);

    useEffect(() => {
        if (!editing || !existingBill) return;

        const itemTotal = Number(existingBill.billAmt) || 0;
        const discount = Number(existingBill.discount) || 0;

        const taxableAmount = Math.max(0, itemTotal - discount);

        // Get the bill's state code.
        const stateCode = String(existingBill.stateCode ?? editedClientDetails.stateCode ?? "");

        const isSez =
            editedClientDetails.customerType === "SEZ_UNIT" ||
            editedClientDetails.customerType === "SEZ_DEVELOPER";
        // Check whether GST was already saved on this bill.
        const savedCgstSgst = Number(existingBill.scgst) || 0;
        const savedIgst = Number(existingBill.isgst) || 0;

        const hasSavedGstBreakdown = savedCgstSgst > 0 || savedIgst > 0;

        let cgstPercent = 0;
        let cgstAmount = 0;

        let sgstPercent = 0;
        let sgstAmount = 0;

        let igstPercent = 0;
        let igstAmount = 0;

        if (hasSavedGstBreakdown) {
            // Preserve an existing saved GST calculation.
            cgstAmount = savedCgstSgst / 2;
            sgstAmount = savedCgstSgst / 2;
            igstAmount = savedIgst;

            cgstPercent = taxableAmount > 0 ? (cgstAmount / taxableAmount) * 100 : 0;

            sgstPercent = taxableAmount > 0 ? (sgstAmount / taxableAmount) * 100 : 0;

            igstPercent = taxableAmount > 0 ? (igstAmount / taxableAmount) * 100 : 0;
        } else if (isSez) {
            // SEZ: IGST 0%.
            igstPercent = 0;
            igstAmount = 0;
        } else if (stateCode === String(companyConfig?.stateCode ?? "")) {
            // Kerala: CGST 9% + SGST 9%.
            cgstPercent = 9;
            sgstPercent = 9;

            cgstAmount = (taxableAmount * 9) / 100;
            sgstAmount = (taxableAmount * 9) / 100;
        } else {
            // Other states: IGST 18%.
            igstPercent = 18;
            igstAmount = (taxableAmount * 18) / 100;
        }

        const gstAmount = hasSavedGstBreakdown
            ? Number(existingBill.gst) || savedCgstSgst + savedIgst
            : cgstAmount + sgstAmount + igstAmount;

        const finalAmount = hasSavedGstBreakdown
            ? Number(existingBill.totalAmt) || taxableAmount + gstAmount
            : taxableAmount + gstAmount;

        const advance = Number(existingBill.advance) || 0;
        const balance = finalAmount - advance;

        setBillBreakUpValues({
            itemTotal,
            discount,
            taxableAmount,

            gstPercent: taxableAmount > 0 ? (gstAmount / taxableAmount) * 100 : 0,

            gstAmount,
            finalAmount,
            balance,
            advance,
            outstanding: balance,

            cgstPercent,
            cgstAmount,

            sgstPercent,
            sgstAmount,

            igstPercent,
            igstAmount,
        });
    }, [
        existingBill,
        editing,
        editedClientDetails.stateCode,
        editedClientDetails.customerType,
        companyConfig?.stateCode,
    ]);

    const billNo = existingBill?.billNo ?? (eventID ? buildClientBillNumber(eventID) : "");
    const billDate = existingBill?.billDate ?? new Date().toISOString();
    const [receivedInput, setReceivedInput] = useState<string | number>(
        existingBill?.billRecivedFromClient ?? 0,
    );
    const [tdsReceivedInput, setTdsReceivedInput] = useState<string | number>(
        existingBill?.tdsPaidByClient ?? 0,
    );

    const [selectedStatus, setSelectedStatus] = useState<BillStatus>("PENDING");

    useEffect(() => {
        setSelectedStatus(normalizeBillStatus(existingBill?.status) ?? "PENDING");
    }, [existingBill]);

    const totalsRows = useMemo<BillTotalRow[]>(
        () => [
            {
                label: "Approved estimated amount (before tax)",
                value: totals.baseAmount,
                hint:
                    billableEstimates.length > 0
                        ? "Sum of the approved and merged estimate subtotals"
                        : undefined,
            },
            {
                label: `Service charge (${totals.serviceChargePercent}%)`,
                value: totals.serviceChargeAmount,
            },
            {
                label: "Discount",
                value: totals.discountAmount,
                deduction: totals.discountAmount > 0,
            },
            { label: "Taxable amount", value: totals.taxableAmount },
            {
                label: `GST (${totals.gstPercent}%)`,
                value: totals.gstAmount,
            },
            {
                label: "Amount received from client",
                value: 0,
                customValue: (
                    <input
                        type="number"
                        min="0"
                        value={receivedInput}
                        onChange={e => setReceivedInput(e.target.value)}
                        className="w-28 rounded border border-border bg-background px-2 py-1 text-right text-xs text-foreground"
                    />
                ),
            },
            {
                label: "TDS amount received from client",
                value: 0,
                customValue: (
                    <input
                        type="number"
                        min="0"
                        value={tdsReceivedInput}
                        onChange={e => setTdsReceivedInput(e.target.value)}
                        className="w-28 rounded border border-border bg-background px-2 py-1 text-right text-xs text-foreground"
                    />
                ),
            },
            {
                label: "Total client bill amount",
                value: totals.totalAmount,
                emphasis: "total",
                hint: "Taxable amount + GST − TDS",
            },
            {
                label: "Amount received",
                value: totals.receivedAmount,
                hint: "Advance received from the client",
            },
            {
                label: "Outstanding balance",
                value: totals.outstandingAmount,
                emphasis: "total",
                hint: "Total bill amount − amount received",
            },
        ],
        [billableEstimates.length, totals, receivedInput, tdsReceivedInput],
    );

    useEffect(() => {
        setReceivedInput(existingBill?.billRecivedFromClient ?? 0);
        setTdsReceivedInput(existingBill?.tdsPaidByClient ?? 0);
    }, [existingBill]);
    /** The values shown in the confirmation modal before the bill is created. */
    const formValues = useMemo<ClientBillFormValues>(() => {
        // In edit mode the modal is seeded with the values of the bill that is
        // already stored, so nothing is silently overwritten.
        if (editing && existingBill) {
            return {
                billNo: existingBill.billNo ?? billNo,
                billDate:
                    toDatePart(existingBill.billDate) || new Date().toISOString().slice(0, 10),
                event: existingBill.event ?? event.title ?? "",
                eventDate: toDatePart(existingBill.eventDate) || toDatePart(event.eventStartDate),
                clientPONumber: existingBill.clientPONumber ?? "",
                phonecompany: existingBill.phonecompany ?? client?.phone ?? "",
                estimateNo:
                    existingBill.estimateNo ??
                    billableEstimates
                        .map(estimate => estimate.versionTitle ?? estimate.id ?? "")
                        .filter(Boolean)
                        .join(", ") ??
                    event.estimateId ??
                    "",
                enquiryCordinate: existingBill.enquiryCordinate ?? event.enquiryId ?? "",
                billRecivedFromClient: String(existingBill.billRecivedFromClient ?? 0),
                tdsPaidByClient: String(existingBill.tdsPaidByClient ?? 0),
            };
        }

        return {
            billNo: "",
            billDate: toDatePart(billDate) || new Date().toISOString().slice(0, 10),
            event: event.title ?? "",
            eventDate: toDatePart(event.eventStartDate),
            clientPONumber: "",
            phonecompany: client?.phone ?? "",
            estimateNo: billableEstimates[0]?.versionTitle ?? event.estimateId ?? "",
            enquiryCordinate: event.enquiryId ?? "",
            billRecivedFromClient: "0",
            tdsPaidByClient: "0",
        };
    }, [billableEstimates, billDate, billNo, client?.phone, editing, event, existingBill]);

    const previewItems = useMemo<BillItemRow[]>(() => {
        return billItems.map((item, index) => {
            if (editingBillItemIndex === index && editingBillItemDraft) {
                return editingBillItemDraft;
            }

            return item;
        });
    }, [billItems, editingBillItemIndex, editingBillItemDraft]);

    const documentConfig = useMemo<BillDocumentConfig>(
        () => ({
            title: `Client Bill — ${event.title ?? "Event"}`,
            logo: companyConfig?.logo ?? "",
            subtitle: client?.name ?? event.client ?? "",
            billNumber: billNo,
            billDate: formatShortDate(billDate) || billDate,

            meta: [
                { label: "Client", value: client?.name ?? event.client ?? "—" },
                {
                    label: "Billing Address",
                    value: event.billingAddress ?? client?.address ?? "—",
                },
                { label: "GSTIN", value: client?.gst ?? "—" },
                { label: "PAN", value: event.pan ?? client?.pan ?? "—" },
                { label: "Event", value: event.title ?? "—" },
                { label: "Event ID", value: eventID || "—" },
                {
                    label: "Event Date",
                    value: formatShortDate(event.eventStartDate) || "—",
                },
                { label: "Venue", value: event.venue ?? event.location ?? "—" },
                {
                    label: "Estimate",
                    value:
                        billableEstimates
                            .map(estimate => estimate.versionTitle ?? estimate.id ?? "")
                            .filter(Boolean)
                            .join(", ") || "—",
                },

                ...(editing
                    ? [
                          {
                              label: "Bill Status",
                              value: BILL_STATUS_LABELS[selectedStatus],
                          },
                      ]
                    : []),
            ],
            issuer: {
                companyName: companyConfig?.companyName ?? "",
                address: companyConfig?.address ?? "",
                phone: companyConfig?.phone ?? "",
                email: "",
                gstin: companyConfig?.gstin ?? "",
                pan: companyConfig?.pan ?? "",
                state: "Kerala",
            },

            billTo: {
                name: editedClientDetails.clientName || client?.name || event.client || "",
                gstin: editedClientDetails.gst || client?.gst || "",
                pan: editedClientDetails.pan || client?.pan || event.pan || "",
                address:
                    editedClientDetails.billingAddress ||
                    client?.address ||
                    event.billingAddress ||
                    "",
            },

            invoiceDetails: {
                invoiceNumber: billNo,
                invoiceDate: formatShortDate(billDate) || billDate,
                dateOfSupply: formatShortDate(event.eventStartDate) || "—",
                reverseCharge: Object.values(billableEstimates[0]?.items ?? {})
                    .flat()
                    .some(item => item.reverseChargeApplicable === true),
                placeOfSupply: event.location || event.venue || "—",
                state: editedClientDetails.state ?? "",
                stateCode: editedClientDetails.stateCode ?? "",
                sez: editedClientDetails.isSez ? "Yes" : "No",
            },

            footer: {
    bankName: editedClientDetails.bankName ?? companyConfig?.bankName ?? "",
    accountName: "",
    accountNumber:
        editedClientDetails.accountNumber ??
        companyConfig?.bankAccountNumber ??
        "",
    ifsc: editedClientDetails.ifscCode ?? companyConfig?.bankIfscCode ?? "",
    branch: editedClientDetails.branch ?? companyConfig?.branch ?? "",
    termsAndConditions: [],
    authorizedSignatory: "",
    commonSealText: "",
    sealImage: companyConfig?.seal ?? "",
    signatureImage: companyConfig?.signature ?? "",
},
            items: previewItems.map(item => ({
                name: item.name,
                details: item.details ?? "",
                itemType: item.itemType ?? "SAC",
                sacHsnCode: item.sacHsnCode ?? "",
                reverseChargeApplicable: item.reverseChargeApplicable ?? false,
                quantity: item.quantity,
                days: item.days ?? 1,
                unit: item.unit ?? "nos",
                rate: item.rate,
                amount: item.amount,
                discount: item.discount ?? 0,
                taxableValue: item.taxableValue ?? item.amount,
                igstRate: item.igstRate ?? 0,
                igstAmount: item.igstAmount ?? 0,
                cgstRate: item.cgstRate ?? 0,
                cgstAmount: item.cgstAmount ?? 0,
                sgstRate: item.sgstRate ?? 0,
                sgstAmount: item.sgstAmount ?? 0,
                total: item.total ?? item.amount,
            })),

            summary: [
                billSummaryRow("Item Total (Before Tax)", billBreakUpValues.itemTotal, "subtotal"),

                billSummaryRow("Taxable Amount", billBreakUpValues.taxableAmount, "subtotal"),

                ...(billBreakUpValues.igstAmount > 0
                    ? [billSummaryRow(`Add: IGST (${Number(billBreakUpValues.igstPercent.toFixed(2))}%)`, billBreakUpValues.igstAmount, "tax")]
                    : []),

                ...(billBreakUpValues.cgstAmount > 0
                    ? [billSummaryRow(`Add: CGST (${Number(billBreakUpValues.cgstPercent.toFixed(2))}%)`, billBreakUpValues.cgstAmount, "tax")]
                    : []),

                ...(billBreakUpValues.sgstAmount > 0
                    ? [billSummaryRow(`Add: SGST (${Number(billBreakUpValues.sgstPercent.toFixed(2))}%)`, billBreakUpValues.sgstAmount, "tax")]
                    : []),

                billSummaryRow("Total Tax Amount", billBreakUpValues.gstAmount, "tax"),

                billSummaryRow(
                    "Total Payments & Deductions",
                    (Number(billBreakUpValues.advance) || 0) +
                        (editing
                            ? (Number(receivedInput) || 0) + (Number(tdsReceivedInput) || 0)
                            : 0),
                    "deduction",
                ),

                billSummaryRow(
                    "Total Amount After Tax",
                    billBreakUpValues.finalAmount -
                        (Number(billBreakUpValues.advance) || 0) -
                        (Number(receivedInput) || 0) -
                        (Number(tdsReceivedInput) || 0),
                    "total",
                ),

                billSummaryRow("GST on Reverse Charge", 0, "tax"),
            ],

            totalAmount: billBreakUpValues.finalAmount,

            filenameBase: `ClientBill_${toFilenameFragment(
                event.title ?? "event",
            )}_${toFilenameFragment(billNo)}`,
        }),
        [
            companyConfig,
            billableEstimates,
            billDate,
            billNo,
            client,
            event,
            eventID,
            previewItems,
            billBreakUpValues,
            receivedInput,
            tdsReceivedInput,
            editing,
            selectedBillId,
            existingBill,
            selectedStatus,
            editedClientDetails,
        ],
    );

    const handleOpenEstimatePicker = () => {
        setDraftEstimateItemIndexes(selectedEstimateItemIndexes);
        setDraftAdditionalItems(
            additionalItems.map(item => ({
                name: item.name,
                details: item.details ?? "",
                itemType: item.itemType ?? "SAC",
                sacHsnCode: item.sacHsnCode ?? "",
                quantity: item.quantity,
                days: item.days ?? 1,
                unit: item.unit ?? "nos",
                rate: item.rate,
                amount: item.amount,
            })),
        );
        setEstimatePickerOpen(true);
    };

    const handleCreateBill = () => {
        setSelectedBillId(null);
        setEditing(false);
       setEditedClientDetails(previous => ({
    ...previous,
    state: "",
    stateCode: "",
    customerType: "",
    isSez: false,

    // Reset bank details to company configuration defaults
    bankName: companyConfig?.bankName ?? "",
    accountNumber: companyConfig?.bankAccountNumber ?? "",
    ifscCode: companyConfig?.bankIfscCode ?? "",
    branch: companyConfig?.branch ?? "",
}));
        // Reset estimate selection
        setPickItemsFromEstimate(false);
        setEstimatePickerOpen(false);
        setSelectedEstimateItemIndexes([]);
        setAdditionalItems([]);

        // Reset temporary item states
        setDraftEstimateItemIndexes([]);
        setDraftAdditionalItems([]);

        setEditingBillItemIndex(null);
        setEditingBillItemDraft(null);

        // Reset payment fields
        setReceivedInput(0);
        setTdsReceivedInput(0);
        setSelectedStatus("PENDING");

        // Load only the first estimate's items.
        // If there is no estimate, this will be empty.
        setBillItems(items);

        // Reset previous bill amounts
        setBillBreakUpValues({
            itemTotal: 0,
            gstPercent: 0,
            discount: 0,
            taxableAmount: 0,

            cgstPercent: 9,
            cgstAmount: 0,
            sgstPercent: 9,
            sgstAmount: 0,
            igstPercent: 0,
            igstAmount: 0,

            gstAmount: 0,
            finalAmount: 0,
            balance: 0,
            advance: 0,
            outstanding: 0,
        });
    };

    const handleToggleEstimateItem = (index: number) => {
        setDraftEstimateItemIndexes(previous =>
            previous.includes(index)
                ? previous.filter(itemIndex => itemIndex !== index)
                : [...previous, index],
        );
    };

    const handleAddManualItem = () => {
        setDraftAdditionalItems(previous => [
            ...previous,
            {
                name: "",
                details: "",
                itemType: "SAC",
                sacHsnCode: "",
                quantity: 1,
                days: 1,
                unit: "nos",
                rate: 0,
                amount: 0,
            },
        ]);
    };

    const handleUpdateManualItem = (
        index: number,
        field:
            | "name"
            | "details"
            | "itemType"
            | "sacHsnCode"
            | "quantity"
            | "days"
            | "unit"
            | "rate",
        value: string | number,
    ) => {
        setDraftAdditionalItems(previous =>
            previous.map((item, i) => {
                if (i !== index) return item;

                const updated = {
                    ...item,
                    [field]:
                        field === "quantity" || field === "days" || field === "rate"
                            ? Number(value) || 0
                            : value,
                    ...(field === "itemType" ? { sacHsnCode: "" } : {}),
                };

                return {
                    ...updated,
                    amount: updated.quantity * updated.days * updated.rate,
                };
            }),
        );
    };

    useEffect(() => {
        // Do not change GST defaults while editing an existing bill
        if (existingBill) return;

        // No GST until State and Customer Type are selected
        if (!editedClientDetails.stateCode || !editedClientDetails.customerType) {
            setBillBreakUpValues(previous => {
                const updated = {
                    ...previous,
                    cgstPercent: 0,
                    cgstAmount: 0,
                    sgstPercent: 0,
                    sgstAmount: 0,
                    igstPercent: 0,
                    igstAmount: 0,
                };

                return recalculateCreateBill(
                    updated,
                    Math.max(0, updated.itemTotal - updated.discount),
                );
            });

            return;
        }

        const isSameState =
            Boolean(companyConfig?.stateCode) &&
            editedClientDetails.stateCode === String(companyConfig?.stateCode ?? "");

        const isSez =
            editedClientDetails.customerType === "SEZ_UNIT" ||
            editedClientDetails.customerType === "SEZ_DEVELOPER";

        setBillBreakUpValues(previous => {
            const updated = {
                ...previous,
                cgstPercent: isSameState && !isSez ? 9 : 0,
                sgstPercent: isSameState && !isSez ? 9 : 0,
                igstPercent: isSez ? 0 : isSameState ? 0 : 18,
            };

            return recalculateCreateBill(
                updated,
                Math.max(0, updated.itemTotal - updated.discount),
            );
        });
    }, [
        editedClientDetails.stateCode,
        editedClientDetails.customerType,
        companyConfig?.stateCode,
        existingBill,
    ]);
    const createBillIsSameState =
        editedClientDetails.stateCode === String(companyConfig?.stateCode ?? "");

    const createBillIsSez =
        editedClientDetails.customerType === "SEZ_UNIT" ||
        editedClientDetails.customerType === "SEZ_DEVELOPER";

    const createBillIsIntraState = createBillIsSameState && !createBillIsSez;

    const hasCreateBillTaxSelection =
        Boolean(editedClientDetails.stateCode) && Boolean(editedClientDetails.customerType);

    // Recalculate all GST and bill totals from the current values.

    const recalculateCreateBill = (values: typeof billBreakUpValues, taxableAmount: number) => {
        const taxable = Math.max(0, taxableAmount);

        let cgstAmount = 0;
        let sgstAmount = 0;
        let igstAmount = 0;

        if (!hasCreateBillTaxSelection) {
            cgstAmount = 0;
            sgstAmount = 0;
            igstAmount = 0;
        } else if (createBillIsIntraState) {
            cgstAmount = (taxable * values.cgstPercent) / 100;
            sgstAmount = (taxable * values.sgstPercent) / 100;
        } else {
            igstAmount = (taxable * values.igstPercent) / 100;
        }

        const gstAmount = cgstAmount + sgstAmount + igstAmount;
        const finalAmount = taxable + gstAmount;
        const advance = Number(values.advance) || 0;
        const outstanding = Math.max(0, finalAmount - advance);

        return {
            ...values,
            taxableAmount: taxable,
            cgstAmount,
            sgstAmount,
            igstAmount,
            gstAmount,
            finalAmount,
            balance: outstanding,
            outstanding,
        };
    };

    // Update the default GST rates when the client's state or SEZ status changes.

    useEffect(() => {
        if (existingBill) return;

        // If State or Customer Type is not selected, keep GST at 0.
        if (!hasCreateBillTaxSelection) {
            setBillBreakUpValues(previous => {
                const updated = {
                    ...previous,
                    cgstPercent: 0,
                    cgstAmount: 0,
                    sgstPercent: 0,
                    sgstAmount: 0,
                    igstPercent: 0,
                    igstAmount: 0,
                };

                return recalculateCreateBill(
                    updated,
                    Math.max(0, updated.itemTotal - updated.discount),
                );
            });

            return;
        }

        // Apply the existing GST defaults after both selections are made.
        setBillBreakUpValues(previous => {
            const updated = {
                ...previous,
                cgstPercent: createBillIsIntraState ? 9 : 0,
                sgstPercent: createBillIsIntraState ? 9 : 0,
                igstPercent: createBillIsSez ? 0 : createBillIsIntraState ? 0 : 18,
            };

            return recalculateCreateBill(
                updated,
                Math.max(0, updated.itemTotal - updated.discount),
            );
        });
    }, [
        editedClientDetails.stateCode,
        editedClientDetails.customerType,
        companyConfig?.stateCode,
        existingBill,
    ]);
    // Update Item Total when bill items change.
    useEffect(() => {
        if (existingBill) return;

        const itemTotal = previewItems.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

        setBillBreakUpValues(previous => {
            const updated = {
                ...previous,
                itemTotal,
            };

            return recalculateCreateBill(updated, Math.max(0, itemTotal - updated.discount));
        });
    }, [previewItems, existingBill]);

    const handleBillBreakUpChange = (field: keyof typeof billBreakUpValues, value: string) => {
        const amount = Number(value) || 0;


        // CREATE BILL calculation
        if (!existingBill) {
            setBillBreakUpValues(previous => {
                const next = { ...previous };

                switch (field) {
                    case "itemTotal":
                        next.itemTotal = amount;
                        return recalculateCreateBill(next, amount - next.discount);

                    case "discount":
                        next.discount = amount;
                        return recalculateCreateBill(next, next.itemTotal - amount);

                    case "taxableAmount":
                        next.discount = next.itemTotal - amount;
                        return recalculateCreateBill(next, amount);

                    case "cgstPercent":
                        next.cgstPercent = amount;
                        return recalculateCreateBill(next, next.taxableAmount);

                    case "sgstPercent":
                        next.sgstPercent = amount;
                        return recalculateCreateBill(next, next.taxableAmount);

                    case "igstPercent":
                        next.igstPercent = amount;
                        return recalculateCreateBill(next, next.taxableAmount);

                    case "cgstAmount":
                        next.cgstPercent =
                            next.taxableAmount > 0 ? (amount / next.taxableAmount) * 100 : 0;
                        return recalculateCreateBill(next, next.taxableAmount);

                    case "sgstAmount":
                        next.sgstPercent =
                            next.taxableAmount > 0 ? (amount / next.taxableAmount) * 100 : 0;
                        return recalculateCreateBill(next, next.taxableAmount);

                    case "igstAmount":
                        next.igstPercent =
                            next.taxableAmount > 0 ? (amount / next.taxableAmount) * 100 : 0;
                        return recalculateCreateBill(next, next.taxableAmount);

                    case "gstAmount": {
                        // Split total GST equally for intra-state bills.
                        if (createBillIsIntraState) {
                            next.cgstAmount = amount / 2;
                            next.sgstAmount = amount / 2;
                            next.cgstPercent =
                                next.taxableAmount > 0
                                    ? (next.cgstAmount / next.taxableAmount) * 100
                                    : 0;
                            next.sgstPercent =
                                next.taxableAmount > 0
                                    ? (next.sgstAmount / next.taxableAmount) * 100
                                    : 0;
                        } else {
                            next.igstAmount = amount;
                            next.igstPercent =
                                next.taxableAmount > 0 ? (amount / next.taxableAmount) * 100 : 0;
                        }

                        next.gstAmount = amount;
                        next.finalAmount = next.taxableAmount + amount;
                        next.balance = Math.max(0, next.finalAmount - (Number(next.advance) || 0));
                        next.outstanding = next.balance;

                        return next;
                    }

                    case "finalAmount": {
                        const newGST = Math.max(0, amount - next.taxableAmount);

                        if (createBillIsIntraState) {
                            next.cgstAmount = newGST / 2;
                            next.sgstAmount = newGST / 2;
                            next.cgstPercent =
                                next.taxableAmount > 0
                                    ? (next.cgstAmount / next.taxableAmount) * 100
                                    : 0;
                            next.sgstPercent =
                                next.taxableAmount > 0
                                    ? (next.sgstAmount / next.taxableAmount) * 100
                                    : 0;
                        } else {
                            next.igstAmount = newGST;
                            next.igstPercent =
                                next.taxableAmount > 0 ? (newGST / next.taxableAmount) * 100 : 0;
                        }

                        next.gstAmount = newGST;
                        next.finalAmount = amount;
                        next.balance = Math.max(0, amount - (Number(next.advance) || 0));
                        next.outstanding = next.balance;
                        return next;
                    }

                    case "outstanding":
                        next.advance = Math.max(0, next.finalAmount - amount);
                        next.balance = amount;
                        next.outstanding = amount;
                        return next;

                    case "advance":
                        next.advance = amount;
                        next.balance = Math.max(0, next.finalAmount - amount);
                        next.outstanding = next.balance;
                        return next;

                    case "balance":
                        next.balance = Math.max(0, next.finalAmount - (Number(next.advance) || 0));
                        next.outstanding = next.balance;
                        return next;

                    default:
                        return next;
                }
            });

            return;
        }

        // EDIT BILL: preserve your existing calculation logic below.
        setBillBreakUpValues(previous => {
            const next = { ...previous };

            switch (field) {
                case "itemTotal":
                    next.itemTotal = amount;
                    return recalculateCreateBill(next, amount - next.discount);

                case "discount":
                    next.discount = amount;
                    return recalculateCreateBill(next, next.itemTotal - amount);

                case "taxableAmount":
                    next.discount = next.itemTotal - amount;
                    return recalculateCreateBill(next, amount);

                case "gstPercent":
                    if (createBillIsIntraState) {
                        next.cgstPercent = amount / 2;
                        next.sgstPercent = amount / 2;
                    } else {
                        next.igstPercent = amount;
                    }
                    return recalculateCreateBill(next, next.taxableAmount);

                case "cgstPercent":
                case "sgstPercent":
                case "igstPercent":
                    next[field] = amount;
                    return recalculateCreateBill(next, next.taxableAmount);

                case "cgstAmount":
                case "sgstAmount":
                case "igstAmount":
                    next[
                        field === "cgstAmount"
                            ? "cgstPercent"
                            : field === "sgstAmount"
                              ? "sgstPercent"
                              : "igstPercent"
                    ] = next.taxableAmount > 0 ? (amount / next.taxableAmount) * 100 : 0;

                    return recalculateCreateBill(next, next.taxableAmount);

                case "gstAmount":
                    if (createBillIsIntraState) {
                        next.cgstPercent =
                            next.taxableAmount > 0 ? (amount / 2 / next.taxableAmount) * 100 : 0;
                        next.sgstPercent = next.cgstPercent;
                    } else {
                        next.igstPercent =
                            next.taxableAmount > 0 ? (amount / next.taxableAmount) * 100 : 0;
                    }
                    return recalculateCreateBill(next, next.taxableAmount);

                case "finalAmount": {
                    const newGST = Math.max(0, amount - next.taxableAmount);

                    if (createBillIsIntraState) {
                        next.cgstPercent =
                            next.taxableAmount > 0 ? (newGST / 2 / next.taxableAmount) * 100 : 0;
                        next.sgstPercent = next.cgstPercent;
                    } else {
                        next.igstPercent =
                            next.taxableAmount > 0 ? (newGST / next.taxableAmount) * 100 : 0;
                    }

                    return recalculateCreateBill(next, next.taxableAmount);
                }

                case "advance":
                    next.advance = amount;
                    return recalculateCreateBill(next, next.taxableAmount);

                case "balance":
                    next.balance = amount;
                    next.outstanding = amount - next.advance;
                    return next;

                case "outstanding":
                    next.advance = next.finalAmount - amount;
                    return recalculateCreateBill(next, next.taxableAmount);

                default:
                    return next;
            }
        });
    };

    const billBreakUp = billBreakUpValues;

    const creatingOutstanding = Math.max(
        0,
        (Number(billBreakUpValues.finalAmount) || 0) - (Number(billBreakUpValues.advance) || 0),
    );

    const editingOutstanding = Math.max(
        0,
        (Number(billBreakUpValues.finalAmount) || 0) -
            (Number(billBreakUpValues.advance) || 0) -
            (Number(receivedInput) || 0) -
            (Number(tdsReceivedInput) || 0),
    );
    const billBreakUpRows: {
        label: string;
        value: number;
        key: keyof typeof billBreakUpValues;
        highlight?: boolean;
    }[] = [
        {
            label: "Item Total",
            value: billBreakUp.itemTotal,
            key: "itemTotal",
        },
        {
            label: "Discount",
            value: billBreakUp.discount,
            key: "discount",
        },
        {
            label: "Taxable Amount",
            value: billBreakUp.taxableAmount,
            key: "taxableAmount",
        },

        ...(createBillIsIntraState
            ? [
                  {
                      label: "CGST (%)",
                      value: billBreakUp.cgstPercent,
                      key: "cgstPercent" as const,
                  },
                  {
                      label: "CGST Amount",
                      value: billBreakUp.cgstAmount,
                      key: "cgstAmount" as const,
                  },
                  {
                      label: "SGST (%)",
                      value: billBreakUp.sgstPercent,
                      key: "sgstPercent" as const,
                  },
                  {
                      label: "SGST Amount",
                      value: billBreakUp.sgstAmount,
                      key: "sgstAmount" as const,
                  },
              ]
            : [
                  {
                      label: "IGST (%)",
                      value: billBreakUp.igstPercent,
                      key: "igstPercent" as const,
                  },
                  {
                      label: "IGST Amount",
                      value: billBreakUp.igstAmount,
                      key: "igstAmount" as const,
                  },
              ]),

        {
            label: "Total GST",
            value: billBreakUp.gstAmount,
            key: "gstAmount",
        },
        {
            label: "Final Amount",
            value: billBreakUp.finalAmount,
            key: "finalAmount",
            highlight: true,
        },
        {
            label: "Advance",
            value: billBreakUp.advance,
            key: "advance",
        },
        {
            label: "Outstanding Balance",
            value: editingOutstanding,
            key: "outstanding",

            highlight: true,
        },
    ];
    const isSameState =
        Boolean(companyConfig?.stateCode) &&
        editedClientDetails.stateCode === String(companyConfig?.stateCode ?? "");

    const isSez =
        editedClientDetails.customerType === "SEZ_UNIT" ||
        editedClientDetails.customerType === "SEZ_DEVELOPER";

    const createBillBreakUpRows: {
        label: string;
        value: number;
        key: keyof typeof billBreakUpValues;
        readOnly?: boolean;
        highlight?: boolean;
    }[] = [
        {
            label: "Item Total",
            value: billBreakUpValues.itemTotal,
            key: "itemTotal",
        },
        {
            label: "Discount",
            value: billBreakUpValues.discount,
            key: "discount",
        },
        {
            label: "Taxable Amount",
            value: billBreakUpValues.taxableAmount,
            key: "taxableAmount",
        },

        ...(isSameState && !isSez
            ? [
                  {
                      label: "CGST (%)",
                      value:Number(billBreakUpValues.cgstPercent.toFixed(2)),
                      key: "cgstPercent" as const,
                  },
                  {
                      label: "CGST Amount",
                      value: billBreakUpValues.cgstAmount,
                      key: "cgstAmount" as const,
                      readOnly: true,
                  },
                  {
                      label: "SGST (%)",
                      value:Number(billBreakUpValues.sgstPercent.toFixed(2)),
                      key: "sgstPercent" as const,
                  },
                  {
                      label: "SGST Amount",
                      value: billBreakUpValues.sgstAmount,
                      key: "sgstAmount" as const,
                  },
              ]
            : [
                  {
                      label: "IGST (%)",
                      value:Number(billBreakUpValues.igstPercent.toFixed(2)),
                      key: "igstPercent" as const,
                  },
                  {
                      label: "IGST Amount",
                      value: billBreakUpValues.igstAmount,
                      key: "igstAmount" as const,
                  },
              ]),

        {
            label: "Total GST",
            value: billBreakUpValues.gstAmount,
            key: "gstAmount",
        },
        {
            label: "Final Amount",
            value: billBreakUpValues.finalAmount,
            key: "finalAmount",
            readOnly: true,
            highlight: true,
        },
        {
            label: "Advance Amount",
            value: billBreakUpValues.advance,
            key: "advance",
        },
        {
            label: "Outstanding Balance",
            value: creatingOutstanding,
            key: "outstanding",
            readOnly: true,
            highlight: true,
        },
    ];

    const handleRemoveManualItem = (index: number) => {
        setDraftAdditionalItems(previous => previous.filter((_, i) => i !== index));
    };

    const handleConfirmEstimateSelection = () => {
        const validManualItems = draftAdditionalItems.filter(item => item.name.trim() !== "");

        if (draftEstimateItemIndexes.length === 0 && validManualItems.length === 0) {
            return;
        }

        // Find only newly selected estimate items.
        const newlySelectedIndexes = draftEstimateItemIndexes.filter(
            index => !selectedEstimateItemIndexes.includes(index),
        );

        setSelectedEstimateItemIndexes(draftEstimateItemIndexes);

        const selectedItems: BillItemRow[] = newlySelectedIndexes
            .map(index => selectedEstimateItems[index])
            .filter(Boolean)
            .map(line => ({
                name: getEstimateItemName(line),
                details: getEstimateItemDetails(line),
                itemType: "SAC" as const,
                sacHsnCode: "",
                quantity: line.quantity ?? 0,
                days: line.days ?? 1,
                unit: getEstimateItemUnit(line),
                rate: getEstimateItemRate(line),
                amount: getEstimateItemAmount(line),
                vendor: line.vendor ?? "",
            }));

        const manualItems: BillItemRow[] = validManualItems.map(item => ({
            ...item,
            amount: item.quantity * item.days * item.rate,
        }));

        // Add only newly entered manual items.
        const newManualItems = manualItems.slice(additionalItems.length);

        setAdditionalItems(manualItems);

        // Preserve existing estimate items and append newly selected items.
        setBillItems(previous => [...previous, ...selectedItems, ...newManualItems]);

        setEstimatePickerOpen(false);
    };

    const handleConfirm = async (values: ClientBillFormValues) => {
        // 1. Update Client Master details first
        if (client?.id) {
            const clientValues: ClientFormData = {
                name: editedClientDetails.clientName,
                email: client.email ?? "",
                phone: editedClientDetails.phone,
                address: editedClientDetails.billingAddress,
                poc: editedClientDetails.contact,
                gst: editedClientDetails.gst,
                pan: editedClientDetails.pan,
                gstCertificate: client.gstCertificate ?? "",
                clientType: client.clientType ?? "OTHER",
                state: editedClientDetails.state,
                stateCode: editedClientDetails.stateCode,
                customerType: editedClientDetails.customerType,
                isSez:
                    editedClientDetails.customerType === "SEZ_UNIT" ||
                    editedClientDetails.customerType === "SEZ_DEVELOPER",
            };

            await updateClient(client.id, clientValues);
        }

        // 2. Keep your existing bill payload
        const body: Partial<ClientBill> = {
            estimateNo: values.estimateNo,
            enquiryCordinate: values.enquiryCordinate,
            phonecompany: values.phonecompany,
            event: values.event,
            eventDate: toLocalDateTime(values.eventDate),
            clientPONumber: values.clientPONumber,
            billNo: values.billNo,
            billDate: toLocalDateTime(values.billDate) ?? new Date().toISOString(),
            billAmt: billBreakUpValues.itemTotal,
            gst: billBreakUpValues.gstAmount,
            stateCode: editedClientDetails.stateCode,
            customerType: editedClientDetails.customerType,
            isSez:
                editedClientDetails.customerType === "SEZ_UNIT" ||
                editedClientDetails.customerType === "SEZ_DEVELOPER",
            isgst: billBreakUpValues.igstAmount,
            scgst: billBreakUpValues.cgstAmount + billBreakUpValues.sgstAmount,
            totalAmt: billBreakUpValues.finalAmount,
            discount: billBreakUpValues.discount,
            balance: editing ? editingOutstanding : creatingOutstanding,
            advance: billBreakUpValues.advance,
            billRecivedFromClient: Number(receivedInput) || 0,
            tdsPaidByClient: Number(tdsReceivedInput) || 0,
            poAmt: totals.baseAmount,
            tdsPayable: profitAndLoss.totalVendorTds,
            reverseCredit: 0,
            profit: profitAndLoss.profit,
            netHand: profitAndLoss.netHand,
            status: editing && existingBill ? selectedStatus : "PENDING",
// Company bank details saved separately for each bill
bankName: editedClientDetails.bankName || companyConfig?.bankName || "",
accountNumber:
    editedClientDetails.accountNumber ||
    companyConfig?.bankAccountNumber ||
    "",
ifscCode:
    editedClientDetails.ifscCode ||
    companyConfig?.bankIfscCode ||
    "",
branch: editedClientDetails.branch || companyConfig?.branch || "",
            items: previewItems.map(item => ({
                item: item.name,
                description: item.details ?? "",
                itemType: item.itemType ?? "SAC",
                sacHsnCode: item.sacHsnCode ?? "",
                reverseChargeApplicable: item.reverseChargeApplicable ?? false,
                quantity: item.quantity,
                days: item.days ?? 1,
                pricePerItem: item.rate,
                finalAmt: item.quantity * (item.days ?? 1) * item.rate,
                unit: item.unit ?? "nos",
                vendor: item.vendor ?? "",
            })),
        };

        // 3. Save the bill
        if (editing && existingBill) {
            return onEdit(existingBill, body);
        }

        return onGenerate(body);
    };

    const handleSaveBill = async () => {
        const saved = await handleConfirm(formValues);

        if (saved) {
            setConfirmOpen(false);
            setShowBillForm(false);
        }
    };
    const handleDelete = async () => {
        if (!existingBill) return;

        const deleted = await onDelete(existingBill);

        if (deleted) {
            setDeleteOpen(false);
            setSelectedBillId(null);
        }
    };

    if (loading) {
        return (
            <div className="flex h-56 items-center justify-center">
                <Loading />
            </div>
        );
    }

    return (
        <div className="space-y-5">
            {!showBillForm && (
                <section className="rounded-lg border border-border bg-surface p-4">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h3 className="text-sm font-semibold text-foreground">Client Bills</h3>
                            <p className="mt-1 text-xs text-muted-foreground">
                                All bills created for this event
                            </p>
                        </div>

                        <Button
                            size="sm"
                            icon={<Receipt size={14} />}
                            disabled={!canGenerate || generating || updating}
                            isLoading={generating}
                            onClick={() => {
                                handleCreateBill();
                                setShowBillForm(true);
                            }}
                        >
                            Create Client Bill
                        </Button>
                    </div>

                    {clientBills.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-border p-6 text-center">
                            <p className="text-sm text-muted-foreground">
                                No client bills created for this event yet.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead>
                                    <tr className="border-b border-border text-muted-foreground">
                                        <th className="px-3 py-3 font-medium">Bill Number</th>
                                        <th className="px-3 py-3 font-medium">Bill Date</th>
                                        <th className="px-3 py-3 text-right font-medium">
                                            Bill Amount
                                        </th>
                                        <th className="px-3 py-3 font-medium">Status</th>
                                        <th className="px-3 py-3 text-center font-medium">
                                            Actions
                                        </th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {clientBills.map(bill => (
                                        <tr key={bill.id} className="border-b border-border">
                                            <td className="px-3 py-3 font-medium text-foreground">
                                                {bill.billNo || "—"}
                                            </td>

                                            <td className="px-3 py-3 text-muted-foreground">
                                                {formatShortDate(bill.billDate) || "—"}
                                            </td>

                                            <td className="px-3 py-3 text-right font-medium text-foreground">
                                                ₹
                                                {(Number(bill.balance) || 0).toLocaleString(
                                                    "en-IN",
                                                    {
                                                        minimumFractionDigits: 2,
                                                        maximumFractionDigits: 2,
                                                    },
                                                )}
                                            </td>
                                            <td className="px-3 py-3">
                                                <Badge variant="default">
                                                    {bill.status || "UNPAID"}
                                                </Badge>
                                            </td>
                                            {/* listing page preview */}
                                            <td className="px-3 py-3">
                                                <div className="flex justify-center gap-2">
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => {
                                                            setSelectedBillId(bill.id ?? null);
                                                            setEditing(true);
                                                            setPreviewOpen(true);
                                                        }}
                                                    >
                                                        <Eye size={14} />
                                                        View
                                                    </Button>

                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => {
                                                            setSelectedBillId(bill.id ?? null);
                                                            setEditing(true);
                                                            setShowBillForm(true);
                                                        }}
                                                    >
                                                        <Pencil size={14} />
                                                        Edit
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => {
                                                            setSelectedBillId(bill.id ?? null);
                                                            setDeleteOpen(true);
                                                        }}
                                                        disabled={deleting}
                                                    >
                                                        <Trash2 size={14} />
                                                        Delete
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            )}

            {showBillForm && (
                <ClientBillFormComponent
                    onBack={() => setShowBillForm(false)}
                    onClientDetailsChange={details => {
                        setEditedClientDetails(previous => ({
                            ...previous,
                            ...details,
                        }));
                    }}
                    clientName={editedClientDetails.clientName}
                    gst={editedClientDetails.gst}
                    pan={editedClientDetails.pan}
                    contact={editedClientDetails.contact}
                    phone={editedClientDetails.phone}
                    billingAddress={editedClientDetails.billingAddress}
                    clientState={editedClientDetails.state}
                    clientStateCode={editedClientDetails.stateCode}
                    clientIsSez={
                        editedClientDetails.customerType === "SEZ_UNIT" ||
                        editedClientDetails.customerType === "SEZ_DEVELOPER"
                    }
                    customerType={editedClientDetails.customerType}
                    // Company bank details
                   bankName={editedClientDetails.bankName || companyConfig?.bankName || ""}
accountNumber={
    editedClientDetails.accountNumber ||
    companyConfig?.bankAccountNumber ||
    ""
}
ifscCode={
    editedClientDetails.ifscCode ||
    companyConfig?.bankIfscCode ||
    ""
}
branch={editedClientDetails.branch || companyConfig?.branch || ""}
                    onTaxDetailsChange={setTaxDetails}
                >
                    <section className="rounded-lg border border-border bg-surface p-4">
                        <div className="flex items-center gap-2">
                            <input
                                id="pick-estimate-items"
                                type="checkbox"
                                checked={pickItemsFromEstimate}
                                onChange={e => {
                                    const checked = e.target.checked;
                                    setPickItemsFromEstimate(checked);
                                    setEstimatePickerOpen(false);

                                    if (!checked) {
                                        setAdditionalItems([]);
                                        setSelectedEstimateItemIndexes([]);
                                        setDraftEstimateItemIndexes([]);
                                        setBillItems(items);
                                    }
                                }}
                                className="h-4 w-4"
                            />

                            <label
                                htmlFor="pick-estimate-items"
                                className="text-sm font-medium text-foreground"
                            >
                                Pick Bill Items from Estimate
                            </label>
                        </div>

                        {pickItemsFromEstimate && (
                            <div className="mt-3 flex flex-wrap items-center gap-3">
                                <select
                                    value={selectedEstimateKey}
                                    onChange={e => {
                                        setSelectedEstimateKey(e.target.value);
                                        setSelectedEstimateItemIndexes([]);
                                        setDraftEstimateItemIndexes([]);
                                        setAdditionalItems([]);
                                    }}
                                    className="min-w-[220px] rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                                >
                                    {estimates.map((estimate, index) => {
                                        const key =
                                            estimate.id ?? estimate.versionTitle ?? String(index);

                                        return (
                                            <option key={key} value={key}>
                                                {estimate.versionTitle ??
                                                    estimate.title ??
                                                    `Estimate ${index + 1}`}
                                            </option>
                                        );
                                    })}
                                </select>

                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={handleOpenEstimatePicker}
                                    disabled={!selectedEstimate}
                                >
                                    Choose items
                                </Button>
                            </div>
                        )}

                        {pickItemsFromEstimate && additionalItems.length > 0 && (
                            <p className="mt-2 text-xs text-muted-foreground">
                                {additionalItems.length} additional item(s) added.
                            </p>
                        )}
                    </section>

                    <section className="space-y-3 rounded-xl border border-border bg-surface p-5 shadow-sm">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-semibold text-foreground">
                                Bill Items Summary
                            </h3>

                            <Button type="button" size="sm" onClick={handleAddBillItem}>
                                + Add New Item
                            </Button>
                        </div>

                        <div className="overflow-x-auto rounded-lg border border-border">
                            <table className="w-full min-w-[850px] text-sm">
                                <thead className="bg-muted/50">
                                    <tr className="border-b border-border">
                                        <th className="px-3 py-3 text-left">Item</th>
                                        <th className="px-3 py-3 text-left">Description</th>
                                        <th className="px-3 py-3 text-left">Item Type</th>
                                        <th className="px-3 py-3 text-left">SAC / HSN Code</th>
                                        <th className="px-3 py-3 text-right">Quantity</th>
                                        <th className="px-3 py-3 text-right">Days</th>
                                        <th className="px-3 py-3 text-left">Unit</th>
                                        <th className="px-3 py-3 text-right">Rate</th>
                                        <th className="px-3 py-3 text-right">Amount</th>
                                        <th className="px-3 py-3 text-center">Actions</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {billItems.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={8}
                                                className="px-3 py-6 text-center text-muted-foreground"
                                            >
                                                No bill items added yet.
                                            </td>
                                        </tr>
                                    ) : (
                                        billItems.map((item, index) => {
                                            const isEditing = editingBillItemIndex === index;
                                            const currentItem = isEditing
                                                ? editingBillItemDraft
                                                : item;

                                            if (!currentItem) return null;

                                            return (
                                                <tr
                                                    key={index}
                                                    onDragOver={e => {
                                                        if (draggedCode) {
                                                            e.preventDefault();
                                                            e.dataTransfer.dropEffect = "copy";
                                                        }
                                                    }}
                                                    onDrop={e => {
                                                        e.preventDefault();
                                                        handleCodeDrop(index);
                                                    }}
                                                    className="border-b border-border last:border-0"
                                                >
                                                    <td className="px-3 py-3">
                                                        {isEditing ? (
                                                            <input
                                                                className="w-32 rounded border border-border bg-background px-2 py-1"
                                                                value={currentItem.name}
                                                                onChange={e =>
                                                                    handleUpdateBillItem(
                                                                        "name",
                                                                        e.target.value,
                                                                    )
                                                                }
                                                            />
                                                        ) : (
                                                            item.name
                                                        )}
                                                    </td>

                                                    <td className="px-3 py-3">
                                                        {isEditing ? (
                                                            <input
                                                                className="w-40 rounded border border-border bg-background px-2 py-1"
                                                                value={currentItem.details ?? ""}
                                                                onChange={e =>
                                                                    handleUpdateBillItem(
                                                                        "details",
                                                                        e.target.value,
                                                                    )
                                                                }
                                                            />
                                                        ) : (
                                                            item.details || "-"
                                                        )}
                                                    </td>
                                                    {/* Item Type */}
                                                    <td className="px-3 py-3">
                                                        <select
                                                            value={currentItem.itemType ?? "SAC"}
                                                            onChange={e =>
                                                                handleUpdateItemCode(
                                                                    index,
                                                                    "itemType",
                                                                    e.target.value,
                                                                )
                                                            }
                                                            className="w-24 rounded border border-border bg-background px-2 py-1 text-sm"
                                                        >
                                                            <option value="SAC">SAC</option>
                                                            <option value="HSN">HSN</option>
                                                        </select>
                                                    </td>

                                                    {/* SAC / HSN Code */}
                                                    <td className="px-3 py-3">
                                                        <div className="flex items-center gap-1">
                                                            <input
                                                                type="text"
                                                                value={currentItem.sacHsnCode ?? ""}
                                                                onChange={e =>
                                                                    handleUpdateItemCode(
                                                                        index,
                                                                        "sacHsnCode",
                                                                        e.target.value,
                                                                    )
                                                                }
                                                                placeholder={
                                                                    (currentItem.itemType ??
                                                                        "SAC") === "SAC"
                                                                        ? "SAC code"
                                                                        : "HSN code"
                                                                }
                                                                className="w-28 rounded border border-border bg-background px-2 py-1 text-sm"
                                                            />

                                                            <button
                                                                type="button"
                                                                draggable={Boolean(
                                                                    currentItem.sacHsnCode?.trim(),
                                                                )}
                                                                onDragStart={e => {
                                                                    if (
                                                                        !currentItem.sacHsnCode?.trim()
                                                                    ) {
                                                                        e.preventDefault();
                                                                        return;
                                                                    }

                                                                    setDraggedCode({
                                                                        sourceIndex: index,
                                                                        code: currentItem.sacHsnCode,
                                                                        itemType:
                                                                            currentItem.itemType ??
                                                                            "SAC",
                                                                    });

                                                                    e.dataTransfer.effectAllowed =
                                                                        "copy";
                                                                    e.dataTransfer.setData(
                                                                        "text/plain",
                                                                        currentItem.sacHsnCode,
                                                                    );
                                                                }}
                                                                onDragEnd={() =>
                                                                    setDraggedCode(null)
                                                                }
                                                                title="Drag down to copy this code"
                                                                className="cursor-grab rounded px-1 text-lg text-muted-foreground hover:bg-muted active:cursor-grabbing"
                                                            >
                                                                ⋮⋮
                                                            </button>
                                                        </div>
                                                    </td>
                                                   <td className="px-3 py-3 text-right">
    {currentItem.unit?.trim() === "Lump Sum" ? (
        <span className="text-gray-400">—</span>
    ) : isEditing ? (
        <input
            type="number"
            min="0"
            className="w-16 rounded border border-border bg-background px-2 py-1 text-right"
            value={currentItem.quantity}
            onFocus={e => e.target.select()}
            onChange={e =>
                handleUpdateBillItem(
                    "quantity",
                    Number(e.target.value),
                )
            }
        />
    ) : (
        item.quantity
    )}
</td>

                                                    <td className="px-3 py-3 text-right">
                                                        {isEditing ? (
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                className="w-16 rounded border border-border bg-background px-2 py-1 text-right"
                                                                value={currentItem.days ?? 1}
                                                                onFocus={e => e.target.select()}
                                                                onChange={e =>
                                                                    handleUpdateBillItem(
                                                                        "days",
                                                                        Number(e.target.value),
                                                                    )
                                                                }
                                                            />
                                                        ) : (
                                                            item.days
                                                        )}
                                                    </td>

                                                    <td className="px-3 py-3">
                                                        {isEditing ? (
    <InlineUnitSelect
        value={currentItem.unit || CLIENT_BILL_UNIT_OPTIONS[0]}
        onSave={value =>
            handleUpdateBillItem("unit", value)
        }
        options={CLIENT_BILL_UNIT_OPTIONS}
    />
) : (
    item.unit || "nos"
)}
                                                    </td>

                                                    <td className="px-3 py-3 text-right">
                                                        {isEditing ? (
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                className="w-24 rounded border border-border bg-background px-2 py-1 text-right"
                                                                value={currentItem.rate}
                                                                onFocus={e => e.target.select()}
                                                                onChange={e =>
                                                                    handleUpdateBillItem(
                                                                        "rate",
                                                                        Number(e.target.value),
                                                                    )
                                                                }
                                                            />
                                                        ) : (
                                                            `₹${(item.rate ?? 0).toLocaleString("en-IN")}`
                                                        )}
                                                    </td>

                                                    <td className="px-3 py-3 text-right font-medium">
                                                        ₹
                                                        {(currentItem.amount ?? 0).toLocaleString(
                                                            "en-IN",
                                                        )}
                                                    </td>

                                                    <td className="px-3 py-3">
                                                        <div className="flex items-center justify-center gap-1">
                                                            {isEditing ? (
                                                                <>
                                                                    <Button
                                                                        type="button"
                                                                        size="sm"
                                                                        onClick={handleSaveBillItem}
                                                                    >
                                                                        {editing
                                                                            ? "Update"
                                                                            : "Save"}
                                                                    </Button>

                                                                    <Button
                                                                        type="button"
                                                                        size="sm"
                                                                        variant="ghost"
                                                                        onClick={
                                                                            handleCancelBillItem
                                                                        }
                                                                    >
                                                                        Cancel
                                                                    </Button>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Button
                                                                        type="button"
                                                                        size="sm"
                                                                        variant="ghost"
                                                                        onClick={() =>
                                                                            handleEditBillItem(
                                                                                index,
                                                                            )
                                                                        }
                                                                        disabled={
                                                                            editingBillItemIndex !==
                                                                            null
                                                                        }
                                                                    >
                                                                        <Pencil size={16} />
                                                                    </Button>

                                                                    <Button
                                                                        type="button"
                                                                        size="sm"
                                                                        variant="ghost"
                                                                        onClick={() =>
                                                                            handleDeleteBillItem(
                                                                                index,
                                                                            )
                                                                        }
                                                                        disabled={
                                                                            editingBillItemIndex !==
                                                                            null
                                                                        }
                                                                    >
                                                                        <Trash2 size={16} />
                                                                    </Button>
                                                                </>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>

                        <div className="flex items-center justify-between border-t border-border px-3 py-3">
                            <span className="text-sm font-semibold text-foreground">Total</span>

                            <span className="text-sm font-semibold text-foreground">
                                ₹
                                {billItems
                                    .reduce((sum, item) => sum + (item.amount ?? 0), 0)
                                    .toLocaleString("en-IN")}
                            </span>
                        </div>
                    </section>

                    {billableEstimates.length === 0 && (
                        <div className="flex items-start gap-3 rounded-lg border border-warning/30 bg-warning-light/40 p-3 text-xs text-foreground">
                            <AlertCircle size={15} className="mt-0.5 shrink-0 text-warning" />
                            <p>
                                This event has no estimate with the status
                                <span className="font-semibold"> EVENT_CREATED </span>or
                                <span className="font-semibold"> EVENT_MERGED</span>, so there is no
                                approved amount to bill. Approve or merge an estimate first.
                            </p>
                        </div>
                    )}

                    {editing ? (
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                            {/* Bill Break Up */}

                            <section className="rounded-xl border border-border bg-surface p-4 shadow-sm">
                                <h3 className="mb-3 text-sm font-semibold text-foreground">
                                    Bill Break Up
                                </h3>

                                <div className="overflow-hidden rounded-lg border border-border">
                                    <table className="w-full text-sm">
                                        <thead className="bg-muted/50">
                                            <tr>
                                                <th className="px-3 py-3 text-left text-xs font-semibold text-muted-foreground">
                                                    Particulars
                                                </th>
                                                <th className="px-3 py-3 text-right text-xs font-semibold text-muted-foreground">
                                                    Amount (₹)
                                                </th>
                                            </tr>
                                        </thead>

                                        <tbody>
                                            {billBreakUpRows.map(row => {
                                                const isHighlighted =
                                                    row.key === "finalAmount" ||
                                                    row.key === "outstanding";

                                                return (
                                                    <tr
                                                        key={row.key}
                                                        className={`border-t border-border ${
                                                            isHighlighted ? "bg-primary/10" : ""
                                                        }`}
                                                    >
                                                        <td
                                                            className={`px-3 py-3 ${
                                                                isHighlighted
                                                                    ? "font-bold text-primary"
                                                                    : "font-medium text-muted-foreground"
                                                            }`}
                                                        >
                                                            {row.label}
                                                        </td>

                                                        <td className="px-3 py-2 text-right">
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                step="0.01"
                                                                value={
                                                                    row.key === "outstanding"
                                                                        ? editingOutstanding
                                                                        : [
                                                                                "cgstPercent",
                                                                                "sgstPercent",
                                                                                "igstPercent",
                                                                            ].includes(row.key)
                                                                          ? Number(
                                                                                row.value.toFixed(
                                                                                    2,
                                                                                ),
                                                                            )
                                                                          : row.value
                                                                }
                                                                readOnly={row.key === "outstanding"}
                                                                onFocus={e => e.target.select()}
                                                                onChange={e =>
                                                                    row.key !== "outstanding" &&
                                                                    handleBillBreakUpChange(
                                                                        row.key,
                                                                        e.target.value,
                                                                    )
                                                                }
                                                                className={`w-32 rounded-md border px-2 py-1.5 text-right text-sm ${
                                                                    isHighlighted
                                                                        ? "border-primary/30 bg-primary/5 font-bold text-primary"
                                                                        : "border-border bg-background text-foreground"
                                                                }`}
                                                            />
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </section>

                            {/* Payment & Status Details */}
                            <section className="rounded-xl border border-border bg-surface p-4 shadow-sm">
                                <h3 className="mb-3 text-sm font-semibold text-foreground">
                                    Payment & Status Details
                                </h3>

                                <div className="space-y-3">
                                    <div className="flex items-center justify-between gap-3">
                                        <label className="text-xs font-medium text-muted-foreground">
                                            Amount Received from Client
                                        </label>
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            value={receivedInput}
                                            onFocus={e => e.target.select()}
                                            onChange={e => setReceivedInput(e.target.value)}
                                            className="w-32 rounded-md border border-border bg-background px-2 py-1.5 text-right text-sm"
                                        />
                                    </div>

                                    <div className="flex items-center justify-between gap-3">
                                        <label className="text-xs font-medium text-muted-foreground">
                                            TDS Deducted by Client
                                        </label>
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            value={tdsReceivedInput}
                                            onFocus={e => e.target.select()}
                                            onChange={e => setTdsReceivedInput(e.target.value)}
                                            className="w-32 rounded-md border border-border bg-background px-2 py-1.5 text-right text-sm"
                                        />
                                    </div>

                                    <div className="flex items-center justify-between gap-3">
                                        <label className="text-xs font-medium text-muted-foreground">
                                            Bill Status
                                        </label>
                                        <select
                                            value={selectedStatus}
                                            onChange={e =>
                                                setSelectedStatus(e.target.value as BillStatus)
                                            }
                                            className="w-40 rounded-md border border-border bg-background px-2 py-1.5 text-sm text-foreground"
                                        >
                                            {BILL_STATUSES.map(status => (
                                                <option key={status} value={status}>
                                                    {BILL_STATUS_LABELS[status]}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    {/* Payment Summary Box */}
                                    <div className="mt-3 rounded-lg border border-border bg-muted/30 p-3">
                                        <h4 className="mb-3 text-xs font-semibold text-foreground">
                                            Payment Summary
                                        </h4>

                                        <div className="space-y-2">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-xs text-muted-foreground">
                                                    Final Amount (after discount)
                                                </span>
                                                <span className="text-xs font-semibold text-foreground">
                                                    ₹
                                                    {billBreakUpValues.finalAmount.toLocaleString(
                                                        "en-IN",
                                                        {
                                                            minimumFractionDigits: 2,
                                                            maximumFractionDigits: 2,
                                                        },
                                                    )}
                                                </span>
                                            </div>

                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-xs text-muted-foreground">
                                                    Advance
                                                </span>
                                                <span className="text-xs font-semibold text-foreground">
                                                    ₹
                                                    {billBreakUpValues.advance.toLocaleString(
                                                        "en-IN",
                                                        {
                                                            minimumFractionDigits: 2,
                                                            maximumFractionDigits: 2,
                                                        },
                                                    )}
                                                </span>
                                            </div>

                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-xs text-muted-foreground">
                                                    Amount Received
                                                </span>
                                                <span className="text-xs font-semibold text-foreground">
                                                    ₹
                                                    {(Number(receivedInput) || 0).toLocaleString(
                                                        "en-IN",
                                                        {
                                                            minimumFractionDigits: 2,
                                                            maximumFractionDigits: 2,
                                                        },
                                                    )}
                                                </span>
                                            </div>

                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-xs text-muted-foreground">
                                                    TDS Deducted
                                                </span>
                                                <span className="text-xs font-semibold text-foreground">
                                                    ₹
                                                    {(Number(tdsReceivedInput) || 0).toLocaleString(
                                                        "en-IN",
                                                        {
                                                            minimumFractionDigits: 2,
                                                            maximumFractionDigits: 2,
                                                        },
                                                    )}
                                                </span>
                                            </div>

                                            <div className="border-t border-dashed border-border pt-3">
                                                <div className="flex items-center justify-between gap-2 rounded-md bg-primary/10 px-3 py-2">
                                                    <span className="text-xs font-bold text-primary">
                                                        Outstanding Balance
                                                    </span>
                                                    <span className="text-sm font-bold text-primary">
                                                        ₹
                                                        {editingOutstanding.toLocaleString(
                                                            "en-IN",
                                                            {
                                                                minimumFractionDigits: 2,
                                                                maximumFractionDigits: 2,
                                                            },
                                                        )}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </section>

                            {/* Edit actions */}
                            <div className="flex flex-wrap justify-end gap-2 lg:col-span-2">
                                <Button
                                    size="sm"
                                    isLoading={updating}
                                    disabled={generating || updating || !canGenerate}
                                    onClick={async () => {
                                        const success = await handleConfirm(formValues);

                                        if (success) {
                                            setShowBillForm(false);
                                            setConfirmOpen(false);
                                        }
                                    }}
                                >
                                    Update Bill
                                </Button>

                                <Button
                                    size="sm"
                                    variant="outline"
                                    icon={<Eye size={14} />}
                                    onClick={() => setPreviewOpen(true)}
                                >
                                    Preview
                                </Button>
                                <Button
                                    size="sm"
                                    className="border-[#9E3149] bg-[#9E3149] text-white hover:bg-[#85283D]"
                                    icon={<Send size={14} />}
                                    onClick={() => setSendBillOpen(true)}
                                >
                                    Send to Client
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setShowBillForm(false)}
                                >
                                    Cancel
                                </Button>
                            </div>
                        </div>
                    ) : (
                        /* Keep your original Bill Breakdown section here */
                        <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
                            <>
                                <section className="space-y-3 rounded-xl border border-border bg-surface p-5 shadow-sm">
                                    <h3 className="text-sm font-semibold text-foreground">
                                        Bill Break Up
                                    </h3>

                                    <div className="overflow-hidden rounded-lg border border-border">
                                        <table className="w-full text-sm">
                                            <thead className="bg-muted/50">
                                                <tr>
                                                    <th className="px-3 py-3 text-left text-xs font-semibold text-muted-foreground">
                                                        Particulars
                                                    </th>
                                                    <th className="px-3 py-3 text-right text-xs font-semibold text-muted-foreground">
                                                        Amount (₹)
                                                    </th>
                                                </tr>
                                            </thead>

                                            <tbody>
                                                {createBillBreakUpRows.map(row => (
                                                    <tr
                                                        key={row.key}
                                                        className={`border-t border-border ${
                                                            row.highlight ? "bg-primary/10" : ""
                                                        }`}
                                                    >
                                                        <td className="px-3 py-3 text-sm font-medium text-muted-foreground">
                                                            {row.label}
                                                        </td>

                                                        <td className="px-3 py-2 text-right">
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                step="0.01"
                                                                value={row.value}
                                                                readOnly={row.readOnly}
                                                                onFocus={e => e.target.select()}
                                                                onChange={e =>
                                                                    handleBillBreakUpChange(
                                                                        row.key,
                                                                        e.target.value,
                                                                    )
                                                                }
                                                                className={`w-32 rounded-md border border-border px-2 py-1.5 text-right text-sm text-foreground ${
                                                                    row.readOnly
                                                                        ? "cursor-not-allowed bg-muted"
                                                                        : "bg-background"
                                                                }`}
                                                            />
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>

                                    <div className="flex flex-wrap justify-end gap-2">
                                        <Button
                                            size="sm"
                                            onClick={handleSaveBill}
                                            disabled={generating || !canGenerate}
                                        >
                                            {generating ? "Saving..." : "Save"}
                                        </Button>

                                        <Button
                                            size="sm"
                                            variant="outline"
                                            icon={<Eye size={14} />}
                                            onClick={() => setPreviewOpen(true)}
                                        >
                                            Preview
                                        </Button>
                                        <Button
                                            size="sm"
                                            className="border-[#9E3149] bg-[#9E3149] text-white hover:bg-[#85283D]"
                                            icon={<Send size={14} />}
                                            onClick={() => setSendBillOpen(true)}
                                        >
                                            Send to Client
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() => setShowBillForm(false)}
                                        >
                                            Cancel
                                        </Button>
                                    </div>
                                </section>
                            </>
                        </section>
                    )}
                </ClientBillFormComponent>
            )}

            {estimatePickerOpen && pickItemsFromEstimate && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="w-full max-w-5xl rounded-xl border border-border bg-background p-5 shadow-xl">
                        <div className="mb-4 flex items-center justify-between">
                            <h3 className="text-sm font-semibold text-foreground">
                                Select Items from Estimate
                            </h3>
                        </div>

                        {!selectedEstimate ? (
                            <p className="text-sm text-muted-foreground">No estimate selected.</p>
                        ) : selectedEstimateItems.length === 0 &&
                          draftAdditionalItems.length === 0 ? (
                            <p className="text-sm text-muted-foreground">
                                No items found in this estimate. You can add manual items below.
                            </p>
                        ) : (
                            <div className="max-h-[60vh] overflow-auto rounded-lg border border-border">
                                <table className="w-full border-collapse text-sm">
                                    <thead className="sticky top-0 bg-muted">
                                        <tr>
                                            <th className="border border-border px-3 py-2 text-center">
                                                Select
                                            </th>
                                            <th className="border border-border px-3 py-2 text-left">
                                                Item
                                            </th>
                                            <th className="border border-border px-3 py-2 text-left">
                                                Description
                                            </th>
                                            <th className="border border-border px-3 py-2 text-right">
                                                Qty
                                            </th>
                                            <th className="border border-border px-3 py-2 text-right">
                                                Days
                                            </th>
                                            <th className="border border-border px-3 py-2 text-right">
                                                Unit Price
                                            </th>
                                            <th className="border border-border px-3 py-2 text-right">
                                                Total
                                            </th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {selectedEstimateItems.map((line, index) => {
                                            const checked =
                                                draftEstimateItemIndexes.includes(index);

                                            return (
                                                <tr
                                                    key={`${selectedEstimateKey}-${index}`}
                                                    className={checked ? "bg-primary/5" : ""}
                                                >
                                                    <td className="border border-border px-3 py-2 text-center">
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={() =>
                                                                handleToggleEstimateItem(index)
                                                            }
                                                            className="h-4 w-4"
                                                        />
                                                    </td>

                                                    <td className="border border-border px-3 py-2">
                                                        {getEstimateItemName(line)}
                                                    </td>

                                                    <td className="border border-border px-3 py-2">
                                                        {getEstimateItemDetails(line)}
                                                    </td>

                                                    <td className="border border-border px-3 py-2 text-right">
                                                        {line.quantity ?? 0}
                                                    </td>

                                                    <td className="border border-border px-3 py-2 text-right">
                                                        {line.days ?? 1}
                                                    </td>

                                                    <td className="border border-border px-3 py-2 text-right">
                                                        ₹
                                                        {getEstimateItemRate(line).toLocaleString(
                                                            "en-IN",
                                                        )}
                                                    </td>

                                                    <td className="border border-border px-3 py-2 text-right font-medium">
                                                        ₹
                                                        {getEstimateItemAmount(line).toLocaleString(
                                                            "en-IN",
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}

                                        {draftAdditionalItems.map((item, index) => (
                                            <tr key={`manual-${index}`}>
                                                <td className="border border-border px-3 py-2 text-center">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handleRemoveManualItem(index)
                                                        }
                                                        className="text-red-600 hover:text-red-800"
                                                        title="Remove item"
                                                    >
                                                        ×
                                                    </button>
                                                </td>

                                                <td className="border border-border px-2 py-2">
                                                    <input
                                                        value={item.name}
                                                        onChange={e =>
                                                            handleUpdateManualItem(
                                                                index,
                                                                "name",
                                                                e.target.value,
                                                            )
                                                        }
                                                        placeholder="Item name"
                                                        className="w-32 rounded border border-border bg-background px-2 py-1"
                                                    />
                                                </td>

                                                <td className="border border-border px-2 py-2">
                                                    <input
                                                        value={item.details}
                                                        onChange={e =>
                                                            handleUpdateManualItem(
                                                                index,
                                                                "details",
                                                                e.target.value,
                                                            )
                                                        }
                                                        placeholder="Description"
                                                        className="w-40 rounded border border-border bg-background px-2 py-1"
                                                    />
                                                </td>

                                                <td className="border border-border px-2 py-2">
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        value={item.quantity}
                                                        onChange={e =>
                                                            handleUpdateManualItem(
                                                                index,
                                                                "quantity",
                                                                e.target.value,
                                                            )
                                                        }
                                                        className="w-16 rounded border border-border bg-background px-2 py-1"
                                                    />
                                                </td>

                                                <td className="border border-border px-2 py-2">
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        value={item.days}
                                                        onChange={e =>
                                                            handleUpdateManualItem(
                                                                index,
                                                                "days",
                                                                e.target.value,
                                                            )
                                                        }
                                                        className="w-16 rounded border border-border bg-background px-2 py-1"
                                                    />
                                                </td>

                                                <td className="border border-border px-2 py-2">
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        value={item.rate}
                                                        onChange={e =>
                                                            handleUpdateManualItem(
                                                                index,
                                                                "rate",
                                                                e.target.value,
                                                            )
                                                        }
                                                        className="w-24 rounded border border-border bg-background px-2 py-1"
                                                    />
                                                </td>

                                                <td className="border border-border px-3 py-2 text-right font-medium">
                                                    ₹{item.amount.toLocaleString("en-IN")}
                                                </td>
                                            </tr>
                                        ))}
                                        <tr>
                                            <td
                                                colSpan={7}
                                                className="border border-border px-3 py-3 text-left"
                                            >
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={handleAddManualItem}
                                                >
                                                    + Add Item
                                                </Button>
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        )}

                        <div className="mt-4 flex justify-end gap-2">
                            <Button variant="outline" onClick={() => setEstimatePickerOpen(false)}>
                                Cancel
                            </Button>

                            <Button
                                onClick={handleConfirmEstimateSelection}
                                disabled={
                                    !selectedEstimate ||
                                    (draftEstimateItemIndexes.length === 0 &&
                                        !draftAdditionalItems.some(item => item.name.trim() !== ""))
                                }
                            >
                                Add
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            <BillPreviewModal
                open={previewOpen}
                onClose={() => setPreviewOpen(false)}
                config={documentConfig}
                title="Client bill preview"
                description={`${event.title ?? "Event"} · ${client?.name ?? event.client ?? ""}`}
                items={previewItems}
            />

            <ClientBillEmailPreviewModal
                open={sendBillOpen}
                onClose={() => setSendBillOpen(false)}
                config={documentConfig}
                items={previewItems}
                clientEmail={client?.email ?? ""}
                onSuccess={() => {}}
            />

            <ClientBillConfirmModal
                open={confirmOpen}
                onClose={() => setConfirmOpen(false)}
                onConfirm={handleConfirm}
                defaultValues={formValues}
                items={billItems}
                totals={totalsRows}
                submitting={generating || updating}
                mode={editing ? "edit" : "create"}
            />

            <DeleteBillConfirmationModal
                open={deleteOpen}
                onClose={() => setDeleteOpen(false)}
                onConfirm={handleDelete}
                title="Delete client bill?"
                description={
                    existingBill?.billNo
                        ? `The client bill ${existingBill.billNo} will be permanently deleted. This action cannot be undone.`
                        : "The client bill will be permanently deleted. This action cannot be undone."
                }
                isLoading={deleting}
            />
        </div>
    );
}
