
"use client";

import { useEffect, useState } from "react";
import type { ClientBill } from "@/types/bill";
import {
    ClientBillForm,
    type ClientBillDetails,
} from "./client-bill-form";
import type { BillItemRow } from "./bill-items-table";
import { InlineUnitSelect } from "@/components/ui";
import { QUANTITY_UNITS } from "@/lib/utils/artifact-utils";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { ChevronDown, Send,Pencil, Trash2 } from "lucide-react";

const CLIENT_BILL_UNIT_OPTIONS = [...QUANTITY_UNITS, "Lump Sum"] as const;
interface CreditNoteFormProps {
    originalBill: ClientBill;
    clientDetails: ClientBillDetails;
    onClientDetailsChange: (details: ClientBillDetails) => void;
    items: BillItemRow[];
    // Credit Note Estimate Picker
estimates: {
    id?: string;
    versionTitle?: string;
    title?: string;
}[];
creditNotePickItemsFromEstimate: boolean;
setCreditNotePickItemsFromEstimate: (checked: boolean) => void;
creditNoteEstimatePickerOpen: boolean;
setCreditNoteEstimatePickerOpen: (open: boolean) => void;
creditNoteSelectedEstimateKey: string;
setCreditNoteSelectedEstimateKey: (key: string) => void;
creditNoteSelectedEstimateItems: {
    item?: string | null;
    specification?: string | null;
    description?: string | null;
    unit?: string | null;
    quantity?: number | null;
    days?: number | null;
    pricePerItem?: number | null;
    rate?: number | null;
    unitCost?: number | null;
    finalAmt?: number | null;
    total?: number | null;
}[];
creditNoteDraftEstimateItemIndexes: number[];
handleOpenCreditNoteEstimatePicker: () => void;
handleToggleCreditNoteEstimateItem: (index: number) => void;
handleAddCreditNoteManualItem: () => void;
handleUpdateCreditNoteManualItem: (
    index: number,
    field: string,
    value: string,
) => void;
handleRemoveCreditNoteManualItem: (index: number) => void;
handleConfirmCreditNoteEstimateSelection: () => void;
creditNoteDraftAdditionalItems: {
    name: string;
    details: string;
    itemType: "SAC" | "HSN";
    sacHsnCode: string;
    quantity: number;
    days: number;
    unit: string;
    rate: number;
    amount: number;
}[];
creditNoteAdditionalItems: BillItemRow[];
    receivedInput: string | number;
tdsReceivedInput: string | number;
onReceivedChange: (value: string) => void;
onTdsReceivedChange: (value: string) => void;
    breakUpValues: {
    itemTotal: number;
    gstPercent: number;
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
    balance: number;
    advance: number;
    outstanding: number;
};
breakUpRows: {
    label: string;
    value: number;
    key: keyof CreditNoteFormProps["breakUpValues"];
    highlight?: boolean;
}[];

onBreakUpChange: (
    field: keyof CreditNoteFormProps["breakUpValues"],
    value: string,
) => void;

    onAddItem: () => void;
    onEditItem: (index: number) => void;
    onUpdateItem: (
        field: keyof BillItemRow,
        value: string | number,
    ) => void;
    onUpdateItemCode: (
        index: number,
        field: "itemType" | "sacHsnCode",
        value: string,
    ) => void;
    onSaveItem: () => void;
    onCancelItem: () => void;
    onDeleteItem: (index: number) => void;
    editingItemIndex: number | null;
    editingItemDraft: BillItemRow | null;
    onBack: () => void;
    onPreview: () => void;
    onSendToClient: () => void;
    onSave: (creditNote: Partial<ClientBill>) => Promise<void>;
     onCreditNoteDetailsChange: (details: {
        creditNoteNumber: string;
        creditNoteDate: string;
        creditNoteReason: string;
    }) => void;
}

