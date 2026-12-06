"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal, ModalBody, ModalFooter } from "@/components/ui/modal";
import { Table } from "@/components/ui/table";
import { ConfirmationModal } from "@/components/shared/confirmation-modal";
import { toast } from "sonner";

import { VendorBillEntryModal } from "@/components/vendor-bill-entry-modal";
import { VendorBillDetailsModal } from "@/components/vendor-bill-details-modal";
import type { VendorBillEntryFormValues } from "@/components/vendor-bill-entry-modal";
import {
    buildVendorBillNumber,
    deleteVendorBill,
    fetchVendorBillDocument,
    fetchVendorBillsForEvent,
} from "@/lib/api/bill";
import {
    getBillableLineAmount,
    getItemVendorIds,
    resolveVendorName,
    SELF_VENDOR_KEY,
    type BillableLine,
} from "@/lib/utils/billing";
import { toDatePart } from "@/lib/utils/date";
import type { EventResponse } from "@/types/event";
import type { Vendor } from "@/types/vendor";
import type { VendorBill } from "@/types/bill";

const UNASSIGNED_VENDOR_KEY = "UNASSIGNED";

/** A single purchase-order line of the event, as returned by EventResponse.items. */
interface EventLineItem extends VendorKeyItem {
    item?: string | null;
    description?: string | null;
    count?: number | null;
    pricePerItem?: number | null;
    unit?: string | null;
    days?: number | null;
}

type VendorKeyItem = { vendor?: string | null; inventoryID?: string | number };

function resolveVendorDisplayName(vendorKey: string, vendorList: Vendor[]): string {
    if (vendorKey === SELF_VENDOR_KEY) return "Self (Inventory)";
    if (vendorKey === UNASSIGNED_VENDOR_KEY) return "Unassigned Vendor";
    return resolveVendorName(vendorKey, vendorList);
}

function countItemsForVendor(items: VendorKeyItem[] | null | undefined, vendorKey: string): number {
    if (!items) return 0;
    return items.reduce((count, item) => {
        const isSelf = vendorKey === SELF_VENDOR_KEY && Boolean(item.inventoryID);
        const isUnassigned =
            vendorKey === UNASSIGNED_VENDOR_KEY && !item.vendor && !item.inventoryID;
        const isVendor =
            vendorKey !== SELF_VENDOR_KEY &&
            vendorKey !== UNASSIGNED_VENDOR_KEY &&
            item.vendor === vendorKey;
        return count + (isSelf || isUnassigned || isVendor ? 1 : 0);
    }, 0);
}

function getItemsForVendor(
    items: EventLineItem[] | null | undefined,
    vendorKey: string,
): BillableLine[] {
    if (!items) return [];
    return items
        .filter(item => {
            const isSelf = vendorKey === SELF_VENDOR_KEY && Boolean(item.inventoryID);
            const isUnassigned =
                vendorKey === UNASSIGNED_VENDOR_KEY && !item.vendor && !item.inventoryID;
            const isVendor =
                vendorKey !== SELF_VENDOR_KEY &&
                vendorKey !== UNASSIGNED_VENDOR_KEY &&
                item.vendor === vendorKey;
            return isSelf || isUnassigned || isVendor;
        })
        .map(item => ({
            item: item.item ?? null,
            description: item.description ?? null,
            quantity: item.count ?? null,
            pricePerItem: item.pricePerItem ?? null,
            days: item.days ?? null,
            unit: item.unit ?? null,
            vendor: vendorKey,
            finalAmt: getBillableLineAmount({
                quantity: item.count,
                pricePerItem: item.pricePerItem,
                days: item.days,
            }),
        }));
}

function findVendorBillForVendor(
    bills: VendorBill[],
    eventID: string,
    vendorKey: string,
    vendorName: string,
): VendorBill | null {
    const reference = buildVendorBillNumber(eventID, vendorKey);
    return (
        bills.find(bill => (bill.invoiceNumber ?? "") === reference) ??
        bills.find(bill => (bill.name ?? "") === vendorName) ??
        null
    );
}

/* ------------------------------------------------------------------ */
/*  Vendor bills modal                                                 */
/* ------------------------------------------------------------------ */

interface VendorBillsModalProps {
    isOpen: boolean;
    onClose: () => void;
    eventData: EventResponse;
    vendorList: Vendor[];
    loadingVendors: boolean;
    onPreview: (vendorKey: string, vendorName: string) => void;
}

