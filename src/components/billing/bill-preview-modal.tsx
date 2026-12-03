"use client";

import { useMemo, useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";

import { Modal, ModalBody, ModalFooter } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { type BillItemRow } from "./bill-items-table";
import { downloadBillPdf } from "@/lib/billing-export/bill-pdf";
import { downloadBillExcel } from "@/lib/billing-export/bill-excel";
import {
    buildBillDocumentModel,
    formatExportCurrency,
    type BillDocumentConfig,
} from "@/lib/billing-export/bill-document";

interface BillPreviewModalProps {
    open: boolean;
    onClose: () => void;
    config: BillDocumentConfig;
    title: string;
    description?: string;
    items: BillItemRow[];
}

const cellClass = "border border-black px-2 py-2 text-[10px] text-black";

export function BillPreviewModal({
    open,
    onClose,
    config,
    title,
    description,
    items,
}: BillPreviewModalProps) {
    const [downloading, setDownloading] = useState<"pdf" | "excel" | null>(null);

    const model = useMemo(() => buildBillDocumentModel(config), [config]);

    const handleDownload = async () => {
        if (downloading) return;

        setDownloading("pdf");

        try {
            await downloadBillPdf(config);
            toast.success("Bill PDF downloaded");
        } catch (error) {
            console.error("Failed to download bill PDF:", error);
            toast.error("Failed to download the bill PDF. Please try again.");
        } finally {
            setDownloading(null);
        }
    };

    const formatInvoiceCellAmount = (value?: number | null) =>
        `₹${Number(value ?? 0).toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        })}`;

    const handleDownloadExcel = async () => {
        if (downloading) return;

        setDownloading("excel");

        try {
            await downloadBillExcel(config);
            toast.success("Bill Excel downloaded");
        } catch (error) {
            console.error("Failed to download bill Excel:", error);
            toast.error("Failed to download the bill Excel. Please try again.");
        } finally {
            setDownloading(null);
        }
    };

    const invoice = model.invoiceDetails;
    const issuer = model.issuer;
    const billTo = model.billTo;
    const footer = model.footer;

    const additionalMeta = model.meta.filter(
        entry => !["Client", "Billing Address", "GSTIN", "PAN"].includes(entry.label),
    );

    return (
        <Modal
            open={open}
            onClose={onClose}
            size="xxl"
            title={title}
            description={description}
            showCloseIcon
            closeOnEscape
        >
            <ModalBody className="space-y-5">
                <div className="overflow-x-auto rounded-md bg-white p-3 sm:p-5">
                    <div className="mx-auto min-w-[900px] max-w-[1100px] border border-black bg-white text-black">
                        {/* Company header */}
                        <div className="grid grid-cols-[1fr_180px] border-b border-black">
                            <div className="p-4">
                                <h2 className="text-base font-bold uppercase">
                                    {issuer?.companyName || ""}
                                </h2>

                                <p className="mt-2 whitespace-pre-line text-[10px]">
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
                                        className="max-h-24 max-w-36 object-contain"
                                    />
                                ) : (
                                    <div className="flex h-24 w-36 items-center justify-center border border-dashed border-gray-400 text-xs text-gray-400">
                                        Company Logo
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Invoice heading */}
                        <div className="border-b border-black py-3 text-center">
                            <h1 className="text-lg font-bold tracking-wide">INVOICE</h1>
                        </div>

                        {/* Invoice details */}
                        <div className="grid grid-cols-2 border-b border-black">
                            <div className="border-r border-black">
                                <div className="grid grid-cols-[130px_1fr]">
                                    <div className={cellClass}>Invoice Number</div>
                                    <div className={cellClass}>
                                        {invoice?.invoiceNumber || model.billNumber || ""}
                                    </div>

                                    <div className={cellClass}>Invoice Date</div>
                                    <div className={cellClass}>
                                        {invoice?.invoiceDate || model.billDate || ""}
                                    </div>

                                    <div className={cellClass}>Date of Supply</div>
                                    <div className={cellClass}>{invoice?.dateOfSupply || ""}</div>

                                    <div className={cellClass}>Reverse Charge</div>
                                    <div className={cellClass}>
                                        {invoice?.reverseCharge === true ? "Yes" : "No"}
                                    </div>
                                </div>
                            </div>

                            <div>
                                <div className="grid grid-cols-[130px_1fr]">
                                    <div className={cellClass}>Place of Supply</div>
                                    <div className={cellClass}>{invoice?.placeOfSupply || ""}</div>

                                    <div className={cellClass}>State</div>
                                    <div className={cellClass}>{invoice?.state || ""}</div>

                                    <div className={cellClass}>State Code</div>
                                    <div className={cellClass}>{invoice?.stateCode || ""}</div>

                                    <div className={cellClass}>SEZ</div>
                                    <div className={cellClass}>{invoice?.sez || ""}</div>
                                </div>
                            </div>
                        </div>

                        {/* Bill to party */}
                        <div className="border-b border-black">
                            <div className="border-b border-black bg-gray-100 px-3 py-2 text-xs font-bold">
                                BILL TO PARTY
                            </div>

                            <div className="grid grid-cols-2">
                                <div className="space-y-2 border-r border-black p-3 text-[10px]">
                                    <p>
                                        <strong>Name: </strong>
                                        {billTo?.name || ""}
                                    </p>
                                    <p>
                                        <strong>PAN: </strong>
                                        {billTo?.pan || ""}
                                    </p>
                                    <p>
                                        <strong>GSTIN: </strong>
                                        {billTo?.gstin || ""}
                                    </p>
                                </div>

                                <div className="space-y-2 p-3 text-[10px]">
                                    <p>
                                        <strong>Address: </strong>
                                        {billTo?.address || ""}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Items table */}
                        <div className="overflow-x-auto">
                            <table className="w-full table-auto border-collapse text-black">
                                <thead>
                                    <tr className="bg-gray-100">
                                        {[
                                            "S. No.",
                                            "Description",
                                            "SAC / HSN",
                                            "Qty",
                                            "Unit",
                                            "Rate",
                                            "Amount",
                                            "Discount",
                                            "Taxable Value",
                                            "GST",
                                            "Total",
                                        ].map(heading => (
                                            <th
                                                key={heading}
                                                className="border border-black px-1 py-1 text-center text-[8px] font-bold leading-tight"
                                            >
                                                {heading}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>

                                <tbody>
                                    {items.length > 0 ? (
                                        items.map((item, index) => {
                                            const igstRate = Number(item.igstRate ?? 0);
                                            const igstAmount = Number(item.igstAmount ?? 0);

                                            const cgstRate = Number(item.cgstRate ?? 0);
                                            const cgstAmount = Number(item.cgstAmount ?? 0);

                                            const sgstRate = Number(item.sgstRate ?? 0);
                                            const sgstAmount = Number(item.sgstAmount ?? 0);

                                            // Show IGST OR CGST and SGST, depending on the tax calculation.
                                            const hasIGST = igstRate > 0 || igstAmount > 0;

                                            const gstLines = hasIGST
                                                ? [
                                                      {
                                                          label: `IGST ${igstRate}%`,
                                                          amount: igstAmount,
                                                      },
                                                  ]
                                                : [
                                                      ...(cgstRate > 0 || cgstAmount > 0
                                                          ? [
                                                                {
                                                                    label: `CGST ${cgstRate}%`,
                                                                    amount: cgstAmount,
                                                                },
                                                            ]
                                                          : []),
                                                      ...(sgstRate > 0 || sgstAmount > 0
                                                          ? [
                                                                {
                                                                    label: `SGST ${sgstRate}%`,
                                                                    amount: sgstAmount,
                                                                },
                                                            ]
                                                          : []),
                                                  ];

                                            const cellClass =
                                                "border border-black px-1 py-1 text-[8px] leading-tight align-top";

                                            return (
                                                <tr key={`${item.name}-${index}`}>
                                                    {/* S. No. */}
                                                    <td
                                                        className={`${cellClass} text-center whitespace-nowrap`}
                                                    >
                                                        {index + 1}
                                                    </td>

                                                    {/* Description */}
                                                    <td
                                                        className={`${cellClass} whitespace-normal break-words`}
                                                    >
                                                        <div className="font-semibold">
                                                            {item.name || "—"}
                                                        </div>

                                                        {item.details && (
                                                            <div className="mt-0.5 text-[7px]">
                                                                {item.details}
                                                            </div>
                                                        )}
                                                    </td>

                                                    {/* SAC / HSN */}
                                                    <td
                                                        className={`${cellClass} text-center whitespace-nowrap`}
                                                    >
                                                        {item.sacHsnCode
                                                            ? `${item.itemType || "SAC"} - ${item.sacHsnCode}`
                                                            : "—"}
                                                    </td>

                                                    {/* Quantity */}
                                                    <td
                                                        className={`${cellClass} text-center whitespace-nowrap`}
                                                    >
                                                        {item.quantity ?? 0}
                                                    </td>

                                                    {/* Unit */}
                                                    <td
                                                        className={`${cellClass} text-center whitespace-nowrap`}
                                                    >
                                                        {item.unit || "—"}
                                                    </td>

                                                    {/* Rate */}
                                                    <td
                                                        className={`${cellClass} text-right whitespace-nowrap`}
                                                    >
                                                        {formatInvoiceCellAmount(item.rate)}
                                                    </td>

                                                    {/* Amount */}
                                                    <td
                                                        className={`${cellClass} text-right whitespace-nowrap`}
                                                    >
                                                        {formatInvoiceCellAmount(item.amount)}
                                                    </td>

                                                    {/* Discount */}
                                                    <td
                                                        className={`${cellClass} text-right whitespace-nowrap`}
                                                    >
                                                        {formatInvoiceCellAmount(
                                                            item.discount ?? 0,
                                                        )}
                                                    </td>

                                                    {/* Taxable Value */}
                                                    <td
                                                        className={`${cellClass} text-right whitespace-nowrap`}
                                                    >
                                                        {formatInvoiceCellAmount(
                                                            item.taxableValue ?? item.amount,
                                                        )}
                                                    </td>

                                                    {/* GST */}
                                                    <td className={`${cellClass} text-center`}>
                                                        {gstLines.length > 0 ? (
                                                            <div className="space-y-1">
                                                                {gstLines.map((gst, gstIndex) => (
                                                                    <div key={gstIndex}>
                                                                        <div className="font-semibold whitespace-nowrap">
                                                                            {gst.label}
                                                                        </div>
                                                                        <div className="whitespace-nowrap">
                                                                            {formatInvoiceCellAmount(
                                                                                gst.amount,
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        ) : (
                                                            "—"
                                                        )}
                                                    </td>

                                                    {/* Total */}
                                                    <td
                                                        className={`${cellClass} text-right font-bold whitespace-nowrap`}
                                                    >
                                                        {formatInvoiceCellAmount(
                                                            item.total ?? item.amount,
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    ) : (
                                        <tr>
                                            <td
                                                colSpan={11}
                                                className="border border-black px-2 py-3 text-center text-[9px]"
                                            >
                                                No bill items available
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Existing bill summary */}
                        <div className="border-t border-black">
                            <div className="border-b border-black bg-gray-100 px-3 py-2 text-xs font-bold">
                                INVOICE SUMMARY
                            </div>

                            <div className="ml-auto w-full max-w-[420px]">
                                {model.summary.map((row, index) => (
                                    <div
                                        key={`${row.label}-${index}`}
                                        className={`grid grid-cols-[1fr_140px] ${cellClass} ${
                                            row.variant === "total" ||
                                            row.variant === "outstanding" ||
                                            row.variant === "deduction"
                                                ? "font-bold"
                                                : ""
                                        }`}
                                    >
                                        <span>{row.label}</span>
                                        <span className="text-right">
                                            {formatExportCurrency(row.value)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Amount in words */}
                        <div className="border-t border-black p-3 text-[10px]">
                            <strong>Amount in Words: </strong>
                            {model.amountInWords}
                        </div>

                        {/* Additional event details */}
                        {additionalMeta.length > 0 && (
                            <div className="border-t border-black">
                                <div className="bg-gray-100 px-3 py-2 text-xs font-bold">
                                    ADDITIONAL DETAILS
                                </div>

                                <div className="grid grid-cols-2">
                                    {additionalMeta.map(entry => (
                                        <div key={entry.label} className={cellClass}>
                                            <strong>{entry.label}: </strong>
                                            {entry.value || ""}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Bank details and terms */}
                        <div className="grid grid-cols-2 border-t border-black">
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

                            <div>
                                <div className="border-b border-black bg-gray-100 px-3 py-2 text-xs font-bold">
                                    TERMS AND CONDITIONS
                                </div>

                                <div className="min-h-[100px] space-y-1 p-3 text-[10px]">
                                    {(footer?.termsAndConditions ?? []).map((term, index) => (
                                        <p key={index}>
                                            {index + 1}. {term}
                                        </p>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Signature and seal */}
                        <div className="grid min-h-[130px] grid-cols-2 border-t border-black">
                            <div className="border-r border-black p-3">
                                <p className="text-[10px] font-bold">COMMON SEAL</p>
                                <p className="mt-2 text-[10px]">{footer?.commonSealText || ""}</p>
                            </div>

                            <div className="flex flex-col justify-between p-3 text-right">
                                <p className="text-[10px] font-bold">
                                    For {issuer?.companyName || ""}
                                </p>

                                <div>
                                    <div className="mb-2 ml-auto h-8 w-36 border-b border-black" />
                                    <p className="text-[10px] font-bold">Authorized Signatory</p>
                                    <p className="text-[10px]">
                                        {footer?.authorizedSignatory || ""}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </ModalBody>

            <ModalFooter className="flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[11px] text-muted-foreground">
                    Generated from the current event data. Review before issuing.
                </p>

                <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={onClose}>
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
                </div>
            </ModalFooter>
        </Modal>
    );
}