export default function CreditNoteForm({
    originalBill,
    clientDetails: initialClientDetails,
    onClientDetailsChange,
    onCreditNoteDetailsChange,
    items,
    estimates,
creditNotePickItemsFromEstimate,
setCreditNotePickItemsFromEstimate,
creditNoteEstimatePickerOpen,
setCreditNoteEstimatePickerOpen,
creditNoteSelectedEstimateKey,
setCreditNoteSelectedEstimateKey,
creditNoteSelectedEstimateItems,
creditNoteDraftEstimateItemIndexes,
handleOpenCreditNoteEstimatePicker,
handleToggleCreditNoteEstimateItem,
handleAddCreditNoteManualItem,
handleUpdateCreditNoteManualItem,
handleRemoveCreditNoteManualItem,
handleConfirmCreditNoteEstimateSelection,
creditNoteDraftAdditionalItems,
    breakUpRows,
    onBreakUpChange,
    breakUpValues,
    receivedInput,
tdsReceivedInput,
onReceivedChange,
onTdsReceivedChange,
    onAddItem,
    onEditItem,
    onUpdateItem,
    onUpdateItemCode,
    onSaveItem,
    onCancelItem,
    onDeleteItem,
    editingItemIndex,
    editingItemDraft,
    onBack,
onPreview,
onSendToClient,
    onSave,
}: CreditNoteFormProps) {

    const [creditNoteNumber, setCreditNoteNumber] = useState("");
    const [creditNoteDate, setCreditNoteDate] = useState(
        new Date().toISOString().slice(0, 10),
    );
    const [creditNoteReason, setCreditNoteReason] = useState("");
useEffect(() => {
    onCreditNoteDetailsChange({
        creditNoteNumber,
        creditNoteDate,
        creditNoteReason,
    });
}, [
    creditNoteNumber,
    creditNoteDate,
    creditNoteReason,
    onCreditNoteDetailsChange,
]);
 
const [draggedCode, setDraggedCode] = useState<{
    sourceIndex: number;
    code: string;
    itemType: "SAC" | "HSN";
} | null>(null);

const handleCreditNoteCodeDrop = (targetIndex: number) => {
    if (!draggedCode) return;

    const { code, itemType } = draggedCode;

    onUpdateItemCode(targetIndex, "itemType", itemType);
    onUpdateItemCode(targetIndex, "sacHsnCode", code);

    setDraggedCode(null);
};
   
useEffect(() => {
    let savedCreditNote: Partial<ClientBill> | null = null;

    if (originalBill.creditNote) {
        if (typeof originalBill.creditNote === "object") {
            savedCreditNote = originalBill.creditNote;
        } else {
            try {
                savedCreditNote = JSON.parse(
                    originalBill.creditNote
                ) as Partial<ClientBill>;
            } catch (error) {
                console.error(
                    "Unable to parse saved Credit Note:",
                    error
                );
            }
        }
    }

    setCreditNoteNumber(
        savedCreditNote?.creditNoteNumber ??
        originalBill.creditNoteNumber ??
        "",
    );

    setCreditNoteDate(
        savedCreditNote?.creditNoteDate?.slice(0, 10) ??
        originalBill.creditNoteDate?.slice(0, 10) ??
        new Date().toISOString().slice(0, 10),
    );

    setCreditNoteReason(
        savedCreditNote?.creditNoteReason ??
        originalBill.creditNoteReason ??
        "",
    );
}, [originalBill]);

const handleSave = async () => {
    try {
        await onSave({
            ...originalBill,
            id: undefined,
            ...initialClientDetails,
             // Map form field names to API field names
    clientName: initialClientDetails.clientName,
gstn: initialClientDetails.gst,
pan: initialClientDetails.pan,
contact: initialClientDetails.contact,
phone: initialClientDetails.phone,
billAddress: initialClientDetails.billingAddress,
            creditNoteNumber,
            creditNoteDate: new Date(
                `${creditNoteDate}T00:00:00.000Z`
            ).toISOString(),
            creditNoteReason,

            items: items.map((item, index) => {
                const originalItem = originalBill.items?.[index];

                return {
                    item: item.name,
                    inventoryID: originalItem?.inventoryID ?? null,
                    pickupDate: originalItem?.pickupDate ?? null,
                    returnDate: originalItem?.returnDate ?? null,
                    poc: originalItem?.poc ?? null,
                    quantity: item.quantity,
                    pricePerItem: item.rate,
                    deadlineDate: originalItem?.deadlineDate ?? null,
                    itemStatus: originalItem?.itemStatus ?? false,
                    finalAmt: item.amount,
                    category: originalItem?.category ?? null,
                    status: originalItem?.status ?? null,
                    unit: item.unit ?? "",
                    subCategory: originalItem?.subCategory ?? null,
                    description: item.details ?? "",
                    vendor: item.vendor ?? "",
                    estimateTitle: originalItem?.estimateTitle ?? null,
                    vendorID: originalItem?.vendorID ?? null,
                    itemType: item.itemType ?? "SAC",
                    sacHsnCode: item.sacHsnCode ?? "",
                    reverseChargeApplicable:
                        item.reverseChargeApplicable ?? false,
                    days: item.days ?? 1,
                };
            }),

            discount: breakUpValues.discount,
            billAmt: breakUpValues.taxableAmount,
            // Save the individual GST amounts
isgst: breakUpValues.igstAmount,
scgst: breakUpValues.cgstAmount + breakUpValues.sgstAmount,
cgstPercent: breakUpValues.cgstPercent,
sgstPercent: breakUpValues.sgstPercent,
igstPercent: breakUpValues.igstPercent,
            gst: breakUpValues.gstAmount,
            totalAmt: breakUpValues.finalAmount,
            advance: breakUpValues.advance,
            advanceAmtReceived: breakUpValues.advance,
            billRecivedFromClient: Number(receivedInput) || 0,
            tdsPaidByClient: Number(tdsReceivedInput) || 0,
            balance: breakUpValues.outstanding,
        } as unknown as Partial<ClientBill>);
    } catch (error) {
        console.error("CREDIT NOTE SAVE ERROR:", error);
        alert(
            error instanceof Error
                ? error.message
                : "Unable to save Credit Note."
        );
    }
};

    return (
        <ClientBillForm
            formTitle="Credit Note"
            onBack={onBack}
          onClientDetailsChange={details => {
    onClientDetailsChange(details);
}}
            clientName={initialClientDetails.clientName}
            gst={String(initialClientDetails.gst ?? "")}
            pan={initialClientDetails.pan}
            contact={initialClientDetails.contact}
            phone={initialClientDetails.phone}
            billingAddress={initialClientDetails.billingAddress}
            clientState={initialClientDetails.state}
            clientStateCode={initialClientDetails.stateCode}
            customerType={initialClientDetails.customerType}
            clientIsSez={
                initialClientDetails.customerType === "SEZ_UNIT" ||
                initialClientDetails.customerType === "SEZ_DEVELOPER"
            }
            bankName={initialClientDetails.bankName}
            accountNumber={initialClientDetails.accountNumber}
            ifscCode={initialClientDetails.ifscCode}
            branch={initialClientDetails.branch}
        >
<section className="rounded-lg border border-border p-4">
    <h3 className="mb-4 font-semibold">Credit Note Details</h3>

    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Left: Number and Date */}
        <div className="space-y-3">
            <div className="flex items-center gap-3">
                <label className="w-36 shrink-0 text-sm font-medium">
                    Credit Note Number
                </label>
                <input
                    type="text"
                    value={creditNoteNumber}
                    onChange={e => setCreditNoteNumber(e.target.value)}
                    className="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm"
                />
            </div>

            <div className="flex items-center gap-3">
                <label className="w-36 shrink-0 text-sm font-medium">
                    Credit Note Date
                </label>
               <DatePicker
    selected={
        creditNoteDate
            ? new Date(`${creditNoteDate}T00:00:00`)
            : null
    }
    onChange={(date: Date | null) => {
        if (date) {
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, "0");
            const day = String(date.getDate()).padStart(2, "0");

            setCreditNoteDate(`${year}-${month}-${day}`);
        } else {
            setCreditNoteDate("");
        }
    }}
    dateFormat="dd/MM/yyyy"
    placeholderText="DD/MM/YYYY"
    className="min-w-0 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
