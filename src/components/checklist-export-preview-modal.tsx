"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { FileSpreadsheet, FileText, Mail } from "lucide-react";
import type { ChecklistItem } from "@/components/checklist-modal/types";
import { Button, Modal, ModalBody, ModalFooter } from "./ui";
import {
    buildChecklistDocumentModel,
    CHECKLIST_EXPORT_COLUMNS,
    getChecklistItemDetails,
    getChecklistDeadlineDisplay,
    getChecklistPickupDisplay,
    getChecklistReturnDisplay,
    getChecklistAssigneeDisplay,
    getChecklistItemName,
    type ChecklistExportContext,
    type ChecklistExportRow,
} from "@/lib/checklist-export/checklist-document";
import { downloadChecklistExcel } from "@/lib/checklist-export/checklist-excel";
import { downloadChecklistPdf } from "@/lib/checklist-export/checklist-pdf";
import { toast } from "sonner";
import { getChecklistStatusLabel } from "@/lib/utils/checklist-status";

const previewStyles = {
    titleBg: "bg-[#e6e0f8]",
    headerBg: "bg-[#e6e0f8]",
    categoryBg: "bg-[#d9ead3]",
    subCategoryBg: "bg-[#eef5ea]",
} as const;

interface ChecklistExportPreviewModalProps {
    checklistData: ChecklistItem[];
    vendorList: { id?: string | number; name?: string }[];
    inventoryList: { id?: string | number; itemName?: string }[];
    exportContext?: ChecklistExportContext;
    onClose: () => void;
    /** When true (vendor flow), the column shows only vendors and is labeled "Vendor". */
    vendorOnly?: boolean;
    /** Optional email action handler. When provided, an "Email" button appears in the footer. */
    onEmail?: () => void;
}

const CATEGORY_COL_SPAN = CHECKLIST_EXPORT_COLUMNS.length;

function renderDateTime(value: string) {
    if (!value || value === "-") return value || "-";
    const [date, time] = value.split(", ");
    return (
        <span className="inline-flex flex-col leading-tight">
            <span>{date}</span>
            {time && <span>{time}</span>}
        </span>
    );
}

function ChecklistPreviewTable({ rows, vendorOnly }: { rows: ChecklistExportRow[]; vendorOnly: boolean }) {
    const tableRows = rows.filter(
        r =>
            r.type === "category" ||
            r.type === "subCategory" ||
            r.type === "item" ||
            r.type === "table-header",
    );

    if (!tableRows.some(r => r.type === "table-header")) return null;

    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] table-fixed border-collapse text-xs border border-black">
                <thead>
                    <tr className={previewStyles.headerBg}>
                        {CHECKLIST_EXPORT_COLUMNS.map(header => {
                            const isVendorColumn = header === "Vendor/Inventory";
                            return (
                                <th
                                    key={header}
                                    className={`border border-black px-1.5 py-2 text-center font-bold whitespace-normal box-border ${{
                                        No: "w-[4%]",
                                        "Item Name": "w-[11%]",
                                        Description: "w-[10%]",
                                        Unit: "w-[7%]",
                                        Qty: "w-[5%]",
                                        Days: "w-[5%]",
                                        "Vendor/Inventory": "w-[12%]",
                                        "Pickup/Start": "w-[9%]",
                                        "Drop/End": "w-[9%]",
                                        "Assigned To": "w-[11%]",
                                        Status: "w-[8%]",
                                        Deadline: "w-[9%]",
                                    }[header]}`}
                                >
                                    {isVendorColumn && vendorOnly ? "Vendor" : header}
                                </th>
                            );
                        })}
                    </tr>
                </thead>
                <tbody>
                    {tableRows
                        .filter(r => r.type !== "table-header")
                        .map((row, index) => {
                            if (row.type === "category") {
                                return (
                                    <tr key={`cat-${index}`} className={previewStyles.categoryBg}>
                                        <td
                                            colSpan={CATEGORY_COL_SPAN}
                                            className="border border-black px-2 py-2 font-bold uppercase"
                                        >
                                            {row.name}
                                        </td>
                                    </tr>
                                );
                            }
                            if (row.type === "subCategory") {
                                return (
                                    <tr
                                        key={`sub-${index}`}
                                        className={previewStyles.subCategoryBg}
                                    >
                                        <td
                                            colSpan={CATEGORY_COL_SPAN}
                                            className="border border-black px-2 py-2 font-semibold"
                                        >
                                            Sub Category: {row.name}
                                        </td>
                                    </tr>
                                );
                            }
                            if (row.type === "item") {
                                const item = row.item;
                                return (
                                    <tr key={`item-${index}`}>
                                        <td className="border border-black px-2 py-2 text-center align-top">
                                            {row.serial}
                                        </td>
                                        <td className="border border-black px-1.5 py-2 align-top">
                                            <span className="font-medium">
                                                {getChecklistItemName(item)}
                                            </span>
                                        </td>
                                        <td className="border border-black px-1.5 py-2 align-top whitespace-pre-wrap text-muted-foreground">
                                            {getChecklistItemDetails(item)}
                                        </td>
                                        <td className="border border-black px-1.5 py-2 text-center align-top">
                                            {item.unit || "nos"}
                                        </td>
                                        <td className="border border-black px-1.5 py-2 text-center align-top">
                                            {item.unit?.trim().toLowerCase() === "lump sum"
                                                ? ""
                                                : (item.quantity ?? 0)}
                                        </td>
                                        <td className="border border-black px-1.5 py-2 text-center align-top">
                                            {item.days ?? "-"}
                                        </td>
                                        <td className="border border-black px-1.5 py-2 align-top">
                                            {row.vendorDisplay}
                                        </td>
                                        <td className="border border-black px-1.5 py-2 text-center align-top">
                                            {renderDateTime(getChecklistPickupDisplay(item))}
                                        </td>
                                        <td className="border border-black px-1.5 py-2 text-center align-top">
                                            {renderDateTime(getChecklistReturnDisplay(item))}
                                        </td>
                                        <td className="border border-black px-1.5 py-2 align-top">
                                            {getChecklistAssigneeDisplay(item)}
                                        </td>
                                        <td className="border border-black px-1.5 py-2 text-center align-top whitespace-nowrap">
                                            {getChecklistStatusLabel(item.status)}
                                        </td>
                                        <td className="border border-black px-1.5 py-2 text-center align-top">
                                            {renderDateTime(getChecklistDeadlineDisplay(item))}
                                        </td>
                                    </tr>
                                );
                            }
                            return null;
                        })}
                </tbody>
            </table>
        </div>
    );
}