export function VendorBillsModal({
    isOpen,
    onClose,
    eventData,
    vendorList,
    loadingVendors,
    onPreview,
}: VendorBillsModalProps) {
    const items = (eventData.items ?? []) as EventLineItem[];
    const eventID = eventData.eventID ?? eventData.id ?? "";
    const [vendorBills, setVendorBills] = useState<VendorBill[]>([]);
    const [billsLoading, setBillsLoading] = useState(false);
    const billsFetchedRef = useRef<string | null>(null);

    const vendorKeys = useMemo(() => {
        return Array.from(getItemVendorIds(items));
    }, [items]);

    const rows = useMemo(() => {
        return vendorKeys.map(vendorKey => {
            const vendorName = resolveVendorDisplayName(vendorKey, vendorList);
            const itemCount = countItemsForVendor(items, vendorKey);
            const existingBill = findVendorBillForVendor(
                vendorBills,
                eventID,
                vendorKey,
                vendorName,
            );
            const lineItems = getItemsForVendor(items, vendorKey);
            const isExternal = vendorKey !== SELF_VENDOR_KEY && vendorKey !== UNASSIGNED_VENDOR_KEY;
            return { vendorKey, vendorName, itemCount, existingBill, lineItems, isExternal };
        });
    }, [vendorKeys, vendorList, items, vendorBills, eventID]);

    const [entryOpen, setEntryOpen] = useState(false);
    const [entryMode, setEntryMode] = useState<"create" | "edit">("create");
    const [entryVendorKey, setEntryVendorKey] = useState<string>("");
    const [entryVendorName, setEntryVendorName] = useState<string>("");
    const [entryLineItems, setEntryLineItems] = useState<BillableLine[]>([]);
    const [entryEditingBill, setEntryEditingBill] = useState<VendorBill | null>(null);

    const [deleteOpen, setDeleteOpen] = useState(false);
    const [billToDelete, setBillToDelete] = useState<VendorBill | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [documentUploading, setDocumentUploading] = useState(false);

    const [detailsOpen, setDetailsOpen] = useState(false);
    const [detailsVendorKey, setDetailsVendorKey] = useState<string>("");
    const [detailsVendorName, setDetailsVendorName] = useState<string>("");
    const [detailsExistingBill, setDetailsExistingBill] = useState<VendorBill | null>(null);
    const [detailsLineItems, setDetailsLineItems] = useState<BillableLine[]>([]);
    const [detailsVendor, setDetailsVendor] = useState<Vendor | null>(null);

    const openDocument = useCallback(async (bill: VendorBill) => {
        if (!bill.id) return;
        setDocumentUploading(true);
        try {
            const res = await fetchVendorBillDocument(bill.id);
            if (!res.ok) throw new Error("Failed to fetch vendor bill document");
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            window.open(url, "_blank");
        } catch {
            toast.error("Failed to open vendor bill document");
        } finally {
            setDocumentUploading(false);
        }
    }, []);

    const downloadDocument = useCallback(async (bill: VendorBill) => {
        if (!bill.id) return;
        setDocumentUploading(true);
        try {
            const res = await fetchVendorBillDocument(bill.id);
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
    }, []);

    const refreshBills = useCallback(async () => {
        if (!eventID) return;
        setBillsLoading(true);
        try {
            const bills = await fetchVendorBillsForEvent(eventID);
            setVendorBills(bills);
            billsFetchedRef.current = eventID;
        } catch {
            toast.error("Failed to load vendor bills");
        } finally {
            setBillsLoading(false);
        }
    }, [eventID]);

    // Fetch the bills for the event once when the modal opens. Repeated opens
    // of the same event reuse the cached result until a CRUD operation runs.
    useEffect(() => {
        if (!isOpen || !eventID) return;
        if (billsFetchedRef.current === eventID) return;
        billsFetchedRef.current = eventID;
        void refreshBills();
    }, [isOpen, eventID, refreshBills]);

    const vendorRecord = useMemo(
        () => vendorList.find(v => String(v.id) === entryVendorKey) ?? null,
        [entryVendorKey, vendorList],
    );

    const entryDefaultValues = useMemo<VendorBillEntryFormValues>(() => {
        const reference = buildVendorBillNumber(eventID, entryVendorKey);
        return {
            status: entryEditingBill?.status ?? "UNPAID",
            invoiceNumber: entryEditingBill?.invoiceNumber ?? reference,
            billCreateDate: entryEditingBill?.billCreateDate
                ? toDatePart(entryEditingBill.billCreateDate)
                : new Date().toISOString().slice(0, 10),
            eventDate: entryEditingBill?.eventDate
                ? toDatePart(entryEditingBill.eventDate)
                : toDatePart(eventData.eventStartDate),
            name: entryEditingBill?.name ?? entryVendorName,
            phone: entryEditingBill?.phone ?? vendorRecord?.phone ?? "",
            address: entryEditingBill?.address ?? vendorRecord?.billingAddress ?? "",
            gst:
                entryEditingBill?.gst ??
                (vendorRecord?.gst != null ? String(vendorRecord.gst) : ""),
            pan: entryEditingBill?.pan ?? "",
            gstCertificate: entryEditingBill?.gstCertificate ?? vendorRecord?.gstCertificate ?? "",
            poc: entryEditingBill?.poc ?? "",
            email: entryEditingBill?.email ?? "",
            accountHolderName: entryEditingBill?.accountHolderName ?? entryVendorName,
            placeOfSupply: entryEditingBill?.placeOfSupply ?? "",
            vendorBankName: entryEditingBill?.vendorBankName ?? "",
            vendorBankAccount: entryEditingBill?.vendorBankAccount ?? "",
            bankifscCode: entryEditingBill?.bankifscCode ?? "",
        };
    }, [
        entryEditingBill,
        entryVendorKey,
        entryVendorName,
        eventID,
        eventData.eventStartDate,
        vendorRecord,
    ]);

    const openEntry = useCallback(
        (
            vendorKey: string,
            vendorName: string,
            lineItems: BillableLine[],
            editingBill?: VendorBill,
        ) => {
            setEntryVendorKey(vendorKey);
            setEntryVendorName(vendorName);
            setEntryLineItems(lineItems);
            setEntryEditingBill(editingBill ?? null);
            setEntryMode(editingBill ? "edit" : "create");
            setEntryOpen(true);
        },
        [],
    );

    const openDetails = useCallback(
        (
            vendorKey: string,
            vendorName: string,
            existingBill: VendorBill | null,
            lineItems: BillableLine[],
        ) => {
            setDetailsVendorKey(vendorKey);
            setDetailsVendorName(vendorName);
            setDetailsExistingBill(existingBill ?? null);
            setDetailsLineItems(lineItems);
            setDetailsVendor(vendorList.find(v => String(v.id) === vendorKey) ?? null);
            setDetailsOpen(true);
        },
        [vendorList],
    );

    const handleEntrySaved = useCallback(
        async (billId?: string) => {
            await refreshBills();
            setEntryOpen(false);
            // After an edit, reopen the details modal so it displays the latest
            // server-side data. After a create from the list, just return to the list.
            if (entryEditingBill && billId) {
                setDetailsExistingBill({ id: billId });
                setDetailsOpen(true);
            }
        },
        [refreshBills, entryEditingBill],
    );

    const openDelete = useCallback((bill: VendorBill) => {
        setBillToDelete(bill);
        setDeleteOpen(true);
    }, []);

    const handleDelete = useCallback(async () => {
        if (!billToDelete?.id) return;
        setDeleting(true);
        try {
            const res = await deleteVendorBill(billToDelete.id);
            if (!res.ok) {
                const errText = await res.text().catch(() => "Unknown error");
                throw new Error(errText || "Failed to delete vendor bill");
            }
            toast.success("Vendor bill deleted successfully");
            await refreshBills();
            setDeleteOpen(false);
        } catch {
            toast.error("Failed to delete vendor bill");
        } finally {
            setDeleting(false);
        }
    }, [billToDelete, refreshBills]);

    if (!isOpen) return null;

    return (
        <Modal
            open={isOpen}
            onClose={onClose}
            size="xl"
            title="Vendor Bills"
            description="Select a vendor to preview their checklist or record their bill."
        >
            <ModalBody className="max-h-[calc(100vh-300px)] overflow-y-auto">
                {loadingVendors || billsLoading ? (
                    <div className="flex items-center justify-center py-10">
                        <Loader2 className="w-8 h-8 animate-spin" />
                    </div>
                ) : vendorKeys.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-10 text-center">
                        <p className="text-xs text-muted-foreground">
                            No vendors found for this event.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-1">
                        <Table
                            data={rows}
                            getKey={row => row.vendorKey}
                            emptyMessage="No vendors found for this event."
                            columns={[
                                {
                                    key: "vendor",
                                    header: "Vendor",
                                    render: row => (
                                        <div className="space-y-1">
                                            <span className="font-medium text-foreground block">
                                                {row.vendorName}
                                            </span>
                                            <span className="text-xs text-muted-foreground block">
                                                {row.vendorKey === SELF_VENDOR_KEY
                                                    ? "Inventory items"
                                                    : row.vendorKey === UNASSIGNED_VENDOR_KEY
                                                      ? "Unassigned items"
                                                      : "External vendor"}
                                            </span>
                                        </div>
                                    ),
                                },
                                {
                                    key: "items",
                                    header: "Items",
                                    align: "center",
                                    render: row => (
                                        <span className="text-muted-foreground">
                                            {row.itemCount}
                                        </span>
                                    ),
                                },
                                {
                                    key: "action",
                                    header: "Action",
                                    align: "left",
                                    render: row => (
                                        <div className="flex items-center gap-1.5">
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={e => {
                                                    e.stopPropagation();
                                                    onPreview(row.vendorKey, row.vendorName);
                                                }}
                                            >
                                                Preview
                                            </Button>
                                            {row.isExternal && (
                                                <>
                                                    {row.existingBill ? (
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={e => {
                                                                e.stopPropagation();
                                                                openDetails(
                                                                    row.vendorKey,
                                                                    row.vendorName,
                                                                    row.existingBill ?? null,
                                                                    row.lineItems,
                                                                );
                                                            }}
                                                        >
                                                            View Bill
                                                        </Button>
                                                    ) : (
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={e => {
                                                                e.stopPropagation();
                                                                openEntry(
                                                                    row.vendorKey,
                                                                    row.vendorName,
                                                                    row.lineItems,
                                                                );
                                                            }}
                                                        >
                                                            Add Bill
                                                        </Button>
                                                    )}
                                                    {row.existingBill &&
                                                        row.existingBill.billDocument && (
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                className="text-muted-foreground hover:text-accent"
                                                                aria-label="View vendor bill document"
                                                                disabled={documentUploading}
                                                                onClick={e => {
                                                                    e.stopPropagation();
                                                                    void openDocument(
                                                                        row.existingBill!,
                                                                    );
                                                                }}
                                                            >
                                                                <FileText
                                                                    size={14}
                                                                    aria-hidden="true"
                                                                />
                                                            </Button>
                                                        )}
                                                </>
                                            )}
                                        </div>
                                    ),
                                },
                            ]}
                        />
                    </div>
                )}
            </ModalBody>
            <ModalFooter className="px-6 py-3">
                <Button variant="outline" onClick={onClose}>
                    Close
                </Button>
            </ModalFooter>

            <VendorBillEntryModal
                open={entryOpen}
                onClose={() => setEntryOpen(false)}
                mode={entryMode}
                eventID={eventID}
                lineItems={entryLineItems}
                editingBill={entryEditingBill}
                defaultValues={entryDefaultValues}
                onSaved={handleEntrySaved}
                openDocument={openDocument}
                downloadDocument={downloadDocument}
                documentUploading={documentUploading}
                setDocumentUploading={setDocumentUploading}
            />

            <VendorBillDetailsModal
                isOpen={detailsOpen}
                onClose={() => setDetailsOpen(false)}
                vendorKey={detailsVendorKey}
                vendorName={detailsVendorName}
                existingBill={detailsExistingBill}
                lineItems={detailsLineItems}
                vendor={detailsVendor}
                onEdit={bill => {
                    setDetailsOpen(false);
                    openEntry(detailsVendorKey, detailsVendorName, detailsLineItems, bill);
                }}
                onDelete={() => {
                    openDelete(detailsExistingBill!);
                    setDetailsOpen(false);
                }}
            />

            <ConfirmationModal
                open={deleteOpen}
                onClose={() => setDeleteOpen(false)}
                onConfirm={handleDelete}
                title="Delete vendor bill?"
                description={
                    billToDelete?.invoiceNumber
                        ? `The vendor bill ${billToDelete.invoiceNumber} will be permanently deleted. This action cannot be undone.`
                        : "The vendor bill will be permanently deleted. This action cannot be undone."
                }
                confirmText="Delete bill"
                isLoading={deleting}
            />
        </Modal>
    );
}