/>
 <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
        <ChevronDown size={16} />
    </span>
            </div>
        </div>

        {/* Right: Reason aligned with Credit Note Number */}
      {/* Right: Reason */}
<div className="flex items-start gap-3">
    <label className="w-16 shrink-0 pt-2 text-sm font-medium">
        Reason
    </label>

    <textarea
        value={creditNoteReason}
        onChange={e => setCreditNoteReason(e.target.value)}
        className="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm"
        rows={3}
    />
</div>
    </div>
</section>
            <section className="rounded-lg border border-border p-4">
    <h3 className="mb-2 font-semibold">Original Invoice</h3>
    <p className="text-sm">
        Invoice Number: {originalBill.billNo ?? "-"}
    </p>
</section>
<section className="rounded-lg border border-border bg-surface p-4">
    <div className="flex items-center gap-2">
        <input
            id="credit-note-pick-estimate"
            type="checkbox"
            checked={creditNotePickItemsFromEstimate}
           onChange={e => {
    setCreditNotePickItemsFromEstimate(e.target.checked);
    setCreditNoteEstimatePickerOpen(false);
}}
            className="h-4 w-4"
        />
        <label
            htmlFor="credit-note-pick-estimate"
            className="text-sm font-medium"
        >
            Pick Item from Estimate
        </label>
    </div>

    {creditNotePickItemsFromEstimate && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
            <select
                value={creditNoteSelectedEstimateKey}
                onChange={e =>
                    setCreditNoteSelectedEstimateKey(e.target.value)
                }
                className="rounded-md border border-border bg-background px-3 py-2 text-sm"
            >
                {estimates.map((estimate, index) => {
                    const key =
                        estimate.id ??
                        estimate.versionTitle ??
                        String(index);

                    return (
                        <option key={key} value={key}>
                            {estimate.versionTitle ??
                                estimate.title ??
                                `Estimate ${index + 1}`}
                        </option>
                    );
                })}
            </select>

            <button
                type="button"
                onClick={handleOpenCreditNoteEstimatePicker}
                className="rounded-md border border-border px-3 py-2 text-sm"
            >
                Choose items
            </button>
        </div>
    )}