function ChecklistHeaderSection({ rows }: { rows: ChecklistExportRow[] }) {
    const titleRow = rows.find(
        (r): r is Extract<ChecklistExportRow, { type: "title" }> => r.type === "title",
    );
    const metaRows = rows.filter(
        (r): r is Extract<ChecklistExportRow, { type: "meta" }> => r.type === "meta",
    );

    if (!titleRow && metaRows.length === 0) return null;

    return (
        <div className="mb-4">
            {titleRow && (
                <div
                    className={`${previewStyles.titleBg} py-3 text-center font-bold text-base rounded-t`}
                >
                    {titleRow.text}
                </div>
            )}
            {metaRows.length > 0 && (
                <div className="flex gap-6 pt-2 items-stretch">
                    <div className="flex-1 space-y-1 min-w-0">
                        {metaRows.map((row, index) => (
                            <div
                                key={`${row.label}-${index}`}
                                className="grid grid-cols-[minmax(140px,auto)_1fr] gap-x-2"
                            >
                                <span className="font-semibold shrink-0">{row.label} :</span>
                                <span>{row.value}</span>
                            </div>
                        ))}
                    </div>
                    <div className="w-[120px] shrink-0 flex items-center justify-center">
                        <Image
                            src="/logo.svg"
                            alt="Company logo"
                            width={100}
                            height={48}
                            className="object-contain max-h-20 w-auto"
                        />
                    </div>
                </div>
            )}
        </div>
    );
}

function ChecklistPreviewContent({ rows, vendorOnly }: { rows: ChecklistExportRow[]; vendorOnly: boolean }) {
    const tableRows = useMemo(
        () =>
            rows.filter(
                r =>
                    r.type === "table-header" ||
                    r.type === "category" ||
                    r.type === "subCategory" ||
                    r.type === "item",
            ),
        [rows],
    );

    return (
        <div className="space-y-3 font-sans text-sm text-gray-900">
            <ChecklistHeaderSection rows={rows} />
            <ChecklistPreviewTable rows={tableRows} vendorOnly={vendorOnly} />
        </div>
    );
}

export function ChecklistExportPreviewModal({
    checklistData,
    vendorList,
    inventoryList,
    exportContext = {},
    onClose,
    onEmail,
    vendorOnly = false,
}: ChecklistExportPreviewModalProps) {
    const [downloading, setDownloading] = useState<"pdf" | "excel" | null>(null);

    const model = useMemo(
        () =>
            buildChecklistDocumentModel(
                checklistData,
                exportContext,
                vendorList,
                inventoryList,
                vendorOnly,
            ),
        [checklistData, exportContext, vendorList, inventoryList, vendorOnly],
    );

    const handleDownloadPdf = async () => {
        try {
            setDownloading("pdf");
            await downloadChecklistPdf(checklistData, exportContext, vendorList, inventoryList);
            toast.success("PDF downloaded");
        } catch (error) {
            console.error(error);
            toast.error("Failed to download PDF");
        } finally {
            setDownloading(null);
        }
    };

    const handleDownloadExcel = async () => {
        try {
            setDownloading("excel");
            await downloadChecklistExcel(checklistData, exportContext, vendorList, inventoryList);
            toast.success("Excel downloaded");
        } catch (error) {
            console.error(error);
            toast.error("Failed to download Excel");
        } finally {
            setDownloading(null);
        }
    };

    return (
        <Modal
            open
            onClose={onClose}
            size="xxl"
            title="Checklist Export Preview"
            description={model.title}
            showCloseIcon
            className="max-w-6xl"
        >
            <ModalBody className="bg-white max-h-[calc(100vh-220px)] overflow-y-auto">
                <div
                    id="checklist-export-preview"
                    className="overflow-x-auto rounded border border-gray-200 p-4 bg-white"
                >
                    <ChecklistPreviewContent rows={model.rows} vendorOnly={vendorOnly} />
                </div>
            </ModalBody>
            <ModalFooter>
                <Button variant="outline" onClick={onClose}>
                    Close
                </Button>

                <Button
                    onClick={handleDownloadPdf}
                    disabled={downloading !== null}
                    className="flex items-center gap-2"
                    icon={<FileText size={16} />}
                >
                    {downloading === "pdf" ? "Downloading…" : "Download PDF"}
                </Button>
                <Button
                    onClick={handleDownloadExcel}
                    disabled={downloading !== null}
                    className="flex items-center gap-2"
                    icon={<FileSpreadsheet size={16} />}
                >
                    {downloading === "excel" ? "Downloading…" : "Download Excel"}
                </Button>
                {onEmail && (
                    <Button onClick={onEmail} icon={<Mail size={16} />}>
                        Email
                    </Button>
                )}
            </ModalFooter>
        </Modal>
    );
}
