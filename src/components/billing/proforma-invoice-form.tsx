
"use client";

import { useEffect,useMemo, useState, type ReactNode } from "react";
import { ArrowLeft, Receipt, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { indianStates } from "@/constants/indian-states";
import type { EstimateDto } from "@/types/estimate";
import type { BillItemRow } from "./bill-items-table";
import {
    flattenEstimateItems,
    getEstimateItemAmount,
    getEstimateItemDetails,
    getEstimateItemName,
    getEstimateItemRate,
    getEstimateItemUnit,
   selectBillableEstimates,
} from "@/lib/utils/billing";
export interface ProformaInvoiceFormValues {
    invoiceDate: string;
    clientName: string;
    gst: string;
    pan: string;
    contact: string;
    phone: string;
    billingAddress: string;
    state: string;
    status: string;
    stateCode: string;
    customerType: string;
    isSez: boolean;
    bankName: string;
    accountNumber: string;
    ifscCode: string;
    branch: string;

}
    export interface ProformaInvoiceFormSubmitValues {
    details: ProformaInvoiceFormValues;
    estimateId: string;
estimateNo: string;

    items: BillItemRow[];
    breakup: {
        itemTotal: number;
        discount: number;
        taxableAmount: number;
        cgstPercent: number;
        cgstAmount: number;
        sgstPercent: number;
        sgstAmount: number;
        igstPercent: number;
        igstAmount: number;
        gstAmount: number;
        finalAmount: number;
        advance: number;
        balance: number;
        amountReceived: number;
tdsPaidByClient: number;
        outstanding: number;
    };
}
interface ProformaInvoiceFormProps {
    onBack: () => void;
    onSave: (values: ProformaInvoiceFormSubmitValues) => void;
    onPreview: (values: ProformaInvoiceFormSubmitValues) => void;
    onSend: (values: ProformaInvoiceFormSubmitValues) => void;
    initialValues?: Partial<ProformaInvoiceFormValues>;
    initialItems?: BillItemRow[];
initialBreakup?: ProformaInvoiceFormSubmitValues["breakup"];
    submitLabel?: string;
    invoiceNumber?: string;
    formTitle?: string;
    estimates?: EstimateDto[];
    children?: ReactNode;
}

const emptyValues: ProformaInvoiceFormValues = {
    invoiceDate: new Date().toISOString().slice(0, 10),
    clientName: "",
      status: "DRAFT",
    gst: "",
    pan: "",
    contact: "",
    phone: "",
    billingAddress: "",
    state: "",
    stateCode: "",
    customerType: "",
    isSez: false,
    bankName: "",
    accountNumber: "",
    ifscCode: "",
    branch: "",
   
};

export function ProformaInvoiceForm({
    onBack,
    onSave,
    onPreview,
    onSend,
    invoiceNumber = "",
    initialValues,
    initialItems,
    initialBreakup,
    formTitle = "Create Proforma Invoice",
    submitLabel = "Save Proforma Invoice",
     estimates = [],
    children,
}: ProformaInvoiceFormProps) {
    const [details, setDetails] =
        useState<ProformaInvoiceFormValues>({
            ...emptyValues,
            ...initialValues,
        });

    
    const [clientDetailsOpen, setClientDetailsOpen] = useState(false);
    const [pickItemsFromEstimate, setPickItemsFromEstimate] = useState(false);
const [estimatePickerOpen, setEstimatePickerOpen] = useState(false);
const [gstRatesManuallyEdited, setGstRatesManuallyEdited] = useState(false);

useEffect(() => {
    if (gstRatesManuallyEdited) return;

    const isSez =
        details.customerType === "SEZ_UNIT" ||
        details.customerType === "SEZ_DEVELOPER";

    const isRegularOrUnregistered =
        details.customerType === "REGULAR" ||
        details.customerType === "UNREGISTERED";

    const isSameState = details.stateCode === "32";

    let cgstPercent = 0;
    let sgstPercent = 0;
    let igstPercent = 0;

    if (!isSez && isRegularOrUnregistered) {
        if (isSameState) {
            cgstPercent = 9;
            sgstPercent = 9;
        } else if (details.stateCode) {
            igstPercent = 18;
        }
    }

    setProformaBreakup((previous) => {
        const cgstAmount =
            (previous.taxableAmount * cgstPercent) / 100;

        const sgstAmount =
            (previous.taxableAmount * sgstPercent) / 100;

        const igstAmount =
            (previous.taxableAmount * igstPercent) / 100;

        const gstAmount =
            cgstAmount + sgstAmount + igstAmount;

        const finalAmount =
            previous.taxableAmount + gstAmount;

        const outstanding = Math.max(
            0,
            finalAmount -
                previous.advance -
                previous.amountReceived -
                previous.tdsPaidByClient,
        );

        return {
            ...previous,
            cgstPercent,
            sgstPercent,
            igstPercent,
            cgstAmount,
            sgstAmount,
            igstAmount,
            gstAmount,
            finalAmount,
            outstanding,
            balance: outstanding,
        };
    });
}, [
    details.stateCode,
    details.customerType,
    gstRatesManuallyEdited,
]);


const billableEstimates = selectBillableEstimates(estimates);
const allEstimates = estimates;

const [selectedEstimateKey, setSelectedEstimateKey] = useState(
    billableEstimates[0]?.id ?? billableEstimates[0]?.versionTitle ?? "",
);

useEffect(() => {
    if (!selectedEstimateKey && billableEstimates.length > 0) {
        const firstEstimate = billableEstimates[0];

        setSelectedEstimateKey(
            firstEstimate.id ?? firstEstimate.versionTitle ?? "",
        );
    }
}, [billableEstimates, selectedEstimateKey]);
const [selectedEstimateItemIndexes, setSelectedEstimateItemIndexes] =
    useState<number[]>([]);
    const [estimatePopupManualItems, setEstimatePopupManualItems] =
    useState<BillItemRow[]>([]);
const [billItems, setBillItems] = useState<BillItemRow[]>(
    initialItems ?? [],
);
useEffect(() => {
    if (initialItems?.length || billItems.length > 0) return;

    const approvedEstimates = selectBillableEstimates(estimates);

    const approvedItems: BillItemRow[] = approvedEstimates.flatMap(
        (estimate) =>
            flattenEstimateItems(estimate).map((line) => ({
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
            })),
    );

    if (approvedItems.length > 0) {
        setBillItems(approvedItems);
    }
}, [estimates, initialItems, billItems.length]);
const [proformaBreakup, setProformaBreakup] = useState({
    itemTotal: initialBreakup?.itemTotal ?? 0,
    discount: initialBreakup?.discount ?? 0,
    taxableAmount: initialBreakup?.taxableAmount ?? 0,

    cgstPercent: initialBreakup?.cgstPercent ?? 9,
    cgstAmount: initialBreakup?.cgstAmount ?? 0,

    sgstPercent: initialBreakup?.sgstPercent ?? 9,
    sgstAmount: initialBreakup?.sgstAmount ?? 0,

    igstPercent: initialBreakup?.igstPercent ?? 0,
    igstAmount: initialBreakup?.igstAmount ?? 0,

    gstAmount: initialBreakup?.gstAmount ?? 0,
    finalAmount: initialBreakup?.finalAmount ?? 0,
    advance: initialBreakup?.advance ?? 0,
    amountReceived: initialBreakup?.amountReceived ?? 0,
    tdsPaidByClient: initialBreakup?.tdsPaidByClient ?? 0,
    balance: initialBreakup?.balance ?? 0,
    outstanding: initialBreakup?.outstanding ?? 0,
});
useEffect(() => {
    if (initialBreakup) {
        setProformaBreakup((previous) => ({
            ...previous,
            ...initialBreakup,
        }));
    }
}, [initialBreakup]);
const [editingBillItemIndex, setEditingBillItemIndex] = useState<number | null>(null);
const [editingBillItemDraft, setEditingBillItemDraft] = useState<BillItemRow | null>(null);

const [draggedCode, setDraggedCode] = useState<{
    sourceIndex: number;
    code: string;
    itemType: "SAC" | "HSN";
} | null>(null);
const baseAmount = useMemo(
    () =>
        billItems.reduce(
            (sum, item) => sum + (Number(item.amount) || 0),
            0,
        ),
    [billItems],
);
// Sync Item Total whenever the Item Summary changes.
// Sync Item Total and Taxable Amount whenever the Item Summary changes.
useEffect(() => {
    setProformaBreakup((previous) => {
        const itemTotal = baseAmount;
        const taxableAmount = Math.max(
            0,
            itemTotal - previous.discount,
        );

        const cgstAmount =
            (taxableAmount * previous.cgstPercent) / 100;

        const sgstAmount =
            (taxableAmount * previous.sgstPercent) / 100;

        const igstAmount =
            (taxableAmount * previous.igstPercent) / 100;

        const gstAmount =
            cgstAmount + sgstAmount + igstAmount;

        const finalAmount = taxableAmount + gstAmount;

        const outstanding = Math.max(
            0,
            finalAmount -
                previous.advance -
                previous.amountReceived -
                previous.tdsPaidByClient,
        );

        return {
            ...previous,
            itemTotal,
            taxableAmount,
            cgstAmount,
            sgstAmount,
            igstAmount,
            gstAmount,
            finalAmount,
            outstanding,
            balance: outstanding,
        };
    });
}, [baseAmount]);

const updateBreakupField = (
    field:
        | "itemTotal"
        | "discount"
        | "taxableAmount"
        | "cgstPercent"
        | "cgstAmount"
        | "sgstPercent"
        | "sgstAmount"
        | "igstPercent"
        | "igstAmount"
        | "gstAmount"
        | "finalAmount"
        | "advance"
        | "amountReceived"
        | "tdsPaidByClient",
    value: number,
) => {
    setProformaBreakup((previous) => {
        const next = {
            ...previous,
            [field]: value,
        };

        // Calculate taxable amount
        if (field === "itemTotal" || field === "discount") {
            next.taxableAmount = Math.max(
                0,
                next.itemTotal - next.discount,
            );
        }

        // Recalculate tax amounts when taxable amount or tax rates change
        const shouldRecalculateTaxes =
            field === "itemTotal" ||
            field === "discount" ||
            field === "taxableAmount" ||
            field === "cgstPercent" ||
            field === "sgstPercent" ||
            field === "igstPercent";

        if (shouldRecalculateTaxes) {
            next.cgstAmount =
                (next.taxableAmount * next.cgstPercent) / 100;

            next.sgstAmount =
                (next.taxableAmount * next.sgstPercent) / 100;

            next.igstAmount =
                (next.taxableAmount * next.igstPercent) / 100;
        }

        // If a tax amount is edited, update its percentage
        if (
            field === "cgstAmount" ||
            field === "sgstAmount" ||
            field === "igstAmount"
        ) {
            const percentField = field.replace(
                "Amount",
                "Percent",
            ) as "cgstPercent" | "sgstPercent" | "igstPercent";

            next[percentField] =
                next.taxableAmount > 0
                    ? (value / next.taxableAmount) * 100
                    : 0;
        }

        // Recalculate total GST
        if (
            shouldRecalculateTaxes ||
            field === "cgstAmount" ||
            field === "sgstAmount" ||
            field === "igstAmount"
        ) {
            next.gstAmount =
                next.cgstAmount +
                next.sgstAmount +
                next.igstAmount;
        }

        // Recalculate final amount
        if (
            shouldRecalculateTaxes ||
            field === "cgstAmount" ||
            field === "sgstAmount" ||
            field === "igstAmount" ||
            field === "gstAmount"
        ) {
            next.finalAmount =
                next.taxableAmount + next.gstAmount;
        }

        // Recalculate outstanding whenever bill or payment amounts change
        next.outstanding = Math.max(
            0,
            next.finalAmount -
                next.advance -
                next.amountReceived -
                next.tdsPaidByClient,
        );

        next.balance = next.outstanding;

        return next;
    });
};


const selectedEstimate = useMemo(
    () =>
        allEstimates.find(
            estimate =>
                (estimate.id ?? estimate.versionTitle ?? "") === selectedEstimateKey,
        ),
    [allEstimates, selectedEstimateKey],
);

const selectedEstimateItems = useMemo(
    () => (selectedEstimate ? flattenEstimateItems(selectedEstimate) : []),
    [selectedEstimate],
);

const handleToggleEstimateItem = (index: number) => {
    setSelectedEstimateItemIndexes((previous) =>
        previous.includes(index)
            ? previous.filter((itemIndex) => itemIndex !== index)
            : [...previous, index],
    );
};

const handleAddEstimatePopupManualItem = () => {
    const newItem: BillItemRow = {
        name: "",
        details: "",
        itemType: "SAC",
        sacHsnCode: "",
        quantity: 1,
        days: 1,
        unit: "nos",
        rate: 0,
        amount: 0,
        vendor: "",
    };

    setEstimatePopupManualItems((previous) => [
        ...previous,
        newItem,
    ]);
};

const handleUpdateEstimatePopupManualItem = (
    index: number,
    field: keyof BillItemRow,
    value: string | number,
) => {
    setEstimatePopupManualItems((previous) =>
        previous.map((item, itemIndex) => {
            if (itemIndex !== index) return item;

            const updated = {
                ...item,
                [field]: value,
            };

            const quantity =
                field === "quantity" ? Number(value) : Number(updated.quantity);

            const days =
                field === "days" ? Number(value) : Number(updated.days);

            const rate =
                field === "rate" ? Number(value) : Number(updated.rate);

            return {
                ...updated,
                quantity,
                days,
                rate,
                amount: quantity * days * rate,
            };
        }),
    );
};

const handleRemoveEstimatePopupManualItem = (index: number) => {
    setEstimatePopupManualItems((previous) =>
        previous.filter((_, itemIndex) => itemIndex !== index),
    );
};
const handleEditBillItem = (index: number) => {
    setEditingBillItemIndex(index);
    setEditingBillItemDraft({ ...billItems[index] });
};

const handleUpdateBillItemDraft = (
    field: keyof BillItemRow,
    value: string | number,
) => {
    setEditingBillItemDraft((previous) => {
        if (!previous) return previous;

        const updated = {
            ...previous,
            [field]: value,
        };

        const quantity =
            updated.unit?.trim() === "Lump Sum"
                ? 1
                : Number(updated.quantity);

        return {
            ...updated,
            quantity,
            amount:
                quantity *
                Number(updated.days ?? 1) *
                Number(updated.rate),
        };
    });
};

const handleSaveBillItem = () => {
    if (editingBillItemIndex === null || !editingBillItemDraft) return;

    setBillItems((previous) =>
        previous.map((item, index) =>
            index === editingBillItemIndex
                ? editingBillItemDraft
                : item,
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
    setBillItems((previous) =>
        previous.filter((_, itemIndex) => itemIndex !== index),
    );

    setSelectedEstimateItemIndexes([]);
    setEditingBillItemIndex(null);
    setEditingBillItemDraft(null);
};

const handleUpdateItemCode = (
    index: number,
    field: "itemType" | "sacHsnCode",
    value: string,
) => {
    setBillItems((previous) =>
        previous.map((item, itemIndex) =>
            itemIndex === index
                ? { ...item, [field]: value }
                : item,
        ),
    );

    if (editingBillItemIndex === index) {
        setEditingBillItemDraft((previous) =>
            previous ? { ...previous, [field]: value } : previous,
        );
    }
};

const handleCodeDrop = (targetIndex: number) => {
    if (!draggedCode || draggedCode.sourceIndex === targetIndex) {
        setDraggedCode(null);
        return;
    }

    setBillItems((previous) =>
        previous.map((item, index) =>
            index === targetIndex
                ? {
                      ...item,
                      sacHsnCode: draggedCode.code,
                      itemType: draggedCode.itemType,
                  }
                : item,
        ),
    );

    if (editingBillItemIndex === targetIndex) {
        setEditingBillItemDraft((previous) =>
            previous
                ? {
                      ...previous,
                      sacHsnCode: draggedCode.code,
                      itemType: draggedCode.itemType,
                  }
                : previous,
        );
    }

    setDraggedCode(null);
};

useEffect(() => {
        setDetails({
            ...emptyValues,
            ...initialValues,
        });
    }, [initialValues]);

    const inputClass =
        "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary";

    const handleChange = (
        field: keyof ProformaInvoiceFormValues,
        value: string,
    ) => {
        setDetails((previous) => ({
            ...previous,
            [field]: value,
        }));
    };

    const renderInput = (
        label: string,
        field: Exclude<keyof ProformaInvoiceFormValues, "isSez">,
    ) => (
        <div>
            <label className="mb-1 block text-xs text-muted-foreground">
                {label}
            </label>
            <input
                className={inputClass}
                value={details[field]}
                onChange={(e) => handleChange(field, e.target.value)}
            />
        </div>
    );

    return (
        <div className="space-y-5">
            <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground">
                    {formTitle}
                </h3>

                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    icon={<ArrowLeft size={14} />}
                    onClick={onBack}
                >
                    Back to Proforma Invoices
                </Button>
            </div>
 <section className="rounded-lg border border-border bg-surface p-4">
                <button
                    type="button"
                    onClick={() =>
                        setClientDetailsOpen(!clientDetailsOpen)
                    }
                    className="flex w-full items-center justify-between"
                >
                    <h4 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                        <Receipt size={14} />
                        Client Details
                    </h4>
                    <span className="text-xs text-muted-foreground">
                        {clientDetailsOpen ? "▲" : "▼"}
                    </span>
                </button>

                {clientDetailsOpen && (
                    <div className="mt-4 space-y-5">
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
                            <div className="space-y-4">
                                {renderInput("Client Name", "clientName")}
                                <div>
                                    <label className="mb-1 block text-xs text-muted-foreground">
                                        Billing Address
                                    </label>
                                    <textarea
                                        className={inputClass}
                                        rows={4}
                                        value={details.billingAddress}
                                        onChange={(e) =>
                                            handleChange(
                                                "billingAddress",
                                                e.target.value,
                                            )
                                        }
                                    />
                                </div>
                            </div>

                            <div className="space-y-4">
                                {renderInput("GSTIN", "gst")}
                                {renderInput("Contact Person", "contact")}
                                {renderInput("Phone", "phone")}
                            </div>

                            <div className="space-y-4">
                                {renderInput("PAN", "pan")}

                                <div>
                                    <label className="mb-1 block text-xs text-muted-foreground">
                                        State *
                                    </label>
                                    <select
                                        className={inputClass}
                                        value={details.state}
                                        onChange={(e) => {
                                            const state = e.target.value;
                                            setGstRatesManuallyEdited(false);
                                            const selected = indianStates.find(
                                                (item) => item.value === state,
                                            );

                                            setDetails((previous) => ({
                                                ...previous,
                                                state,
                                                stateCode: selected?.code ?? "",
                                            }));
                                        }}
                                    >
                                        <option value="">Select State</option>
                                        {indianStates.map((item) => (
                                            <option
                                                key={item.value}
                                                value={item.value}
                                            >
                                                {item.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="mb-1 block text-xs text-muted-foreground">
                                        State Code
                                    </label>
                                    <input
                                        className={`${inputClass} bg-muted`}
                                        value={details.stateCode}
                                        readOnly
                                    />
                                </div>
                            </div>

                            <div className="space-y-4">
                                <div>
                                    <label className="mb-1 block text-xs text-muted-foreground">
                                        Customer Type *
                                    </label>
                                    <select
                                        className={inputClass}
                                        value={details.customerType}
                                        onChange={(e) => {
                                            const customerType = e.target.value;
                                            setGstRatesManuallyEdited(false);
                                            setDetails((previous) => ({
                                                ...previous,
                                                customerType,
                                                isSez:
                                                    customerType === "SEZ_UNIT" ||
                                                    customerType === "SEZ_DEVELOPER",
                                            }));
                                        }}
                                    >
                                        <option value="">Select Customer Type</option>
                                        <option value="REGULAR">Regular (B2B)</option>
                                        <option value="SEZ_UNIT">SEZ Unit</option>
                                        <option value="SEZ_DEVELOPER">SEZ Developer</option>
                                        <option value="UNREGISTERED">Unregistered (B2C)</option>
                                        <option value="EXPORT">Export</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="mb-1 block text-xs text-muted-foreground">
                                        SEZ Client
                                    </label>
                                    <input
                                        className={`${inputClass} bg-muted`}
                                        value={details.isSez ? "Yes" : "No"}
                                        readOnly
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="rounded-lg border border-border p-4">
                            <h4 className="text-sm font-semibold text-foreground">
                                Our Bank Details (For Payments)
                            </h4>

                            <p className="mt-1 text-xs text-muted-foreground">
                                These details will be shared with your client.
                                You can edit them if required.
                            </p>

                            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                {renderInput("Bank Name", "bankName")}
                                {renderInput("Account Number", "accountNumber")}
                                {renderInput("IFSC Code", "ifscCode")}
                                {renderInput("Branch", "branch")}
                            </div>
                        </div>
                    </div>
                )}
            </section>

           
        
<section className="rounded-lg border border-border bg-surface p-4">
    <h4 className="text-sm font-semibold text-foreground">
        Select Estimate
    </h4>

    <div className="mt-4 flex flex-wrap items-end gap-4">
        <label className="flex items-center gap-2 text-sm text-foreground">
            <input
                type="checkbox"
                checked={pickItemsFromEstimate}
                onChange={(e) => {
                    setPickItemsFromEstimate(e.target.checked);
                }}
            />
            Pick Items from Estimate
        </label>

        {pickItemsFromEstimate && (
            <>
                <div>
                    <label className="mb-1 block text-xs text-muted-foreground">
                         Estimate
                    </label>

                    <select
                        className={`${inputClass} w-56`}
                        value={selectedEstimateKey}
                        onChange={(e) => {
                            setSelectedEstimateKey(e.target.value);
                            setSelectedEstimateItemIndexes([]);
                        }}
                    >
                        <option value="">Select Estimate</option>

                        {allEstimates.map((estimate) => {
                            const estimateKey =
                                estimate.id ?? estimate.versionTitle ?? "";

                            return (
                                <option key={estimateKey} value={estimateKey}>
                                    {estimate.versionTitle ?? estimateKey}
                                </option>
                            );
                        })}
                    </select>
                </div>

                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setEstimatePickerOpen(true)}
                    disabled={!selectedEstimate}
                >
                    Choose Items
                </Button>
            </>
        )}
    </div>

    {allEstimates.length === 0 && (
    <p className="mt-2 text-xs text-muted-foreground">
        No estimates available for this event.
    </p>
)}
</section>


        
{estimatePickerOpen && selectedEstimate && (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
        <section className="flex max-h-[85vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-border bg-surface p-5 shadow-lg">

            {/* Header */}
           <div className="mb-4 flex items-center justify-between">
    <div>
        <h4 className="text-sm font-semibold text-foreground">
            Select Items from Estimate
        </h4>
        <p className="mt-1 text-xs text-muted-foreground">
            Select estimate items or add new items directly.
        </p>
    </div>

    <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={handleAddEstimatePopupManualItem}
    >
        + Add Item
    </Button>
</div>

            {/* Estimate Items Table */}
            {selectedEstimateItems.length === 0 ? (
                <div className="rounded-lg border border-border p-6 text-center">
                    <p className="text-sm text-muted-foreground">
                        No items found in this estimate.
                    </p>
                </div>
            ) : (
                <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-border">
                    <table className="w-full min-w-[750px] text-sm">
                        <thead className="sticky top-0 z-10 bg-muted/50">
                            <tr className="border-b border-border">
                                <th className="w-12 px-3 py-3 text-center">
                                    Select
                                </th>
                                <th className="px-3 py-3 text-left">
                                    Item
                                </th>
                                <th className="px-3 py-3 text-left">
                                    Description
                                </th>
                                <th className="px-3 py-3 text-right">
                                    Qty
                                </th>
                                <th className="px-3 py-3 text-right">
                                    Days
                                </th>
                                <th className="px-3 py-3 text-left">
                                    Unit
                                </th>
                                <th className="px-3 py-3 text-right">
                                    Unit Price
                                </th>
                                <th className="px-3 py-3 text-right">
                                    Total
                                </th>
                            </tr>
                        </thead>

                        <tbody>
                            {selectedEstimateItems.map((line, index) => (
                                <tr
                                    key={index}
                                    className="border-b border-border last:border-0 hover:bg-muted/30"
                                >
                                    <td className="px-3 py-3 text-center">
                                        <input
                                            type="checkbox"
                                            checked={selectedEstimateItemIndexes.includes(index)}
                                            onChange={() =>
                                                handleToggleEstimateItem(index)
                                            }
                                            className="h-4 w-4 cursor-pointer accent-primary"
                                        />
                                    </td>

                                    <td className="px-3 py-3 font-medium text-foreground">
                                        {getEstimateItemName(line)}
                                    </td>

                                    <td className="px-3 py-3 text-muted-foreground">
                                        {getEstimateItemDetails(line) || "-"}
                                    </td>

                                    <td className="px-3 py-3 text-right">
                                        {line.quantity ?? 0}
                                    </td>

                                    <td className="px-3 py-3 text-right">
                                        {line.days ?? 1}
                                    </td>

                                    <td className="px-3 py-3">
                                        {getEstimateItemUnit(line)}
                                    </td>

                                    <td className="px-3 py-3 text-right">
                                        ₹{getEstimateItemRate(line).toLocaleString("en-IN")}
                                    </td>

                                    <td className="px-3 py-3 text-right font-medium">
                                        ₹{getEstimateItemAmount(line).toLocaleString("en-IN")}
                                    </td>
                                </tr>
                            ))}
                            {estimatePopupManualItems.map((item, index) => (
    <tr
        key={`manual-${index}`}
        className="border-b border-border bg-muted/20"
    >
        <td className="px-3 py-2 text-center">
            <span className="text-xs text-muted-foreground">
                New
            </span>
        </td>

        <td className="px-2 py-2">
            <input
                className="w-32 rounded border border-border bg-background px-2 py-1"
                value={item.name}
                placeholder="Item name"
                onChange={(e) =>
                    handleUpdateEstimatePopupManualItem(
                        index,
                        "name",
                        e.target.value,
                    )
                }
            />
        </td>

        <td className="px-2 py-2">
            <input
                className="w-40 rounded border border-border bg-background px-2 py-1"
                value={item.details ?? ""}
                placeholder="Description"
                onChange={(e) =>
                    handleUpdateEstimatePopupManualItem(
                        index,
                        "details",
                        e.target.value,
                    )
                }
            />
        </td>

        <td className="px-2 py-2">
            <input
                type="number"
                min="0"
                className="w-16 rounded border border-border bg-background px-2 py-1 text-right"
                value={item.quantity}
                onChange={(e) =>
                    handleUpdateEstimatePopupManualItem(
                        index,
                        "quantity",
                        Number(e.target.value),
                    )
                }
            />
        </td>

        <td className="px-2 py-2">
            <input
                type="number"
                min="0"
                className="w-16 rounded border border-border bg-background px-2 py-1 text-right"
                value={item.days}
                onChange={(e) =>
                    handleUpdateEstimatePopupManualItem(
                        index,
                        "days",
                        Number(e.target.value),
                    )
                }
            />
        </td>

        <td className="px-2 py-2">
            <input
                className="w-20 rounded border border-border bg-background px-2 py-1"
                value={item.unit ?? "nos"}
                onChange={(e) =>
                    handleUpdateEstimatePopupManualItem(
                        index,
                        "unit",
                        e.target.value,
                    )
                }
            />
        </td>

        <td className="px-2 py-2">
            <input
                type="number"
                min="0"
                className="w-24 rounded border border-border bg-background px-2 py-1 text-right"
                value={item.rate}
                onChange={(e) =>
                    handleUpdateEstimatePopupManualItem(
                        index,
                        "rate",
                        Number(e.target.value),
                    )
                }
            />
        </td>

        <td className="px-2 py-2 text-right font-medium">
            ₹{item.amount.toLocaleString("en-IN")}
        </td>

        <td className="px-2 py-2 text-center">
            <button
                type="button"
                className="text-destructive hover:underline"
                onClick={() =>
                    handleRemoveEstimatePopupManualItem(index)
                }
            >
                Remove
            </button>
        </td>
    </tr>
))}
                        </tbody>
                    </table>
                </div>
            )}


            {/* Footer */}
            <div className="mt-4 flex justify-end gap-2 border-t border-border pt-4">
                <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEstimatePickerOpen(false)}
                >
                    Cancel
                </Button>

                <Button
    type="button"
  onClick={() => {
    const selectedItems: BillItemRow[] =
        selectedEstimateItemIndexes
            .map((index) => selectedEstimateItems[index])
            .filter(Boolean)
            .map((line) => ({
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

    const validManualItems = estimatePopupManualItems.filter(
        (item) => item.name.trim() !== "",
    );

    const itemsToAdd = [...selectedItems, ...validManualItems];

    setBillItems((previous) => [
    ...previous,
    ...itemsToAdd,
]);

    setEstimatePopupManualItems([]);
    setSelectedEstimateItemIndexes([]);
    setEstimatePickerOpen(false);
}}
>
    Add Items
</Button>
            </div>
        </section>
    </div>
)}


           
<section className="rounded-lg border border-border bg-surface p-4">
    <h4 className="text-sm font-semibold text-foreground">
        Proforma Invoice Details
    </h4>

    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
            <label className="mb-1 block text-xs text-muted-foreground">
                Proforma Invoice Number
            </label>
            <input
                className={`${inputClass} bg-muted`}
                value={invoiceNumber || "Generated on save"}
                readOnly
            />
        </div>

        {renderInput("Invoice Date", "invoiceDate")}
    </div>
</section>

                

{ (
    <section className="space-y-3 rounded-xl border border-border bg-surface p-5 shadow-sm">
        <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">
                Proforma Invoice Items Summary
            </h3>

            <Button
                type="button"
                size="sm"
                onClick={() => {
                    const newItem: BillItemRow = {
                        name: "",
                        details: "",
                        itemType: "SAC",
                        sacHsnCode: "",
                        quantity: 1,
                        days: 1,
                        unit: "nos",
                        rate: 0,
                        amount: 0,
                        vendor: "",
                    };

                    setBillItems(previous => [...previous, newItem]);
                    setEditingBillItemIndex(billItems.length);
                    setEditingBillItemDraft(newItem);
                }}
                disabled={editingBillItemIndex !== null}
            >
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
                    {billItems.map((item, index) => {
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
                                                handleUpdateBillItemDraft("name", e.target.value)
                                            }
                                        />
                                    ) : item.name}
                                </td>

                                <td className="px-3 py-3">
                                    {isEditing ? (
                                        <input
                                            className="w-40 rounded border border-border bg-background px-2 py-1"
                                            value={currentItem.details ?? ""}
                                            onChange={e =>
                                                handleUpdateBillItemDraft("details", e.target.value)
                                            }
                                        />
                                    ) : item.details || "-"}
                                </td>

                                <td className="px-3 py-3">
                                    <select
                                        value={currentItem.itemType ?? "SAC"}
                                        onChange={e =>
                                            handleUpdateItemCode(index, "itemType", e.target.value)
                                        }
                                        className="w-24 rounded border border-border bg-background px-2 py-1 text-sm"
                                    >
                                        <option value="SAC">SAC</option>
                                        <option value="HSN">HSN</option>
                                    </select>
                                </td>

                                <td className="px-3 py-3">
                                    <div className="flex items-center gap-1">
                                        <input
                                            type="text"
                                            value={currentItem.sacHsnCode ?? ""}
                                            onChange={e =>
                                                handleUpdateItemCode(index, "sacHsnCode", e.target.value)
                                            }
                                            placeholder={
                                                (currentItem.itemType ?? "SAC") === "SAC"
                                                    ? "SAC code"
                                                    : "HSN code"
                                            }
                                            className="w-28 rounded border border-border bg-background px-2 py-1 text-sm"
                                        />

                                        <button
                                            type="button"
                                            draggable={Boolean(currentItem.sacHsnCode?.trim())}
                                            onDragStart={e => {
                                                if (!currentItem.sacHsnCode?.trim()) {
                                                    e.preventDefault();
                                                    return;
                                                }

                                                setDraggedCode({
                                                    sourceIndex: index,
                                                    code: currentItem.sacHsnCode,
                                                    itemType: currentItem.itemType ?? "SAC",
                                                });

                                                e.dataTransfer.effectAllowed = "copy";
                                                e.dataTransfer.setData(
                                                    "text/plain",
                                                    currentItem.sacHsnCode,
                                                );
                                            }}
                                            onDragEnd={() => setDraggedCode(null)}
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
                                                handleUpdateBillItemDraft("quantity", Number(e.target.value))
                                            }
                                        />
                                    ) : item.quantity}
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
                                                handleUpdateBillItemDraft("days", Number(e.target.value))
                                            }
                                        />
                                    ) : item.days}
                                </td>

                                <td className="px-3 py-3">
                                    {isEditing ? (
                                        <input
                                            className="w-24 rounded border border-border bg-background px-2 py-1"
                                            value={currentItem.unit ?? "nos"}
                                            onChange={e =>
                                                handleUpdateBillItemDraft("unit", e.target.value)
                                            }
                                        />
                                    ) : item.unit || "nos"}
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
                                                handleUpdateBillItemDraft("rate", Number(e.target.value))
                                            }
                                        />
                                    ) : `₹${(item.rate ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                                </td>

                                <td className="px-3 py-3 text-right font-medium">
                                    ₹{(currentItem.amount ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </td>

                                <td className="px-3 py-3">
                                    <div className="flex items-center justify-center gap-1">
                                        {isEditing ? (
                                            <>
                                                <Button type="button" size="sm" onClick={handleSaveBillItem}>
                                                    Save
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={handleCancelBillItem}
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
                                                    onClick={() => handleEditBillItem(index)}
                                                    disabled={editingBillItemIndex !== null}
                                                    aria-label="Edit item"
                                                    title="Edit"
                                                >
                                                   <Pencil className="h-4 w-4" />
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() => handleDeleteBillItem(index)}
                                                    disabled={editingBillItemIndex !== null}
                                                 aria-label="Delete item"
    title="Delete"
>
    <Trash2 className="h-4 w-4 text-destructive" />
                                                </Button>
                                            </>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>

        <div className="flex items-center justify-between border-t border-border px-3 py-3">
            <span className="text-sm font-semibold text-foreground">Total</span>
            <span className="text-sm font-semibold text-foreground">
                ₹{baseAmount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
        </div>
    </section>
)}




{billItems.length > 0 && (
    <section className="space-y-4 rounded-xl border border-border bg-surface p-4 shadow-sm">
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
                    {([
                        ["Item Total", "itemTotal"],
                        ["Discount", "discount"],
                        ["Taxable Value", "taxableAmount"],
                    ] as const).map(([label, key]) => (
                        <tr key={key} className="border-t border-border">
                            <td className="px-3 py-3 font-medium text-muted-foreground">
                                {label}
                            </td>
                            <td className="px-3 py-2 text-right">
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    className={`${inputClass} ml-auto w-32 text-right`}
                                    value={Number(proformaBreakup[key].toFixed(2))}
                                    onChange={(e) =>
                                        updateBreakupField(
                                            key,
                                            Number(e.target.value) || 0,
                                        )
                                    }
                                />
                            </td>
                        </tr>
                    ))}

                    {/* CGST AND SGST */}
                    {details.customerType !== "SEZ_UNIT" &&
                        details.customerType !== "SEZ_DEVELOPER" &&
                        details.stateCode === "32" && (
                            <>
                                {([
                                    ["CGST (%)", "cgstPercent"],
                                    ["CGST Amount", "cgstAmount"],
                                    ["SGST (%)", "sgstPercent"],
                                    ["SGST Amount", "sgstAmount"],
                                ] as const).map(([label, key]) => (
                                    <tr key={key} className="border-t border-border">
                                        <td className="px-3 py-3 font-medium text-muted-foreground">
                                            {label}
                                        </td>
                                        <td className="px-3 py-2 text-right">
                                            <input
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                className={`${inputClass} ml-auto w-32 text-right`}
                                                value={
    key === "cgstPercent" || key === "sgstPercent"
        ? proformaBreakup[key]
        : Number(proformaBreakup[key].toFixed(2))
}
                                                onChange={(e) => {
                                                    if (
                                                        key === "cgstPercent" ||
                                                        key === "sgstPercent"
                                                    ) {
                                                        setGstRatesManuallyEdited(true);
                                                    }

                                                    updateBreakupField(
                                                        key,
                                                        Number(e.target.value) || 0,
                                                    );
                                                }}
                                            />
                                        </td>
                                    </tr>
                                ))}
                            </>
                        )}

                    {/* IGST */}
                    {(details.customerType === "SEZ_UNIT" ||
                        details.customerType === "SEZ_DEVELOPER" ||
                        (details.stateCode !== "32" &&
                            Boolean(details.stateCode))) && (
                        <>
                            {([
                                ["IGST (%)", "igstPercent"],
                                ["IGST Amount", "igstAmount"],
                            ] as const).map(([label, key]) => (
                                <tr key={key} className="border-t border-border">
                                    <td className="px-3 py-3 font-medium text-muted-foreground">
                                        {label}
                                    </td>
                                    <td className="px-3 py-2 text-right">
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            className={`${inputClass} ml-auto w-32 text-right`}
                                            value={
    key === "igstPercent"
        ? proformaBreakup[key]
        : Number(proformaBreakup[key].toFixed(2))
}
                                            onChange={(e) => {
                                                if (key === "igstPercent") {
                                                    setGstRatesManuallyEdited(true);
                                                }

                                                updateBreakupField(
                                                    key,
                                                    Number(e.target.value) || 0,
                                                );
                                            }}
                                        />
                                    </td>
                                </tr>
                            ))}
                        </>
                    )}

                    {/* TOTAL GST */}
                    <tr className="border-t border-border">
                        <td className="px-3 py-3 font-medium text-muted-foreground">
                            Total GST
                        </td>
                        <td className="px-3 py-2 text-right">
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                className={`${inputClass} ml-auto w-32 text-right`}
                                value={Number(proformaBreakup.gstAmount.toFixed(2))}
                                onChange={(e) =>
                                    updateBreakupField(
                                        "gstAmount",
                                        Number(e.target.value) || 0,
                                    )
                                }
                            />
                        </td>
                    </tr>

                    {/* FINAL AMOUNT */}
                    <tr className="border-t border-border bg-primary/10">
                        <td className="px-3 py-3 font-bold text-primary">
                            Total Amount After Tax
                        </td>
                        <td className="px-3 py-2 text-right">
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                className="w-32 rounded-md border border-primary/30 bg-primary/5 px-2 py-1.5 text-right font-bold text-primary"
                               value={Number(proformaBreakup.finalAmount.toFixed(2))}
                                onChange={(e) =>
                                    updateBreakupField(
                                        "finalAmount",
                                        Number(e.target.value) || 0,
                                    )
                                }
                            />
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>

        {/* STATUS */}
        <div className="max-w-sm border-t border-border pt-4">
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Status
            </label>

            <select
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                value={details.status}
                onChange={(e) =>
                    setDetails((previous) => ({
                        ...previous,
                        status: e.target.value,
                    }))
                }
            >
                <option value="DRAFT">Draft</option>
                <option value="PENDING">Pending</option>
                <option value="PARTIALLY_PAID">Partially Paid</option>
                <option value="PAID">Paid</option>
                <option value="CANCELLED">Cancelled</option>
            </select>
        </div>
    </section>
)}

{children}

          <div className="flex justify-end gap-2">
    <Button
        type="button"
        variant="outline"
        onClick={onBack}
    >
        Cancel
    </Button>

    <Button
        type="button"
        variant="outline"
        disabled={!details.clientName.trim()}
        onClick={() =>
            onPreview({
                details,
                estimateId: selectedEstimate?.id ?? "",
                estimateNo: selectedEstimate?.versionTitle ?? "",
                items: billItems,
                breakup: proformaBreakup,
            })
        }
    >
        Preview
    </Button>

    <Button
        type="button"
        variant="outline"
        disabled={!details.clientName.trim()}
        onClick={() =>
            onSend({
                details,
                estimateId: selectedEstimate?.id ?? "",
                estimateNo: selectedEstimate?.versionTitle ?? "",
                items: billItems,
                breakup: proformaBreakup,
            })
        }
    >
        Send to Client
    </Button>

    <Button
        type="button"
        disabled={!details.clientName.trim()}
        onClick={() =>
            onSave({
                details,
                estimateId: selectedEstimate?.id ?? "",
                estimateNo: selectedEstimate?.versionTitle ?? "",
                items: billItems,
                breakup: proformaBreakup,
            })
        }
    >
       {submitLabel}
    </Button>
</div>
        </div>
    );
}