</section>
<section className="space-y-3 rounded-xl border border-border bg-surface p-5 shadow-sm">
    <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">
            Credit Note Items Summary
        </h3>

        <button
            type="button"
            onClick={onAddItem}
            disabled={editingItemIndex !== null}
            className="rounded-md bg-primary px-3 py-2 text-sm text-white disabled:opacity-50"
        >
            + Add New Item
        </button>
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
                {items.length === 0 ? (
                    <tr>
                        <td
                            colSpan={10}
                            className="px-3 py-6 text-center text-muted-foreground"
                        >
                            No credit note items added yet.
                        </td>
                    </tr>
                ) : (
                    items.map((item, index) => {
                        const isEditing = editingItemIndex === index;
                        const currentItem = isEditing
                            ? editingItemDraft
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
            handleCreditNoteCodeDrop(index);
        }}
        className="border-b border-border last:border-0"
    >
                                <td className="px-3 py-3">
                                    {isEditing ? (
                                        <input
                                            className="w-32 rounded border border-border bg-background px-2 py-1"
                                            value={currentItem.name}
                                            onChange={e =>
                                                onUpdateItem("name", e.target.value)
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
                                                onUpdateItem("details", e.target.value)
                                            }
                                        />
                                    ) : item.details || "-"}
                                </td>

                                <td className="px-3 py-3">
                                    <select
                                        value={currentItem.itemType ?? "SAC"}
                                        onChange={e =>
                                            onUpdateItemCode(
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

                               
<td className="px-3 py-3">
    <div className="flex items-center gap-1">
        <input
            type="text"
            value={currentItem.sacHsnCode ?? ""}
            onChange={e =>
                onUpdateItemCode(
                    index,
                    "sacHsnCode",
                    e.target.value,
                )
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
    e.dataTransfer.setData("text/plain", currentItem.sacHsnCode);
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
                                            onChange={e =>
                                                onUpdateItem(
                                                    "quantity",
                                                    Number(e.target.value),
                                                )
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
                                            onChange={e =>
                                                onUpdateItem(
                                                    "days",
                                                    Number(e.target.value),
                                                )
                                            }
                                        />
                                    ) : item.days ?? 1}
                                </td>

                                <td className="px-3 py-3">
                                    {isEditing ? (
                                        <InlineUnitSelect
                                            value={
                                                currentItem.unit ||
                                                CLIENT_BILL_UNIT_OPTIONS[0]
                                            }
                                            onSave={value =>
                                                onUpdateItem("unit", value)
                                            }
                                            options={CLIENT_BILL_UNIT_OPTIONS}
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
                                            onChange={e =>
                                                onUpdateItem(
                                                    "rate",
                                                    Number(e.target.value),
                                                )
                                            }
                                        />
                                    ) : `₹${(item.rate ?? 0).toLocaleString("en-IN")}`}
                                </td>

                                <td className="px-3 py-3 text-right font-medium">
                                    ₹{(currentItem.amount ?? 0).toLocaleString("en-IN")}
                                </td>

                                <td className="px-3 py-3">
                                    <div className="flex items-center justify-center gap-1">
                                        {isEditing ? (
                                            <>
                                                <button
                                                    type="button"
                                                    onClick={onSaveItem}
                                                    className="rounded bg-primary px-2 py-1 text-white"
                                                >
                                                    Update
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={onCancelItem}
                                                    className="rounded border border-border px-2 py-1"
                                                >
                                                    Cancel
                                                </button>
                                            </>
                                        ) : (
                                            <>
                                                <button
                                                    type="button"
                                                    onClick={() => onEditItem(index)}
                                                    disabled={editingItemIndex !== null}
                                                    className="rounded p-2 hover:bg-muted disabled:opacity-50"
                                                >
                                                   <Pencil className="h-4 w-4" />
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() => onDeleteItem(index)}
                                                    disabled={editingItemIndex !== null}
                                                    className="rounded p-2 hover:bg-muted disabled:opacity-50"
                                                >
                                                   <Trash2 className="h-4 w-4" />
                                                </button>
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
        <span className="text-sm font-semibold">Total</span>
        <span className="text-sm font-semibold">
            ₹
            {items
                .reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
                .toLocaleString("en-IN")}
        </span>
    </div>
</section>

{creditNoteEstimatePickerOpen && creditNotePickItemsFromEstimate && (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
        <div className="w-full max-w-5xl rounded-xl border border-border bg-background p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground">
                    Select Items from Estimate
                </h3>
            </div>

            {creditNoteSelectedEstimateItems.length === 0 &&
            creditNoteDraftAdditionalItems.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    No items found in this estimate. You can add manual items below.
                </p>
            ) : (
                <div className="max-h-[60vh] overflow-auto rounded-lg border border-border">
                    <table className="w-full border-collapse text-sm">
                        <thead className="sticky top-0 bg-muted">
                            <tr>
                                <th className="border border-border px-3 py-2 text-center">Select</th>
                                <th className="border border-border px-3 py-2 text-left">Item</th>
                                <th className="border border-border px-3 py-2 text-left">Description</th>
                                <th className="border border-border px-3 py-2 text-right">Qty</th>
                                <th className="border border-border px-3 py-2 text-right">Days</th>
                                <th className="border border-border px-3 py-2 text-right">Unit Price</th>
                                <th className="border border-border px-3 py-2 text-right">Total</th>
                            </tr>
                        </thead>

                        <tbody>
                            {creditNoteSelectedEstimateItems.map((line, index) => {
                                const checked =
                                    creditNoteDraftEstimateItemIndexes.includes(index);

                                return (
                                    <tr
                                        key={`${creditNoteSelectedEstimateKey}-${index}`}
                                        className={checked ? "bg-primary/5" : ""}
                                    >
                                        <td className="border border-border px-3 py-2 text-center">
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                onChange={() =>
                                                    handleToggleCreditNoteEstimateItem(index)
                                                }
                                                className="h-4 w-4"
                                            />
                                        </td>

                                        <td className="border border-border px-3 py-2">
                                            {line.item || "—"}
                                        </td>

                                        <td className="border border-border px-3 py-2">
                                            {line.specification || line.description || "—"}
                                        </td>

                                        <td className="border border-border px-3 py-2 text-right">
                                            {line.quantity ?? 0}
                                        </td>

                                        <td className="border border-border px-3 py-2 text-right">
                                            {line.days ?? 1}
                                        </td>

                                        <td className="border border-border px-3 py-2 text-right">
                                            ₹{Number(
                                                line.pricePerItem ?? line.rate ?? line.unitCost ?? 0
                                            ).toLocaleString("en-IN")}
                                        </td>

                                        <td className="border border-border px-3 py-2 text-right font-medium">
                                            ₹{Number(
                                                line.finalAmt ??
                                                line.total ??
                                                (
                                                    Number(line.quantity ?? 0) *
                                                    Number(line.days ?? 1) *
                                                    Number(line.pricePerItem ?? line.rate ?? line.unitCost ?? 0)
                                                )
                                            ).toLocaleString("en-IN")}
                                        </td>
                                    </tr>
                                );
                            })}

                            {creditNoteDraftAdditionalItems.map((item, index) => (
                                <tr key={`manual-${index}`}>
                                    <td className="border border-border px-3 py-2 text-center">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                handleRemoveCreditNoteManualItem(index)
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
                                                handleUpdateCreditNoteManualItem(index, "name", e.target.value)
                                            }
                                            placeholder="Item name"
                                            className="w-32 rounded border border-border bg-background px-2 py-1"
                                        />
                                    </td>

                                    <td className="border border-border px-2 py-2">
                                        <input
                                            value={item.details}
                                            onChange={e =>
                                                handleUpdateCreditNoteManualItem(index, "details", e.target.value)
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
                                                handleUpdateCreditNoteManualItem(index, "quantity", e.target.value)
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
                                                handleUpdateCreditNoteManualItem(index, "days", e.target.value)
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
                                                handleUpdateCreditNoteManualItem(index, "rate", e.target.value)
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
                                <td colSpan={7} className="border border-border px-3 py-3 text-left">
                                    <button
                                        type="button"
                                        onClick={handleAddCreditNoteManualItem}
                                        className="rounded-md border border-border px-3 py-2 text-sm hover:bg-muted"
                                    >
                                        + Add Item
                                    </button>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            )}

            <div className="mt-4 flex justify-end gap-2">
                <button
                    type="button"
                    onClick={() => setCreditNoteEstimatePickerOpen(false)}
                    className="rounded-md border border-border px-4 py-2 text-sm hover:bg-muted"
                >
                    Cancel
                </button>

                <button
                    type="button"
                    onClick={handleConfirmCreditNoteEstimateSelection}
                    disabled={
                        creditNoteDraftEstimateItemIndexes.length === 0 &&
                        !creditNoteDraftAdditionalItems.some(item => item.name.trim() !== "")
                    }
                    className="rounded-md bg-primary px-4 py-2 text-sm text-white disabled:opacity-50"
                >
                    Add
                </button>
            </div>
        </div>
    </div>
)}

            <section>
   

<section className="space-y-3 rounded-xl border border-border bg-surface p-5 shadow-sm">
    <h3 className="text-sm font-semibold text-foreground">
        Credit Note Bill Breakup
    </h3>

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
                        {breakUpRows.map(row => {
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
                                                    ? Number(breakUpValues.outstanding.toFixed(2))
                                                    : [
                                                        "cgstPercent",
                                                        "sgstPercent",
                                                        "igstPercent",
                                                        "cgstAmount",
                                                        "sgstAmount",
                                                        "igstAmount",
                                                         "gstAmount",
                                                    ].includes(row.key)
                                                        ? Number(row.value.toFixed(2))
                                                        : row.value
                                            }
                                            readOnly={row.key === "outstanding"}
                                            onFocus={e => e.target.select()}
                                            onChange={e =>
                                                row.key !== "outstanding" &&
                                                onBreakUpChange(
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

        {/* Payment Details */}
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
                        onChange={e => onReceivedChange(e.target.value)}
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
                        onChange={e => onTdsReceivedChange(e.target.value)}
                        className="w-32 rounded-md border border-border bg-background px-2 py-1.5 text-right text-sm"
                    />
                </div>

                {/* Payment Summary */}
                <div className="mt-3 rounded-lg border border-border bg-muted/30 p-3">
                    <h4 className="mb-3 text-xs font-semibold text-foreground">
                        Payment Summary
                    </h4>

                    <div className="space-y-2 text-sm">
                        <div className="flex justify-between gap-2">
                            <span className="text-muted-foreground">
                                Final Amount
                            </span>
                            <span className="font-medium">
                                ₹{Number(breakUpValues.finalAmount).toFixed(2)}
                            </span>
                        </div>

                        <div className="flex justify-between gap-2">
                            <span className="text-muted-foreground">
                                Advance
                            </span>
                            <span className="font-medium">
                                ₹{Number(breakUpValues.advance).toFixed(2)}
                            </span>
                        </div>

                        <div className="flex justify-between gap-2">
                            <span className="text-muted-foreground">
                                Amount Received
                            </span>
                            <span className="font-medium">
                                ₹{(Number(receivedInput) || 0).toFixed(2)}
                            </span>
                        </div>

                        <div className="flex justify-between gap-2">
                            <span className="text-muted-foreground">
                                TDS Deducted
                            </span>
                            <span className="font-medium">
                                ₹{(Number(tdsReceivedInput) || 0).toFixed(2)}
                            </span>
                        </div>

                        <div className="flex justify-between gap-2 border-t border-border pt-2">
                            <span className="font-bold text-primary">
                                Outstanding Balance
                            </span>
                            <span className="font-bold text-primary">
                                ₹{Number(breakUpValues.outstanding).toFixed(2)}
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    </div>
</section>


    

   

   
<div className="flex justify-end gap-2">
    <button
        type="button"
        onClick={onBack}
        className="rounded-md border border-border px-3 py-2 text-sm"
    >
        Cancel
    </button>
<button
    type="button"
    onClick={onSendToClient}
    className="rounded-md border border-[#9E3149] bg-[#9E3149] px-3 py-2 text-sm text-white hover:bg-[#85283D]"
>
    <Send size={14} className="mr-2 inline" />
    Send to Client
</button>
    <button
        type="button"
        onClick={onPreview}
        className="rounded-md border border-primary px-3 py-2 text-sm text-primary"
    >
        Preview
    </button>

    <button
        type="button"
        onClick={handleSave}
        className="rounded-md bg-primary px-3 py-2 text-sm text-white"
    >
        Save Credit Note
    </button>
</div>

</section>
        </ClientBillForm>
    );
}
