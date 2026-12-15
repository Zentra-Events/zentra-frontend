
"use client";

import { Modal, ModalBody, ModalFooter } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { type BillItemRow } from "./bill-items-table";
import type { ClientBill } from "@/types/bill";
import {
    buildBillDocumentModel,
    formatExportCurrency,
    type BillDocumentConfig,
} from "@/lib/billing-export/bill-document";
import { useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { formatShortDate } from "@/lib/utils/date";
import { downloadBillPdf } from "@/lib/billing-export/bill-pdf";
import { downloadBillExcel } from "@/lib/billing-export/bill-excel";
interface CreditNotePreviewModalProps {
    open: boolean;
    config: BillDocumentConfig;
    onClose: () => void;
    creditNote: Partial<ClientBill>;
    originalBill: ClientBill;
    clientDetails: {
        clientName?: string;
        gst?: string;
        pan?: string;
        billingAddress?: string;
        state?: string;
        stateCode?: string;
         bankName?: string;
        accountNumber?: string;
        ifscCode?: string;
        branch?: string;
    };
    items: BillItemRow[];
    showCompanyFooter?: boolean;
    breakUpRows: {
    label: string;
    value: number;
    key: string;
    highlight?: boolean;
}[];
}
const formatCreditNoteDate = (
    value: string | Date | null | undefined,
): string => {
    if (!value) return "—";

    return formatShortDate(value) || "—";
};
const cellClass =
    "border border-black px-2 py-2 text-[10px] text-black";
export default function CreditNotePreviewModal({
    open,
     config,
    onClose,
    creditNote,
    originalBill,
    clientDetails,
    items,
    breakUpRows,
    showCompanyFooter = true,
}: CreditNotePreviewModalProps) {
   const getBreakUpValue = (key: string): number =>
    Number(
        breakUpRows.find(row => row.key === key)?.value ?? 0
    );

const creditNoteConfig: BillDocumentConfig = {
    ...config,
footer: {
    ...config.footer,
    bankName: clientDetails.bankName || "",
    accountNumber: clientDetails.accountNumber || "",
    ifsc: clientDetails.ifscCode || "",
    branch: clientDetails.branch || "",
},
    title: "Credit Note",
    billNumber: creditNote.creditNoteNumber || "",
    billDate: creditNote.creditNoteDate || "",

  
meta: [
    ...config.meta.filter(entry =>
        ["Event ID", "Event", "Event Date", "Venue", "Estimate"].includes(entry.label)
    ),
    {
        label: "Reason",
        value: creditNote.creditNoteReason || "",
    },
],


billTo: {
    ...config.billTo,
    name: clientDetails.clientName || "",
    gstin: clientDetails.gst || "",
    pan: clientDetails.pan || "",
    address: clientDetails.billingAddress || "",
    state: clientDetails.state || "",
    stateCode: clientDetails.stateCode || "",
},

    invoiceDetails: {
        ...config.invoiceDetails,
        invoiceNumber: originalBill.billNo || "",
        invoiceDate: originalBill.billDate || "",
    },

    items: items.map(item => ({
        name: item.name,
        details: item.details ?? "",
        itemType: item.itemType ?? "SAC",
        sacHsnCode: item.sacHsnCode ?? "",
        quantity: Number(item.quantity) || 0,
        days: Number(item.days ?? 1),
        unit: item.unit ?? "nos",
        rate: Number(item.rate) || 0,
        amount: Number(item.amount) || 0,
        discount: Number(item.discount) || 0,
        taxableValue: Number(item.taxableValue ?? (
            Number(item.amount || 0) - Number(item.discount || 0)
        )),
        igstRate: Number(item.igstRate) || 0,
        igstAmount: Number(item.igstAmount) || 0,
        cgstRate: Number(item.cgstRate) || 0,
        cgstAmount: Number(item.cgstAmount) || 0,
        sgstRate: Number(item.sgstRate) || 0,
        sgstAmount: Number(item.sgstAmount) || 0,
        total: Number(item.total) || 0,
    })),

   summary: [
    {
        label: "Item Total (Before Tax)",
        value: getBreakUpValue("itemTotal"),
        variant: "subtotal",
    },
    {
        label: "Discount",
        value: getBreakUpValue("discount"),
        variant: "subtotal",
    },
    {
        label: "Taxable Amount",
        value: getBreakUpValue("taxableAmount"),
        variant: "subtotal",
    },
    ...(getBreakUpValue("igstAmount") > 0
        ? [{
            label: `Add: IGST (${getBreakUpValue("igstPercent")}%)`,
            value: getBreakUpValue("igstAmount"),
            variant: "tax" as const,
        }]
        : []),
    ...(getBreakUpValue("cgstAmount") > 0
        ? [{
            label: `Add: CGST (${getBreakUpValue("cgstPercent")}%)`,
            value: getBreakUpValue("cgstAmount"),
            variant: "tax" as const,
        }]
        : []),
    ...(getBreakUpValue("sgstAmount") > 0
        ? [{
            label: `Add: SGST (${getBreakUpValue("sgstPercent")}%)`,
            value: getBreakUpValue("sgstAmount"),
            variant: "tax" as const,
        }]
        : []),
    {
        label: "Total Tax Amount",
        value: getBreakUpValue("gstAmount"),
        variant: "tax",
    },
    {
        label: "Total Payments & Deductions",
        value: Math.max(
            0,
            getBreakUpValue("finalAmount") -
                getBreakUpValue("outstanding"),
        ),
        variant: "deduction",
    },
    {
        label: "Total Amount After Tax",
        value: getBreakUpValue("outstanding"),
        variant: "total",
    },
],

totalAmount: getBreakUpValue("finalAmount"),

   
    filenameBase: `CreditNote_${creditNote.creditNoteNumber || "Draft"}`,
};

const [downloading, setDownloading] = useState<"pdf" | "excel" | null>(null);

const handleDownload = async () => {
    if (downloading) return;

    setDownloading("pdf");

    try {
        await downloadBillPdf(creditNoteConfig);
        toast.success("Credit Note PDF downloaded");
    } catch (error) {
        console.error("Failed to download Credit Note PDF:", error);
        toast.error("Failed to download Credit Note PDF. Please try again.");
    } finally {
        setDownloading(null);
    }
};

const handleDownloadExcel = async () => {
    if (downloading) return;

    setDownloading("excel");

    try {
        await downloadBillExcel(creditNoteConfig);
        toast.success("Credit Note Excel downloaded");
    } catch (error) {
        console.error("Failed to download Credit Note Excel:", error);
        toast.error("Failed to download Credit Note Excel. Please try again.");
    } finally {
        setDownloading(null);
    }
};

const model = buildBillDocumentModel(creditNoteConfig);

const issuer = model.issuer;
const billTo = model.billTo;
const invoice = model.invoiceDetails;
const footer = model.footer;

const additionalMeta = model.meta.filter(entry =>
    ["Event ID", "Event", "Event Date", "Venue", "Estimate"].includes(entry.label)
);
       return (
        <Modal
            open={open}
            onClose={onClose}
            size="xxl"
            title="Credit Note Preview"
            showCloseIcon
            closeOnEscape
        >
            <ModalBody className="space-y-5">
                <div className="overflow-x-auto rounded-md bg-white p-3 sm:p-5">
                    <div className="mx-auto min-w-[900px] max-w-[1100px] border border-black bg-white text-black">

                        {/* Company Header */}
                        <div className="grid grid-cols-[1fr_180px] border-b border-black">
                            <div className="p-4">
                                <h2 className="text-lg font-bold">
                                    {issuer?.companyName || ""}
                                </h2>
                                <p className="mt-1 whitespace-pre-line text-[10px]">
                                    {issuer?.address || ""}
                                </p>
                                <div className="mt-2 space-y-1 text-[10px]">
                                    <p>GSTIN: {issuer?.gstin || ""}</p>
                                    <p>PAN: {issuer?.pan || ""}</p>
                                    <p>State: {issuer?.state || ""}</p>
                                    <p>Phone: {issuer?.phone || ""}</p>
                                    <p>Email: {issuer?.email || ""}</p>
                                </div>
                            </div>

                            <div className="flex items-center justify-center border-l border-black p-3">
                                {model.logo ? (
                                    <img
                                        src={model.logo}
                                        alt="Company Logo"
                                        className="max-h-24 max-w-full object-contain"
                                    />
                                ) : (
                                    <span className="text-xs text-gray-400">
                                        Company Logo
                                    </span>
                                )}
                            </div>
                        </div>

                        {/* Document Heading */}
                        <div className="border-b border-black py-3 text-center">
                            <h1 className="text-xl font-bold tracking-wide">
                                CREDIT NOTE
                            </h1>
                        </div>

                        {/* Credit Note and Invoice Details */}
                        <div className="grid grid-cols-2 border-b border-black">
                            <div className="border-r border-black">
                                <div className={cellClass}>
                                    <strong>Credit Note Number: </strong>
                                    {creditNote.creditNoteNumber || "—"}
                                </div>
                                <div className={cellClass}>
                                    <strong>Against Invoice Number: </strong>
                                    {originalBill.billNo || "—"}
                                </div>
                               <div className={cellClass}>
    <strong>Credit Note Date: </strong>
    {formatShortDate(creditNote.creditNoteDate) || "—"}
</div>
                                <div className={cellClass}>
                                   <strong>Original Invoice Date: </strong>
{formatCreditNoteDate(originalBill.billDate)}
                                </div>
                                 <div className={cellClass}>
                                    <strong>Reverse Charge: </strong>
                                    {invoice?.reverseCharge ? "Yes" : "No"}
                                </div>
                            </div>

                            <div>
                               
                                <div className={cellClass}>
                                    <strong>Date of Supply: </strong>
                                    {invoice?.dateOfSupply || "—"}
                                </div>
                                <div className={cellClass}>
                                    <strong>Place of Supply: </strong>
                                    {invoice?.placeOfSupply || "—"}
                                </div>
                                <div className={cellClass}>
                                    <strong>State: </strong>
                                    {clientDetails.state || invoice?.state || "—"}
                                </div>
                                <div className={cellClass}>
                                    <strong>State Code: </strong>
                                    {clientDetails.stateCode || invoice?.stateCode || "—"}
                                </div>
                                <div className={cellClass}>
                                    <strong>SEZ: </strong>
                                    {invoice?.sez || "No"}
                                </div>
                            </div>
                        </div>
                        {/* Reason for Credit Note */}
                        <div className="border-b border-black">
                            <div className="bg-gray-100 px-3 py-2 text-xs font-bold">
                                REASON FOR CREDIT NOTE
                            </div>
                            <div className="p-3 text-[10px]">
                                {creditNote.creditNoteReason || "—"}
                            </div>
                        </div>
                        {/* Bill To Party */}
                        <div className="border-b border-black">
                            <div className="bg-gray-100 px-3 py-2 text-xs font-bold">
                                BILL TO PARTY
                            </div>
                            <div className="space-y-1 p-3 text-[10px]">
                                <p className="font-bold">
                                    {billTo?.name || ""}
                                </p>
                                <p className="whitespace-pre-line">
                                    {billTo?.address || ""}
                                </p>
                                <p>GSTIN: {billTo?.gstin || ""}</p>
                                <p>PAN: {billTo?.pan || ""}</p>
                            </div>
                        </div>

                       

                        {/* Credit Note Items */}
                        <div className="border-b border-black">
                            <div className="bg-gray-100 px-3 py-2 text-xs font-bold">
                                CREDIT NOTE BILL ITEMS SUMMARY
                            </div>

                            <table className="w-full border-collapse text-[10px]">
                                <thead>
                                    <tr className="bg-gray-100">
                                        {[
                                            "S.No.",
                                            "Description",
                                            "SAC / HSN",
                                            "Qty",
                                            "Unit",
                                            "Rate",
                                            "Amount",
                                            "Discount",
                                            "Taxable Value",
                                            "Total",
                                        ].map(header => (
                                            <th
                                                key={header}
                                                className="border border-black px-2 py-2 text-left"
                                            >
                                                {header}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>

                                <tbody>
                                    {items.length > 0 ? (
                                        items.map((item, index) => (
                                            <tr key={index}>
                                                <td className={cellClass}>
                                                    {index + 1}
                                                </td>
                                                <td className={cellClass}>
                                                    <p className="font-semibold">
                                                        {item.name || ""}
                                                    </p>
                                                    {item.details && (
                                                        <p className="mt-1">
                                                            {item.details}
                                                        </p>
                                                    )}
                                                </td>
                                                <td className={cellClass}>
                                                    {item.sacHsnCode || ""}
                                                </td>
                                                <td className={`${cellClass} text-right`}>
                                                    {Number(item.quantity || 0)}
                                                </td>
                                                <td className={cellClass}>
                                                    {item.unit || "nos"}
                                                </td>
                                                <td className={`${cellClass} text-right`}>
                                                    {formatExportCurrency(Number(item.rate || 0))}
                                                </td>
                                                <td className={`${cellClass} text-right`}>
                                                    {formatExportCurrency(Number(item.amount || 0))}
                                                </td>
                                                <td className={`${cellClass} text-right`}>
                                                    {formatExportCurrency(Number(item.discount || 0))}
                                                </td>
                                                <td className={`${cellClass} text-right`}>
                                                    {formatExportCurrency(
                                                        Number(
                                                            item.taxableValue ??
                                                            Number(item.amount || 0) - Number(item.discount || 0),
                                                        ),
                                                    )}
                                                </td>
                                                <td className={`${cellClass} text-right`}>
                                                    {formatExportCurrency(Number(item.total || 0))}
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td
                                                colSpan={10}
                                                className={`${cellClass} text-center`}
                                            >
                                                No items added.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Credit Note Summary */}
                        <div className="border-b border-black">
                            <div className="bg-gray-100 px-3 py-2 text-xs font-bold">
                                CREDIT NOTE BILL BREAKUP
                            </div>

                            <div className="ml-auto w-full max-w-[420px] border-l border-black">
                                {model.summary.map((row, index) => (
                                    <div
                                        key={`${row.label}-${index}`}
                                        className={`flex justify-between gap-4 border-b border-black px-3 py-2 text-[10px] ${
                                            row.variant === "total"
                                                ? "bg-gray-100 font-bold"
                                                : row.variant === "tax"
                                                  ? "font-medium"
                                                  : ""
                                        }`}
                                    >
                                        <span>{row.label}</span>
                                        <span className="text-right">
                                            {formatExportCurrency(Number(row.value || 0))}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Amount in Words */}
                        <div className="border-b border-black p-3">
                            <p className="text-[10px] font-bold">
                                AMOUNT IN WORDS
                            </p>
                            <p className="mt-2 text-[10px]">
                                {model.amountInWords || ""}
                            </p>
                        </div>

                        {/* Additional Details */}
                        {additionalMeta.length > 0 && (
                            <div className="border-b border-black">
                                <div className="bg-gray-100 px-3 py-2 text-xs font-bold">
                                    ADDITIONAL DETAILS
                                </div>
                                <div className="grid grid-cols-2">
                                    {additionalMeta.map(entry => (
                                        <div
                                            key={entry.label}
                                            className={cellClass}
                                        >
                                            <strong>{entry.label}: </strong>
                                            {entry.value || ""}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Footer: Bank Details, Company Seal and Signature */}
                        
{/* Footer: Bank Details, Company Seal and Signature */}
{showCompanyFooter && (
<div className="grid min-h-[180px] grid-cols-3 border-t border-black">

    {/* Bank Details - Left */}
    <div className="border-r border-black">
        <div className="border-b border-black bg-gray-100 px-3 py-2 text-xs font-bold">
            BANK DETAILS
        </div>

        <div className="space-y-2 p-3 text-[10px]">
            <p>Bank Name: {footer?.bankName || ""}</p>
            <p>Account Number: {footer?.accountNumber || ""}</p>
            <p>IFSC: {footer?.ifsc || ""}</p>
            <p>Branch: {footer?.branch || ""}</p>
        </div>
    </div>

    {/* Company Seal - Center */}
    <div className="flex flex-col items-center justify-between border-r border-black p-3">
        <p className="text-center text-[10px] font-bold">
            For {issuer?.companyName || ""}
        </p>

        <div className="flex min-h-[100px] flex-col items-center justify-end">
            {footer?.sealImage && (
                <img
                    src={footer.sealImage}
                    alt="Company Seal"
                    className="max-h-20 max-w-24 object-contain"
                />
            )}

            <p className="mt-1 text-center text-[10px] font-bold">
                COMPANY SEAL
            </p>
        </div>
    </div>

    {/* Authorised Signature - Right */}
    <div className="flex flex-col items-end justify-between p-3">
        <p className="text-right text-[10px] font-bold">
            For {issuer?.companyName || ""}
        </p>

        <div className="flex min-h-[100px] flex-col items-end justify-end">
            {footer?.signatureImage && (
                <img
                    src={footer.signatureImage}
                    alt="Authorised Signature"
                    className="mb-2 max-h-16 max-w-36 object-contain"
                />
            )}

            <p className="text-right text-[10px] font-bold">
                AUTHORISED SIGNATURE
            </p>
        </div>
    </div>

</div>
)}

                    </div>
                </div>
            </ModalBody>

            <ModalFooter>
    <Button variant="outline" onClick={onClose}>
        Close
    </Button>

    <Button
        size="sm"
        icon={<Download size={14} />}
        isLoading={downloading === "pdf"}
        disabled={downloading !== null}
        onClick={handleDownload}
    >
        {downloading === "pdf" ? "Downloading..." : "Download PDF"}
    </Button>

    <Button
        size="sm"
        icon={<FileSpreadsheet size={14} />}
        isLoading={downloading === "excel"}
        disabled={downloading !== null}
        onClick={handleDownloadExcel}
    >
        {downloading === "excel" ? "Downloading..." : "Download Excel"}
    </Button>
</ModalFooter>
        </Modal>
    );
}

