"use client";

import { useMemo, useState, useEffect } from "react";
import { AlertCircle, Eye, Send, Pencil, Receipt, Trash2 } from "lucide-react";
import { ClientBillEmailPreviewModal } from "./client-bill-email-preview-modal";
import { Badge } from "@/components/ui/badge";
import CreditNoteForm from "./credit-note-form";
import { Button } from "@/components/ui/button";
import { Loading } from "@/components/ui/loading";
import type { BillItemRow } from "./bill-items-table";
import { indianStates } from "@/constants/indian-states";
import { ClientBillConfirmModal, type ClientBillFormValues } from "./bill-confirm-modal";
import { DeleteBillConfirmationModal } from "./delete-bill-confirmation-modal";
import { BillPreviewModal } from "./bill-preview-modal";
import type { BillTotalRow } from "./bill-totals-card";
import CreditNotePreviewModal from "./credit-note-preview-modal";
import {
    buildClientBillNumber,
    fetchClientBill,
} from "@/lib/api/bill";

import { updateClient } from "@/lib/api/client";
import type { ClientFormData } from "@/types/client";
import { billSummaryRow, toFilenameFragment } from "@/lib/billing-export/bill-document";
import { ClientBillForm as ClientBillFormComponent } from "./client-bill-form";
import type { BillDocumentConfig } from "@/lib/billing-export/bill-document";
import { formatShortDate, toDatePart, toLocalDateTime } from "@/lib/utils/date";
import { InlineUnitSelect } from "@/components/ui";
import { QUANTITY_UNITS } from "@/lib/utils/artifact-utils";
import { apiRequest } from "@/lib/api/api-client";
import { API_ENDPOINTS } from "@/lib/api/endpoint";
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
const parseCreditNote = (
    creditNote: ClientBill | string | null | undefined
): ClientBill | null => {
    if (!creditNote) return null;

    // Backend may return the Credit Note as an object.
    if (typeof creditNote === "object") {
        return creditNote;
    }

    // Keep compatibility with previously saved JSON strings.
    try {
        return JSON.parse(creditNote) as ClientBill;
    } catch {
        console.error("Unable to parse saved Credit Note:", creditNote);
        return null;
    }
};
const CLIENT_BILL_UNIT_OPTIONS = [...QUANTITY_UNITS, "Lump Sum"] as const;
interface ClientBillsPanelProps {
    event: EventResponse;
    client: Client | null;
    refreshClient: () => Promise<void>;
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
     refreshClient,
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
    const [sendCreditNoteOpen, setSendCreditNoteOpen] = useState(false);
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

// Independent Credit Note state
const [creditNoteItems, setCreditNoteItems] = useState<BillItemRow[]>([]);

// Credit Note - independent Estimate Item Picker
const [creditNotePickItemsFromEstimate, setCreditNotePickItemsFromEstimate] =
    useState(false);

const [creditNoteEstimatePickerOpen, setCreditNoteEstimatePickerOpen] =
    useState(false);

const [creditNoteSelectedEstimateKey, setCreditNoteSelectedEstimateKey] =
    useState(estimates[0]?.id ?? estimates[0]?.versionTitle ?? "");
useEffect(() => {
    if (estimates.length === 0) return;

    const firstEstimateKey =
        estimates[0].id ??
        estimates[0].versionTitle ??
        "0";

    const selectedKeyExists = estimates.some(
        (estimate, index) =>
            (estimate.id ?? estimate.versionTitle ?? String(index)) ===
            creditNoteSelectedEstimateKey,
    );

    if (!selectedKeyExists) {
        setCreditNoteSelectedEstimateKey(firstEstimateKey);
    }
}, [estimates, creditNoteSelectedEstimateKey]);
const [
    creditNoteSelectedEstimateItemIndexesByKey,
    setCreditNoteSelectedEstimateItemIndexesByKey,
] = useState<Record<string, number[]>>({});

const [creditNoteDraftEstimateItemIndexes, setCreditNoteDraftEstimateItemIndexes] =
    useState<number[]>([]);

const [creditNoteAdditionalItems, setCreditNoteAdditionalItems] =
    useState<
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

const [creditNoteDraftAdditionalItems, setCreditNoteDraftAdditionalItems] =
    useState<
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

const [creditNoteClientDetails, setCreditNoteClientDetails] =
    useState({ ...editedClientDetails });
    const [creditNoteDocumentDetails, setCreditNoteDocumentDetails] = useState({
    creditNoteNumber: "",
    creditNoteDate: "",
    creditNoteReason: "",
});
const [creditNoteBreakUpValues, setCreditNoteBreakUpValues] =
    useState<typeof billBreakUpValues>({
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

    // Independent item editing state for Credit Note
const [creditNoteEditingBillItemIndex, setCreditNoteEditingBillItemIndex] =
    useState<number | null>(null);

const [creditNoteEditingBillItemDraft, setCreditNoteEditingBillItemDraft] =
    useState<BillItemRow | null>(null);


    const [selectedEstimateItemIndexes, setSelectedEstimateItemIndexes] = useState<number[]>([]);
    const [draftEstimateItemIndexes, setDraftEstimateItemIndexes] = useState<number[]>([]);
    const [isCreditNoteOpen, setIsCreditNoteOpen] = useState(false);
    const [creditNotePreviewOpen, setCreditNotePreviewOpen] = useState(false);
    const [savedCreditNoteBill, setSavedCreditNoteBill] =
    useState<ClientBill | null>(null);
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

// Credit Note item handlers — independent of original bill
const handleAddCreditNoteItem = () => {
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

    setCreditNoteEditingBillItemIndex(creditNoteItems.length);
    setCreditNoteEditingBillItemDraft({ ...newItem });
    setCreditNoteItems(previous => [...previous, newItem]);
};

const handleEditCreditNoteItem = (index: number) => {
    setCreditNoteEditingBillItemIndex(index);
    setCreditNoteEditingBillItemDraft({ ...creditNoteItems[index] });
};

const handleUpdateCreditNoteItem = (
    field: keyof BillItemRow,
    value: string | number,
) => {
    if (!creditNoteEditingBillItemDraft) return;

    const updated = {
        ...creditNoteEditingBillItemDraft,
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

    setCreditNoteEditingBillItemDraft(updatedItem);

    setCreditNoteItems(previous =>
        previous.map((item, index) =>
            index === creditNoteEditingBillItemIndex ? updatedItem : item,
        ),
    );

    const currentItems = creditNoteItems.map((item, index) =>
        index === creditNoteEditingBillItemIndex ? updatedItem : item,
    );

    const itemTotal = currentItems.reduce(
        (sum, item) => sum + (Number(item.amount) || 0),
        0,
    );

  setCreditNoteBreakUpValues(previous => ({
    ...previous,
    itemTotal,
}));
};

const handleUpdateCreditNoteItemCode = (
    index: number,
    field: "itemType" | "sacHsnCode",
    value: string,
) => {
    const itemType =
        field === "itemType" ? (value as "SAC" | "HSN") : undefined;

    if (creditNoteEditingBillItemIndex === index) {
        setCreditNoteEditingBillItemDraft(previous => {
            if (!previous) return previous;

            return {
                ...previous,
                [field]: value,
                ...(itemType ? { sacHsnCode: "" } : {}),
            };
        });

        return;
    }

    setCreditNoteItems(previous =>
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



const handleSaveCreditNoteItem = () => {
    if (
        creditNoteEditingBillItemIndex === null ||
        !creditNoteEditingBillItemDraft
    ) {
        return;
    }

    if (!creditNoteEditingBillItemDraft.name.trim()) return;

    setCreditNoteItems(previous =>
        previous.map((item, index) =>
            index === creditNoteEditingBillItemIndex
                ? creditNoteEditingBillItemDraft
                : item,
        ),
    );

    setCreditNoteEditingBillItemIndex(null);
    setCreditNoteEditingBillItemDraft(null);
};

const handleCancelCreditNoteItem = () => {
    setCreditNoteEditingBillItemIndex(null);
    setCreditNoteEditingBillItemDraft(null);
};

const handleDeleteCreditNoteItem = (index: number) => {
    setCreditNoteItems(previous =>
        previous.filter((_, itemIndex) => itemIndex !== index),
    );

    if (creditNoteEditingBillItemIndex === index) {
        setCreditNoteEditingBillItemIndex(null);
        setCreditNoteEditingBillItemDraft(null);
    }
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


const creditNoteSelectedEstimate = useMemo(() => {
    const index = estimates.findIndex(
        (estimate, i) =>
            (estimate.id ?? estimate.versionTitle ?? String(i)) ===
            creditNoteSelectedEstimateKey,
    );

    return index >= 0 ? estimates[index] : undefined;
}, [estimates, creditNoteSelectedEstimateKey]);

const creditNoteSelectedEstimateItems = useMemo(
    () =>
        creditNoteSelectedEstimate
            ? flattenEstimateItems(creditNoteSelectedEstimate)
            : [],
    [creditNoteSelectedEstimate],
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
          // Client Master details
        clientName: client?.name ?? existingBill.clientName ?? previous.clientName,
        gst: client?.gst ?? existingBill.gstin ?? previous.gst,
        pan: client?.pan ?? existingBill.pan ?? previous.pan,
        contact: client?.poc ?? existingBill.contact ?? previous.contact,
        phone: client?.phone ?? existingBill.phone ?? previous.phone,
        billingAddress:
            client?.address ??
            existingBill.billAddress ??
            previous.billingAddress,
 // Restore GST details
            state: savedState?.value ?? previous.state,
            stateCode: savedStateCode || previous.stateCode,

            customerType:
                existingBill.customerType ??
                client?.customerType ??
                previous.customerType ??
                "REGULAR",

            isSez: existingBill.isSez ?? client?.isSez ?? previous.isSez,
 // Restore company bank details
            bankName: existingBill.bankName ?? "",
            accountNumber: existingBill.accountNumber ?? "",
            ifscCode: existingBill.ifscCode ?? "",
            branch: existingBill.branch ?? "",
        }));
    }, [existingBill, editing, client]);



useEffect(() => {
    if (!isCreditNoteOpen || !existingBill) return;

    const billToUse = savedCreditNoteBill ?? existingBill;
    const sourceBill = parseCreditNote(billToUse.creditNote) ?? billToUse;

    const stateFromCode = indianStates.find(
        item => item.code === String(sourceBill.stateCode ?? "")
    )?.value;

    setCreditNoteClientDetails({
        ...editedClientDetails,

        // Restore Credit Note's own client details first.
        clientName:
            sourceBill.clientName ?? editedClientDetails.clientName,

        gst:
             sourceBill.gstn ??
    sourceBill.gstin ??
    editedClientDetails.gst,

        pan:
            sourceBill.pan ?? editedClientDetails.pan,

        contact:
            sourceBill.contact ?? editedClientDetails.contact,

        phone:
            sourceBill.phone ?? editedClientDetails.phone,

        billingAddress:
            sourceBill.billingAddress ??
            sourceBill.billAddress ??
            editedClientDetails.billingAddress,

        // Restore state and GST customer category.
        state:
            stateFromCode ??
            sourceBill.state ??
            editedClientDetails.state ??
            "",

        stateCode: String(
            sourceBill.stateCode ?? editedClientDetails.stateCode ?? ""
        ),

        customerType:
            sourceBill.customerType ??
            editedClientDetails.customerType ??
            "REGULAR",

        isSez: sourceBill.isSez ?? editedClientDetails.isSez,

        // Restore bank details.
        bankName:
            sourceBill.bankName ||
            editedClientDetails.bankName ||
            companyConfig?.bankName ||
            "",

        accountNumber:
            sourceBill.accountNumber ||
            editedClientDetails.accountNumber ||
            companyConfig?.bankAccountNumber ||
            "",

        ifscCode:
            sourceBill.ifscCode ||
            editedClientDetails.ifscCode ||
            companyConfig?.bankIfscCode ||
            "",

        branch:
            sourceBill.branch ||
            editedClientDetails.branch ||
            companyConfig?.branch ||
            "",
    });
}, [
    isCreditNoteOpen,
    existingBill,
    editedClientDetails,
    savedCreditNoteBill,
]);



    useEffect(() => {
        const fetchCompanyConfig = async () => {
            try {
                const response = await apiRequest("/api/company-config");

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
    if (!isCreditNoteOpen || !existingBill) return;

    const billToUse = savedCreditNoteBill ?? existingBill;
    const sourceBill = parseCreditNote(billToUse.creditNote) ?? billToUse;
    const originalItems: BillItemRow[] = (sourceBill.items ?? []).map(item => ({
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
    }));

    setCreditNoteItems(originalItems);

    const itemTotal = originalItems.reduce(
        (sum, item) => sum + (Number(item.amount) || 0),
        0,
    );

    const discount = Number(sourceBill.discount) || 0;
    const advance = Number(sourceBill.advance) || 0;

    const taxableAmount = Math.max(0, itemTotal - discount);

   // Restore GST percentages from the GST amounts returned by the backend.
const savedCgstSgst = Number(sourceBill.scgst) || 0;
const savedIgst = Number(sourceBill.isgst) || 0;

const hasSavedGstAmounts = savedCgstSgst > 0 || savedIgst > 0;

    setCreditNoteBreakUpValues(previous => {
        let updatedValues = {
            ...previous,
            itemTotal,
            discount,
            taxableAmount,
            advance,
        };

        if (hasSavedGstAmounts && taxableAmount > 0) {
    const cgstAmount = savedCgstSgst / 2;
    const sgstAmount = savedCgstSgst / 2;

    updatedValues = {
        ...updatedValues,
        cgstPercent: (cgstAmount / taxableAmount) * 100,
        sgstPercent: (sgstAmount / taxableAmount) * 100,
        igstPercent: (savedIgst / taxableAmount) * 100,
    };
} else if (!creditNoteHasTaxSelection || creditNoteIsSez) {
            // No tax selection or SEZ: default GST percentages to zero.
            updatedValues = {
                ...updatedValues,
                cgstPercent: 0,
                sgstPercent: 0,
                igstPercent: 0,
            };
        } else if (creditNoteIsIntraState) {
            // Same state: CGST 9% + SGST 9%.
            updatedValues = {
                ...updatedValues,
                cgstPercent: 9,
                sgstPercent: 9,
                igstPercent: 0,
            };
        } else {
            // Different state: IGST 18%.
            updatedValues = {
                ...updatedValues,
                cgstPercent: 0,
                sgstPercent: 0,
                igstPercent: 18,
            };
        }
        return recalculateCreditNote(updatedValues, taxableAmount);
    });

    // Restore payment details.
    setCreditNoteReceivedInput(
        sourceBill.billRecivedFromClient ?? 0,
    );

    setCreditNoteTdsReceivedInput(
        sourceBill.tdsPaidByClient ?? 0,
    );
}, [
    isCreditNoteOpen,
    existingBill,
    savedCreditNoteBill,
   
]);



useEffect(() => {
    if (!isCreditNoteOpen) return;

    const itemTotal = creditNoteItems.reduce(
        (sum, item) => sum + (Number(item.amount) || 0),
        0,
    );

    setCreditNoteBreakUpValues(previous => {
        const taxableAmount = Math.max(
            0,
            itemTotal - (Number(previous.discount) || 0),
        );

        return recalculateCreditNote(
            {
                ...previous,
                itemTotal,
            },
            taxableAmount,
        );
    });
}, [creditNoteItems, isCreditNoteOpen]);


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

const [creditNoteReceivedInput, setCreditNoteReceivedInput] =
    useState<string | number>(0);

const [creditNoteTdsReceivedInput, setCreditNoteTdsReceivedInput] =
    useState<string | number>(0);

useEffect(() => {
    if (!isCreditNoteOpen) return;

    setCreditNoteBreakUpValues(previous =>
        recalculateCreditNote(
            previous,
            previous.taxableAmount,
        ),
    );
}, [
    creditNoteReceivedInput,
    creditNoteTdsReceivedInput,
    isCreditNoteOpen,
]);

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


const creditNoteDocumentConfig = useMemo<BillDocumentConfig>(
    () => ({
        title: "Credit Note",
        logo: companyConfig?.logo ?? "",
        subtitle: event.title ?? event.client ?? "",

        billNumber:
            creditNoteDocumentDetails.creditNoteNumber || "",

        billDate:
            formatShortDate(
                creditNoteDocumentDetails.creditNoteDate,
            ) || creditNoteDocumentDetails.creditNoteDate,

        meta: [
            {
                label: "Client",
                value:
                    creditNoteClientDetails.clientName ||
                    client?.name ||
                    event.client ||
                    "—",
            },
            {
                label: "Credit Note Number",
                value:
                    creditNoteDocumentDetails.creditNoteNumber || "—",
            },
            {
                label: "Credit Note Date",
                value:
                    formatShortDate(
                        creditNoteDocumentDetails.creditNoteDate,
                    ) || "—",
            },
            {
                label: "Reason",
                value:
                    creditNoteDocumentDetails.creditNoteReason || "—",
            },
            {
                label: "Billing Address",
                value:
                    creditNoteClientDetails.billingAddress ||
                    client?.address ||
                    event.billingAddress ||
                    "—",
            },
            {
                label: "GSTIN",
                value:
                    creditNoteClientDetails.gst ||
                    client?.gst ||
                    "—",
            },
            {
                label: "PAN",
                value:
                    creditNoteClientDetails.pan ||
                    client?.pan ||
                    event.pan ||
                    "—",
            },
            {
                label: "Event",
                value: event.title ?? "—",
            },
            {
                label: "Event ID",
                value: eventID || "—",
            },
            {
                label: "Event Date",
                value:
                    formatShortDate(event.eventStartDate) || "—",
            },
            {
                label: "Venue",
                value: event.venue ?? event.location ?? "—",
            },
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
            name:
                creditNoteClientDetails.clientName ||
                client?.name ||
                event.client ||
                "",
            gstin:
                creditNoteClientDetails.gst ||
                client?.gst ||
                "",
            pan:
                creditNoteClientDetails.pan ||
                client?.pan ||
                event.pan ||
                "",
            address:
                creditNoteClientDetails.billingAddress ||
                client?.address ||
                event.billingAddress ||
                "",
        },

        invoiceDetails: {
    invoiceNumber: existingBill?.billNo || "",
    invoiceDate:
        formatShortDate(existingBill?.billDate) ||
        existingBill?.billDate ||
        "",
            dateOfSupply:
                formatShortDate(event.eventStartDate) || "—",
            reverseCharge: creditNoteItems.some(
                item => item.reverseChargeApplicable === true,
            ),
            placeOfSupply:
                event.location || event.venue || "—",
            state: creditNoteClientDetails.state ?? "",
            stateCode: creditNoteClientDetails.stateCode ?? "",
            sez: creditNoteClientDetails.isSez ? "Yes" : "No",
        },

        footer: {
            bankName:
                creditNoteClientDetails.bankName ||
                companyConfig?.bankName ||
                "",
            accountName: "",
            accountNumber:
                creditNoteClientDetails.accountNumber ||
                companyConfig?.bankAccountNumber ||
                "",
            ifsc:
                creditNoteClientDetails.ifscCode ||
                companyConfig?.bankIfscCode ||
                "",
            branch:
                creditNoteClientDetails.branch ||
                companyConfig?.branch ||
                "",
            termsAndConditions: [],
            authorizedSignatory: "",
            commonSealText: "",
            sealImage: companyConfig?.seal ?? "",
            signatureImage: companyConfig?.signature ?? "",
        },

        items: creditNoteItems.map(item => ({
            name: item.name,
            details: item.details ?? "",
            itemType: item.itemType ?? "SAC",
            sacHsnCode: item.sacHsnCode ?? "",
            reverseChargeApplicable:
                item.reverseChargeApplicable ?? false,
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
            billSummaryRow(
                "Item Total (Before Tax)",
                creditNoteBreakUpValues.itemTotal,
                "subtotal",
            ),

            billSummaryRow(
                "Discount",
                creditNoteBreakUpValues.discount,
                "deduction",
            ),

            billSummaryRow(
                "Taxable Amount",
                creditNoteBreakUpValues.taxableAmount,
                "subtotal",
            ),

            ...(creditNoteBreakUpValues.igstAmount > 0
                ? [
                      billSummaryRow(
                          `Add: IGST (${Number(
                              creditNoteBreakUpValues.igstPercent.toFixed(2),
                          )}%)`,
                          creditNoteBreakUpValues.igstAmount,
                          "tax",
                      ),
                  ]
                : []),

            ...(creditNoteBreakUpValues.cgstAmount > 0
                ? [
                      billSummaryRow(
                          `Add: CGST (${Number(
                              creditNoteBreakUpValues.cgstPercent.toFixed(2),
                          )}%)`,
                          creditNoteBreakUpValues.cgstAmount,
                          "tax",
                      ),
                  ]
                : []),

            ...(creditNoteBreakUpValues.sgstAmount > 0
                ? [
                      billSummaryRow(
                          `Add: SGST (${Number(
                              creditNoteBreakUpValues.sgstPercent.toFixed(2),
                          )}%)`,
                          creditNoteBreakUpValues.sgstAmount,
                          "tax",
                      ),
                  ]
                : []),

            billSummaryRow(
                "Total Tax Amount",
                creditNoteBreakUpValues.gstAmount,
                "tax",
            ),

            billSummaryRow(
                "Total Amount After Tax",
                creditNoteBreakUpValues.finalAmount,
                "total",
            ),

            billSummaryRow(
                "Advance",
                creditNoteBreakUpValues.advance,
                "deduction",
            ),

            billSummaryRow(
                "Outstanding Balance",
                creditNoteBreakUpValues.outstanding,
                "total",
            ),
        ],

        totalAmount: creditNoteBreakUpValues.finalAmount,

        filenameBase: `CreditNote_${toFilenameFragment(
            event.title ?? "event",
        )}_${toFilenameFragment(
            creditNoteDocumentDetails.creditNoteNumber || "credit-note",
        )}`,
    }),
    [
        companyConfig,
        event,
        eventID,
        client,
        creditNoteClientDetails,
        creditNoteDocumentDetails,
        creditNoteItems,
        creditNoteBreakUpValues,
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

    //credit bill logic(cgst,sgst and igst)

const creditNoteHasTaxSelection =
    Boolean(creditNoteClientDetails.stateCode) &&
    Boolean(creditNoteClientDetails.customerType);

const companyStateCode = String(companyConfig?.stateCode ?? "");

const creditNoteIsSameState =
    Boolean(companyStateCode) &&
    creditNoteClientDetails.stateCode === companyStateCode;

const creditNoteIsSez =
    creditNoteClientDetails.customerType === "SEZ_UNIT" ||
    creditNoteClientDetails.customerType === "SEZ_DEVELOPER";

const creditNoteIsIntraState =
    creditNoteHasTaxSelection &&
    creditNoteIsSameState &&
    !creditNoteIsSez;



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






const recalculateCreditNote = (
    values: typeof billBreakUpValues,
    taxableAmount: number,
    taxContext?: {
        hasTaxSelection: boolean;
        isSez: boolean;
        isIntraState: boolean;
    },
) => {
    const taxable = Math.max(0, Number(taxableAmount) || 0);

    const hasTaxSelection =
        taxContext?.hasTaxSelection ?? creditNoteHasTaxSelection;
    const isSez = taxContext?.isSez ?? creditNoteIsSez;
    const isIntraState =
        taxContext?.isIntraState ?? creditNoteIsIntraState;

    let cgstAmount = 0;
    let sgstAmount = 0;
    let igstAmount = 0;

    if (hasTaxSelection) {
        if (isSez) {
            igstAmount = (taxable * values.igstPercent) / 100;
        } else if (isIntraState) {
            cgstAmount = (taxable * values.cgstPercent) / 100;
            sgstAmount = (taxable * values.sgstPercent) / 100;
        } else {
            igstAmount = (taxable * values.igstPercent) / 100;
        }
    }

    const gstAmount = cgstAmount + sgstAmount + igstAmount;
    const finalAmount = taxable + gstAmount;
    const advance = Number(values.advance) || 0;
    const amountReceived = Number(creditNoteReceivedInput) || 0;
    const tdsReceived = Number(creditNoteTdsReceivedInput) || 0;

    const outstanding = Math.max(
        0,
        finalAmount - advance - amountReceived - tdsReceived,
    );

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




// useEffect(() => {
//     if (!isCreditNoteOpen || !existingBill) return;

//     const billToUse = savedCreditNoteBill ?? existingBill;
//     const sourceBill = parseCreditNote(billToUse.creditNote) ?? billToUse;

//     const sourceItemTotal = (sourceBill.items ?? []).reduce(
//         (sum, item) => sum + (Number(item.finalAmt) || 0),
//         0,
//     );

//     const discount = Number(sourceBill.discount) || 0;

//     const taxableAmount = Number(
//         sourceBill.billAmt ?? Math.max(0, sourceItemTotal - discount),
//     );

//     const savedCgstSgst = Number(sourceBill.scgst) || 0;
//     const savedIgst = Number(sourceBill.isgst) || 0;

//     const hasSavedGstAmounts =
//         savedCgstSgst > 0 || savedIgst > 0;

//     setCreditNoteBreakUpValues(previous => {
//         let updatedValues = {
//             ...previous,
//             taxableAmount,
//         };

//         if (hasSavedGstAmounts && taxableAmount > 0) {
//             updatedValues = {
//                 ...updatedValues,
//                 cgstPercent: ((savedCgstSgst / 2) / taxableAmount) * 100,
//                 sgstPercent: ((savedCgstSgst / 2) / taxableAmount) * 100,
//                 igstPercent: (savedIgst / taxableAmount) * 100,
//             };
//         } else if (!creditNoteHasTaxSelection || creditNoteIsSez) {
//             updatedValues = {
//                 ...updatedValues,
//                 cgstPercent: 0,
//                 sgstPercent: 0,
//                 igstPercent: 0,
//             };
//         } else if (creditNoteIsIntraState) {
//             updatedValues = {
//                 ...updatedValues,
//                 cgstPercent: 9,
//                 sgstPercent: 9,
//                 igstPercent: 0,
//             };
//         } else {
//             updatedValues = {
//                 ...updatedValues,
//                 cgstPercent: 0,
//                 sgstPercent: 0,
//                 igstPercent: 18,
//             };
//         }

//         return recalculateCreditNote(updatedValues, taxableAmount);
//     });
// }, [
//     isCreditNoteOpen,
//     existingBill,
//     savedCreditNoteBill,
//     creditNoteHasTaxSelection,
//     creditNoteIsSez,
//     creditNoteIsIntraState,
// ]);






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
    const itemTotal = previewItems.reduce(
        (sum, item) => sum + (Number(item.amount) || 0),
        0,
    );

    setBillBreakUpValues(previous => {
        const updated = {
            ...previous,
            itemTotal,
        };

        return recalculateCreateBill(
            updated,
            Math.max(0, itemTotal - updated.discount),
        );
    });
}, [
    previewItems,
    hasCreateBillTaxSelection,
    createBillIsIntraState,
]);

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


const handleCreditNoteBreakUpChange = (
    field: keyof typeof creditNoteBreakUpValues,
    value: string,
) => {
    const amount = Number(value) || 0;

    setCreditNoteBreakUpValues(previous => {
        const next = { ...previous };

        switch (field) {
            case "itemTotal":
                next.itemTotal = amount;
                return recalculateCreditNote(
                    next,
                    amount - next.discount,
                );

            case "discount":
                next.discount = amount;
                return recalculateCreditNote(
                    next,
                    next.itemTotal - amount,
                );

            case "taxableAmount":
                next.discount = next.itemTotal - amount;
                return recalculateCreditNote(next, amount);

            case "cgstPercent":
            case "sgstPercent":
            case "igstPercent":
                next[field] = amount;
                return recalculateCreditNote(next, next.taxableAmount);

            case "cgstAmount":
            case "sgstAmount":
            case "igstAmount": {
                const percentField =
                    field === "cgstAmount"
                        ? "cgstPercent"
                        : field === "sgstAmount"
                          ? "sgstPercent"
                          : "igstPercent";

                next[percentField] =
                    next.taxableAmount > 0
                        ? (amount / next.taxableAmount) * 100
                        : 0;

                return recalculateCreditNote(next, next.taxableAmount);
            }

            case "gstAmount": {
                if (creditNoteIsIntraState) {
                    next.cgstPercent =
                        next.taxableAmount > 0
                            ? (amount / 2 / next.taxableAmount) * 100
                            : 0;
                    next.sgstPercent = next.cgstPercent;
                } else {
                    next.igstPercent =
                        next.taxableAmount > 0
                            ? (amount / next.taxableAmount) * 100
                            : 0;
                }

                return recalculateCreditNote(next, next.taxableAmount);
            }

            case "finalAmount": {
                const newGST = Math.max(0, amount - next.taxableAmount);

                if (creditNoteIsIntraState) {
                    next.cgstPercent =
                        next.taxableAmount > 0
                            ? (newGST / 2 / next.taxableAmount) * 100
                            : 0;
                    next.sgstPercent = next.cgstPercent;
                } else {
                    next.igstPercent =
                        next.taxableAmount > 0
                            ? (newGST / next.taxableAmount) * 100
                            : 0;
                }

                return recalculateCreditNote(next, next.taxableAmount);
            }

            case "advance":
                next.advance = amount;
                return recalculateCreditNote(next, next.taxableAmount);

            case "outstanding":
            case "balance":
                next.advance = Math.max(0, next.finalAmount - amount);
                next.balance = amount;
                next.outstanding = amount;
                return next;

            default:
                return next;
        }
    });
};

useEffect(() => {
    const itemTotal = creditNoteItems.reduce(
        (sum, item) => sum + (Number(item.amount) || 0),
        0,
    );

    handleCreditNoteBreakUpChange(
        "itemTotal",
        String(itemTotal),
    );
}, [creditNoteItems]);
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

const creditNoteBreakUpRows: {
    label: string;
    value: number;
    key: keyof typeof creditNoteBreakUpValues;
    highlight?: boolean;
}[] = [
    {
        label: "Item Total",
        value: creditNoteBreakUpValues.itemTotal,
        key: "itemTotal",
    },
    {
        label: "Discount",
        value: creditNoteBreakUpValues.discount,
        key: "discount",
    },
    {
        label: "Taxable Amount",
        value: creditNoteBreakUpValues.taxableAmount,
        key: "taxableAmount",
    },

    ...(creditNoteIsIntraState
        ? [
              {
                  label: "CGST (%)",
                  value: creditNoteBreakUpValues.cgstPercent,
                  key: "cgstPercent" as const,
              },
              {
                  label: "CGST Amount",
                  value: creditNoteBreakUpValues.cgstAmount,
                  key: "cgstAmount" as const,
              },
              {
                  label: "SGST (%)",
                  value: creditNoteBreakUpValues.sgstPercent,
                  key: "sgstPercent" as const,
              },
              {
                  label: "SGST Amount",
                  value: creditNoteBreakUpValues.sgstAmount,
                  key: "sgstAmount" as const,
              },
          ]
        : [
              {
                  label: "IGST (%)",
                  value: creditNoteBreakUpValues.igstPercent,
                  key: "igstPercent" as const,
              },
              {
                  label: "IGST Amount",
                  value: creditNoteBreakUpValues.igstAmount,
                  key: "igstAmount" as const,
              },
          ]),

    {
        label: "Total GST",
        value: creditNoteBreakUpValues.gstAmount,
        key: "gstAmount",
    },
    {
        label: "Final Amount",
        value: creditNoteBreakUpValues.finalAmount,
        key: "finalAmount",
        highlight: true,
    },
    {
        label: "Advance",
        value: creditNoteBreakUpValues.advance,
        key: "advance",
    },
    {
        label: "Outstanding Balance",
        value: creditNoteBreakUpValues.outstanding,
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

const handleOpenCreditNoteEstimatePicker = () => {
    setCreditNoteDraftEstimateItemIndexes(
        creditNoteSelectedEstimateItemIndexesByKey[
            creditNoteSelectedEstimateKey
        ] ?? [],
    );

    setCreditNoteDraftAdditionalItems(
        creditNoteAdditionalItems.map(item => ({ ...item })),
    );

    setCreditNoteEstimatePickerOpen(true);
};

const handleToggleCreditNoteEstimateItem = (index: number) => {
    setCreditNoteDraftEstimateItemIndexes(previous =>
        previous.includes(index)
            ? previous.filter(itemIndex => itemIndex !== index)
            : [...previous, index],
    );
};

const handleAddCreditNoteManualItem = () => {
    setCreditNoteDraftAdditionalItems(previous => [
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

const handleUpdateCreditNoteManualItem = (
    index: number,
    field: string,
    value: string,
) => {
    setCreditNoteDraftAdditionalItems(previous =>
        previous.map((item, itemIndex) => {
            if (itemIndex !== index) return item;

            const updatedItem = {
                ...item,
                [field]:
                    field === "quantity" ||
                    field === "days" ||
                    field === "rate"
                        ? Number(value) || 0
                        : value,
            };

            return {
                ...updatedItem,
                amount:
                    updatedItem.quantity *
                    updatedItem.days *
                    updatedItem.rate,
            };
        }),
    );
};

const handleRemoveCreditNoteManualItem = (index: number) => {
    setCreditNoteDraftAdditionalItems(previous =>
        previous.filter((_, itemIndex) => itemIndex !== index),
    );
};

const handleConfirmCreditNoteEstimateSelection = () => {
    const validManualItems = creditNoteDraftAdditionalItems.filter(
        item => item.name.trim() !== "",
    );

    if (
        creditNoteDraftEstimateItemIndexes.length === 0 &&
        validManualItems.length === 0
    ) {
        return;
    }

   const previouslySelectedIndexes =
    creditNoteSelectedEstimateItemIndexesByKey[
        creditNoteSelectedEstimateKey
    ] ?? [];

const newlySelectedIndexes =
    creditNoteDraftEstimateItemIndexes.filter(
        index => !previouslySelectedIndexes.includes(index),
    );

setCreditNoteSelectedEstimateItemIndexesByKey(previous => ({
    ...previous,
    [creditNoteSelectedEstimateKey]:
        creditNoteDraftEstimateItemIndexes,
}));

    const selectedItems: BillItemRow[] = newlySelectedIndexes
        .map(index => creditNoteSelectedEstimateItems[index])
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

    const manualItems = validManualItems.map(item => ({
    name: item.name,
    details: item.details ?? "",
    itemType: item.itemType ?? "SAC",
    sacHsnCode: item.sacHsnCode ?? "",
    quantity: item.quantity,
    days: item.days,
    unit: item.unit ?? "nos",
    rate: item.rate,
    amount: item.quantity * item.days * item.rate,
}));

    const newManualItems = manualItems.slice(
        creditNoteAdditionalItems.length,
    );

    setCreditNoteAdditionalItems(manualItems);

    setCreditNoteItems(previous => [
        ...previous,
        ...selectedItems,
        ...newManualItems,
    ]);

    setCreditNoteEstimatePickerOpen(false);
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
            await refreshClient();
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
            // Client details saved with the bill
clientName: editedClientDetails.clientName,
gstin: editedClientDetails.gst,
pan: editedClientDetails.pan,
contact: editedClientDetails.contact,
phone: editedClientDetails.phone,
billAddress: editedClientDetails.billingAddress,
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
            // Preserve existing Credit Note details during bill update
creditNoteNumber: editing ? existingBill?.creditNoteNumber ?? null : null,
creditNoteReason: editing ? existingBill?.creditNoteReason ?? null : null,
creditNoteDate: editing ? existingBill?.creditNoteDate ?? null : null,
creditNote: editing ? existingBill?.creditNote ?? null : null,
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
    const latestBill = await fetchClientBill(existingBill.id!);
    body.creditNoteNumber = latestBill.creditNoteNumber ?? null;
    body.creditNoteReason = latestBill.creditNoteReason ?? null;
    body.creditNoteDate = latestBill.creditNoteDate ?? null;
    body.creditNote = latestBill.creditNote ?? null;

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
    {bill.status === "CREDIT_NOTE_ISSUED" ? (
        <button
            type="button"
            className="cursor-pointer"
            onClick={() => {
                setSelectedBillId(bill.id ?? null);
                setEditing(true);
                setIsCreditNoteOpen(true);
            }}
        >
            <Badge variant="default">
                Credit Note Issued
            </Badge>
        </button>
    ) : (
        <Badge variant="default">
            {bill.status || "UNPAID"}
        </Badge>
    )}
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

         {isCreditNoteOpen && existingBill && (
    <CreditNoteForm
        originalBill={savedCreditNoteBill ?? existingBill}
       clientDetails={{
    ...creditNoteClientDetails,
    bankName:
        creditNoteClientDetails.bankName ||
        companyConfig?.bankName ||
        "",
    accountNumber:
        creditNoteClientDetails.accountNumber ||
        companyConfig?.bankAccountNumber ||
        "",
    ifscCode:
        creditNoteClientDetails.ifscCode ||
        companyConfig?.bankIfscCode ||
        "",
    branch:
        creditNoteClientDetails.branch ||
        companyConfig?.branch ||
        "",
}}
       
onClientDetailsChange={details => {
    setCreditNoteClientDetails(previous => {
        const nextDetails = {
            ...previous,
            ...details,
        };

        const hasTaxSelection =
            Boolean(nextDetails.stateCode) &&
            Boolean(nextDetails.customerType);

        const isSez =
            nextDetails.customerType === "SEZ_UNIT" ||
            nextDetails.customerType === "SEZ_DEVELOPER";

        const isSameState =
            Boolean(companyStateCode) &&
            String(nextDetails.stateCode) === companyStateCode;

        const isIntraState =
            hasTaxSelection && isSameState && !isSez;

        const taxSelectionChanged =
            ("stateCode" in details &&
                String(details.stateCode) !== String(previous.stateCode)) ||
            ("customerType" in details &&
                details.customerType !== previous.customerType);

        if (taxSelectionChanged) {
            setCreditNoteBreakUpValues(current => {
                const updated = {
                    ...current,
                    cgstPercent: 0,
                    sgstPercent: 0,
                    igstPercent: 0,
                };

                if (hasTaxSelection && isSez) {
                    updated.igstPercent = 0;
                } else if (isIntraState) {
                    updated.cgstPercent = 9;
                    updated.sgstPercent = 9;
                } else if (hasTaxSelection) {
                    updated.igstPercent = 18;
                }

                return recalculateCreditNote(
                    updated,
                    current.taxableAmount,
                    {
                        hasTaxSelection,
                        isSez,
                        isIntraState,
                    },
                );
            });
        }

        return nextDetails;
    });
}}

        items={creditNoteItems}
                // Credit Note Estimate Picker
        estimates={estimates}
        creditNotePickItemsFromEstimate={creditNotePickItemsFromEstimate}
        setCreditNotePickItemsFromEstimate={setCreditNotePickItemsFromEstimate}
        creditNoteEstimatePickerOpen={creditNoteEstimatePickerOpen}
        setCreditNoteEstimatePickerOpen={setCreditNoteEstimatePickerOpen}
        creditNoteSelectedEstimateKey={creditNoteSelectedEstimateKey}
        setCreditNoteSelectedEstimateKey={setCreditNoteSelectedEstimateKey}
        creditNoteSelectedEstimateItems={creditNoteSelectedEstimateItems}
        creditNoteDraftEstimateItemIndexes={creditNoteDraftEstimateItemIndexes}
        handleOpenCreditNoteEstimatePicker={handleOpenCreditNoteEstimatePicker}
        handleToggleCreditNoteEstimateItem={handleToggleCreditNoteEstimateItem}
        handleAddCreditNoteManualItem={handleAddCreditNoteManualItem}
        handleUpdateCreditNoteManualItem={handleUpdateCreditNoteManualItem}
        handleRemoveCreditNoteManualItem={handleRemoveCreditNoteManualItem}
        handleConfirmCreditNoteEstimateSelection={handleConfirmCreditNoteEstimateSelection}
        creditNoteDraftAdditionalItems={creditNoteDraftAdditionalItems}
        creditNoteAdditionalItems={creditNoteAdditionalItems}
        breakUpValues={creditNoteBreakUpValues}
        breakUpRows={creditNoteBreakUpRows}
onBreakUpChange={handleCreditNoteBreakUpChange}
        onAddItem={handleAddCreditNoteItem}
        onEditItem={handleEditCreditNoteItem}
        onUpdateItem={handleUpdateCreditNoteItem}
        onUpdateItemCode={handleUpdateCreditNoteItemCode}
        onSaveItem={handleSaveCreditNoteItem}
        onCancelItem={handleCancelCreditNoteItem}
        onDeleteItem={handleDeleteCreditNoteItem}
        receivedInput={creditNoteReceivedInput}
tdsReceivedInput={creditNoteTdsReceivedInput}
onReceivedChange={setCreditNoteReceivedInput}
onTdsReceivedChange={setCreditNoteTdsReceivedInput}
        editingItemIndex={creditNoteEditingBillItemIndex}
        editingItemDraft={creditNoteEditingBillItemDraft}
        onBack={() => setIsCreditNoteOpen(false)}
        onPreview={() => setCreditNotePreviewOpen(true)}
        onSendToClient={() => setSendCreditNoteOpen(true)}
      onCreditNoteDetailsChange={setCreditNoteDocumentDetails}
        onSave={async creditNote => {
    try {
        if (!existingBill.id) {
            throw new Error("Original bill ID is missing.");
        }

       const creditNoteDetails: ClientBill = {
    ...creditNote,
} as ClientBill;


const payload: ClientBill = {
    ...existingBill,
    status: "CREDIT_NOTE_ISSUED",
    creditNoteNumber: creditNoteDetails.creditNoteNumber,
    creditNoteReason: creditNoteDetails.creditNoteReason,
    creditNoteDate: creditNoteDetails.creditNoteDate,
    creditNote: creditNoteDetails,
};
const response = await apiRequest(
    API_ENDPOINTS.bills.client.list,
    {
        method: "POST",
        body: JSON.stringify(payload),
    },
);


       if (!response.ok) {
    const errorText = await response.text();

    console.error("CREDIT NOTE SAVE FAILED:", {
        status: response.status,
        response: errorText,
        payload,
    });

    throw new Error(
        errorText || "Failed to save Credit Note.",
    );
}

        
const savedBill = await response.json();

const updatedBillWithCreditNote: ClientBill = {
    ...savedBill,
    status: "CREDIT_NOTE_ISSUED",
    creditNote: payload.creditNote,
};
setSavedCreditNoteBill(updatedBillWithCreditNote);
setSelectedStatus("CREDIT_NOTE_ISSUED");
        alert("Credit Note saved successfully.");
        setIsCreditNoteOpen(false);
    } catch (error) {
        console.error("Credit Note save failed:", error);
        alert(
            error instanceof Error
                ? error.message
                : "Failed to save Credit Note.",
        );
    }
}}
    />
)}

{isCreditNoteOpen && existingBill && (
    <CreditNotePreviewModal
        open={creditNotePreviewOpen}
        config={documentConfig}
        onClose={() => setCreditNotePreviewOpen(false)}
        creditNote={{
            ...creditNoteDocumentDetails,
            ...creditNoteBreakUpValues,
            items: creditNoteItems,
        } as Partial<ClientBill>}
        originalBill={existingBill}
        clientDetails={{
            clientName: creditNoteClientDetails.clientName,
            gst: creditNoteClientDetails.gst,
            pan: creditNoteClientDetails.pan,
            billingAddress: creditNoteClientDetails.billingAddress,
            state: creditNoteClientDetails.state,
            stateCode: creditNoteClientDetails.stateCode,
            bankName: creditNoteClientDetails.bankName,
accountNumber: creditNoteClientDetails.accountNumber,
ifscCode: creditNoteClientDetails.ifscCode,
branch: creditNoteClientDetails.branch,
        }}
        items={creditNoteItems}
        breakUpRows={creditNoteBreakUpRows}
    />
)}

{showBillForm && !isCreditNoteOpen && (
    <ClientBillFormComponent
    formTitle={editing ? "Edit Client Bill" : "Create Client Bill"}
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
                                                                                 "cgstAmount",
                                                                                 "sgstAmount",
                                                                                 "igstAmount",
                                                                                  "gstAmount",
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
onChange={async e => {
    const value = e.target.value;

    if (value === "CREDIT_NOTE_ACTION") {
        setSavedCreditNoteBill(existingBill);
        setIsCreditNoteOpen(true);
        return;
    }

    if (value === "CREDIT_NOTE_ISSUED") {
        try {
            if (!existingBill?.id) {
                alert("Original bill ID is missing.");
                return;
            }

            const latestBill = await fetchClientBill(existingBill.id);
            if (!latestBill.creditNote) {
                alert("Saved Credit Note details are not available.");
                return;
            }

            setSavedCreditNoteBill(latestBill);
            setSelectedStatus("CREDIT_NOTE_ISSUED");
            setIsCreditNoteOpen(true);
        } catch (error) {
            console.error("Failed to load Credit Note:", error);
            alert(
                error instanceof Error
                    ? error.message
                    : "Failed to load Credit Note.",
            );
        }

        return;
    }

    setSelectedStatus(value as BillStatus);
}}
    className="w-40 rounded-md border border-border bg-background px-2 py-1.5 text-sm text-foreground"
>
{BILL_STATUSES
    .filter(
        status =>
            status !== "CREDIT_NOTE_ISSUED" ||
            existingBill?.status === "CREDIT_NOTE_ISSUED" ||
            savedCreditNoteBill?.status === "CREDIT_NOTE_ISSUED"
    )
    .map(status => (
        <option key={status} value={status}>
            {BILL_STATUS_LABELS[status]}
        </option>
    ))}

{existingBill?.status !== "CREDIT_NOTE_ISSUED" && (
    <option value="CREDIT_NOTE_ACTION">
        Credit Note
    </option>
)}
</select>
{(existingBill?.status === "CREDIT_NOTE_ISSUED" ||
    savedCreditNoteBill?.status === "CREDIT_NOTE_ISSUED") && (
    <button
        type="button"
        onClick={async () => {
            try {
                if (!existingBill?.id) {
                    alert("Original bill ID is missing.");
                    return;
                }

                const latestBill = await fetchClientBill(existingBill.id);

                if (!latestBill.creditNote) {
                    alert("Saved Credit Note details are not available.");
                    return;
                }

                setSavedCreditNoteBill(latestBill);
                setSelectedStatus("CREDIT_NOTE_ISSUED");
                setIsCreditNoteOpen(true);
            } catch (error) {
                console.error("Failed to load Credit Note:", error);
                alert(
                    error instanceof Error
                        ? error.message
                        : "Failed to load Credit Note.",
                );
            }
        }}
        className="rounded-md bg-primary px-3 py-1.5 text-sm text-white"
    >
        View Credit Note
    </button>
)}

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

<ClientBillEmailPreviewModal
    open={sendCreditNoteOpen}
    onClose={() => setSendCreditNoteOpen(false)}
    config={creditNoteDocumentConfig}
    items={creditNoteItems}
    clientEmail={client?.email ?? ""}
    eventName={event.title ?? event.client ?? ""}
    onSuccess={() => {}}
    creditNote={{
        ...creditNoteDocumentDetails,
        ...creditNoteBreakUpValues,
        items: creditNoteItems,
    } as Partial<ClientBill>}
    originalBill={existingBill}
    creditNoteClientDetails={{
        clientName: creditNoteClientDetails.clientName,
        gst: creditNoteClientDetails.gst,
        pan: creditNoteClientDetails.pan,
        billingAddress: creditNoteClientDetails.billingAddress,
        state: creditNoteClientDetails.state,
        stateCode: creditNoteClientDetails.stateCode,
        bankName: creditNoteClientDetails.bankName,
        accountNumber: creditNoteClientDetails.accountNumber,
        ifscCode: creditNoteClientDetails.ifscCode,
        branch: creditNoteClientDetails.branch,
    }}
    creditNoteBreakUpRows={creditNoteBreakUpRows}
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
