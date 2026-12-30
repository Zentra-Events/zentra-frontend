
"use client";

import { Modal, ModalBody, ModalFooter } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import type { ProformaInvoiceFormSubmitValues } from "./proforma-invoice-form";
import { downloadProformaInvoicePdf } from "@/lib/billing-export/proforma-invoice-pdf";
import { downloadProformaInvoiceExcel } from "@/lib/billing-export/proforma-invoice-excel";
interface ProformaInvoicePreviewModalProps {
    open: boolean;
    onClose: () => void;
    values: ProformaInvoiceFormSubmitValues | null;
    invoiceNumber: string;
    companyConfig: Record<string, unknown> | null;
}

const formatCurrency = (value: number) =>
    `₹${Number(value ?? 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
const numberToWords = (amount: number): string => {
    const ones = [
        "",
        "One", "Two", "Three", "Four", "Five",
        "Six", "Seven", "Eight", "Nine",
    ];

    const teens = [
        "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen",
        "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
    ];

    const tens = [
        "", "", "Twenty", "Thirty", "Forty",
        "Fifty", "Sixty", "Seventy", "Eighty", "Ninety",
    ];

    const belowThousand = (num: number): string => {
        let result = "";

        if (num >= 100) {
            result += ones[Math.floor(num / 100)] + " Hundred ";
            num %= 100;
        }

        if (num >= 20) {
            result += tens[Math.floor(num / 10)] + " ";
            num %= 10;
        } else if (num >= 10) {
            result += teens[num - 10] + " ";
            num = 0;
        }

        if (num > 0) {
            result += ones[num] + " ";
        }

        return result.trim();
    };

    const convert = (num: number): string => {
        if (num === 0) return "Zero";

        const parts: string[] = [];

        const crore = Math.floor(num / 10000000);
        num %= 10000000;

        const lakh = Math.floor(num / 100000);
        num %= 100000;

        const thousand = Math.floor(num / 1000);
        num %= 1000;

        if (crore) parts.push(`${belowThousand(crore)} Crore`);
        if (lakh) parts.push(`${belowThousand(lakh)} Lakh`);
        if (thousand) parts.push(`${belowThousand(thousand)} Thousand`);
        if (num) parts.push(belowThousand(num));

        return parts.join(" ");
    };

    const rupees = Math.floor(Math.abs(amount));
    const paise = Math.round((Math.abs(amount) - rupees) * 100);

    let result = `Rupees ${convert(rupees)}`;

    if (paise > 0) {
        result += ` and ${convert(paise)} Paise`;
    }

    return `${amount < 0 ? "Minus " : ""}${result} Only`;
};
export function ProformaInvoicePreviewModal({
    open,
    onClose,
    values,
    invoiceNumber,
    companyConfig,
}: ProformaInvoicePreviewModalProps) {
    if (!values) return null;

    const { details, items, breakup } = values;

    const companyName = String(companyConfig?.companyName ?? "");
    const companyAddress = String(companyConfig?.address ?? "");
    const companyPhone = String(companyConfig?.phone ?? "");
    const companyPan = String(companyConfig?.pan ?? "");
    const companyGstin = String(companyConfig?.gstin ?? "");

    const logo =
        typeof companyConfig?.logo === "string"
            ? companyConfig.logo
            : "";

    const seal =
        typeof companyConfig?.seal === "string"
            ? companyConfig.seal
            : "";

    const signature =
        typeof companyConfig?.signature === "string"
            ? companyConfig.signature
            : "";

    const cellClass =
        "border border-black px-2 py-2 text-[10px] text-black";

    const tableCellClass =
        "border border-black px-1 py-2 text-[8px] text-black";

    return (
        <Modal
            open={open}
            onClose={onClose}
            size="xxl"
            title="Proforma Invoice Preview"
            showCloseIcon
            closeOnEscape
        >
            <ModalBody className="space-y-5">
                <div className="overflow-x-auto rounded-md bg-white p-3 sm:p-5">
                    <div className="mx-auto min-w-[900px] max-w-[1100px] border border-black bg-white text-black">

                        {/* COMPANY HEADER */}
                        <div className="grid grid-cols-[1fr_180px] border-b border-black">
                            <div className="p-4 text-left">
                                <h2 className="text-sm font-bold uppercase">
                                    {companyName}
                                </h2>

                                <p className="mt-2 whitespace-pre-line text-[10px] leading-relaxed">
                                    {companyAddress}
                                </p>

                                <p className="mt-1 text-[10px]">
                                    Tel: {companyPhone}
                                </p>

                                {typeof companyConfig?.website === "string" && (
                                    <p className="text-[10px]">
                                        {companyConfig.website}
                                    </p>
                                )}

                                <p className="text-[10px]">
                                    PAN: {companyPan}
                                </p>

                                <p className="text-[10px]">
                                    GSTIN: {companyGstin}
                                </p>
                            </div>

                            <div className="flex items-center justify-center border-l border-black p-3">
                                {logo && (
                                    <img
                                        src={logo}
                                        alt="Company Logo"
                                        className="max-h-24 max-w-36 object-contain"
                                    />
                                )}
                            </div>
                        </div>

                        {/* INVOICE HEADING */}
                        <div className="border-b border-black py-3 text-center">
                            <h1 className="text-lg font-bold tracking-wide">
                                PROFORMA INVOICE
                            </h1>
                        </div>

                        {/* INVOICE DETAILS */}
                        <div className="grid grid-cols-2 border-b border-black">
                            <div className="border-r border-black">
                                <div className={cellClass}>
                                    <strong>Invoice Number:</strong>{" "}
                                    {invoiceNumber}
                                </div>

                                <div className={cellClass}>
                                    <strong>Invoice Date:</strong>{" "}
                                    {details.invoiceDate || "—"}
                                </div>

                                <div className={cellClass}>
                                    <strong>Place of Supply:</strong>{" "}
                                    {details.state || "—"}
                                </div>

                                <div className={cellClass}>
                                    <strong>State Code:</strong>{" "}
                                    {details.stateCode || "—"}
                                </div>
                            </div>

                            <div>
                                <div className={cellClass}>
                                    <strong>Reverse Charge:</strong> No
                                </div>

                                <div className={cellClass}>
                                    <strong>Customer Type:</strong>{" "}
                                    {details.customerType || "—"}
                                </div>

                                <div className={cellClass}>
                                    <strong>SEZ:</strong>{" "}
                                    {details.isSez ? "Yes" : "No"}
                                </div>

                                <div className={cellClass}>
                                    <strong>Estimate Number:</strong>{" "}
                                    {values.estimateNo || "—"}
                                </div>
                            </div>
                        </div>

                        {/* BILL TO PARTY */}
                        <div className="border-b border-black">
                            <div className="bg-gray-200 px-3 py-2 text-[10px] font-bold">
                                BILL TO PARTY
                            </div>

                            <div className="grid grid-cols-2">
                                <div className="border-r border-black p-3 text-[10px] leading-relaxed">
                                    <p className="mb-1 font-bold">
                                        {details.clientName || "—"}
                                    </p>

                                    <p>
                                        <strong>PAN:</strong>{" "}
                                        {details.pan || "—"}
                                    </p>

                                    <p>
                                        <strong>GSTIN:</strong>{" "}
                                        {details.gst || "—"}
                                    </p>

                                    <p>
                                        <strong>Contact:</strong>{" "}
                                        {details.contact || "—"}
                                    </p>

                                    <p>
                                        <strong>Phone:</strong>{" "}
                                        {details.phone || "—"}
                                    </p>
                                </div>

                                <div className="p-3 text-[10px] leading-relaxed">
                                    <p className="mb-1 font-bold">
                                        Billing Address
                                    </p>

                                    <p className="whitespace-pre-line">
                                        {details.billingAddress || "—"}
                                    </p>

                                    <p className="mt-2">
                                        <strong>State:</strong>{" "}
                                        {details.state || "—"}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* ITEMS TABLE */}
                        <div className="overflow-x-auto">
                            <table className="w-full table-auto border-collapse">
                                <thead>
                                    <tr className="bg-gray-200">
                                        {[
                                            "Sl. No.",
                                            "Description",
                                            "SAC / HSN",
                                            "Qty",
                                            "Unit",
                                            "Rate",
                                            "Amount",
                                            "Discount",
                                            "Taxable Value",
                                            "Total",
                                        ].map((heading) => (
                                            <th
                                                key={heading}
                                                className={`${tableCellClass} text-center font-bold`}
                                            >
                                                {heading}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>

                                <tbody>
                                    {items.map((item, index) => (
                                        <tr key={index}>
                                            <td className={`${tableCellClass} text-center`}>
                                                {index + 1}
                                            </td>

                                            <td className={tableCellClass}>
                                                {item.name || "—"}
                                            </td>

                                            <td className={`${tableCellClass} text-center`}>
                                                {item.sacHsnCode || "—"}
                                            </td>

                                            <td className={`${tableCellClass} text-center`}>
                                                {item.quantity ?? 0}
                                            </td>

                                            <td className={`${tableCellClass} text-center`}>
                                                {item.unit || "—"}
                                            </td>

                                            <td className={`${tableCellClass} text-right`}>
                                                {formatCurrency(Number(item.rate ?? 0))}
                                            </td>

                                            <td className={`${tableCellClass} text-right`}>
                                                {formatCurrency(Number(item.amount ?? 0))}
                                            </td>

                                            <td className={`${tableCellClass} text-right`}>
                                                {formatCurrency(Number(item.discount ?? 0))}
                                            </td>

                                            <td className={`${tableCellClass} text-right`}>
                                                {formatCurrency(
                                                    Number(
                                                        item.taxableValue ??
                                                        item.amount ??
                                                        0
                                                    )
                                                )}
                                            </td>

                                            <td className={`${tableCellClass} text-right`}>
                                                {formatCurrency(
                                                    Number(
                                                        item.total ??
                                                        item.amount ??
                                                        0
                                                    )
                                                )}
                                            </td>
                                        </tr>
                                    ))}

                                    {items.length === 0 && (
                                        <tr>
                                            <td
                                                colSpan={10}
                                                className={`${tableCellClass} py-6 text-center`}
                                            >
                                                No items available
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                     
{/* INVOICE SUMMARY */}
<div className="border-t border-black">
    {/* Full-width heading */}
    <div className="border-b border-black bg-gray-100 px-3 py-2 text-[10px] font-bold">
        INVOICE SUMMARY
    </div>

    {/* Compact summary table aligned to the right */}
    <div className="p-2">
        <div className="ml-auto w-[50%] min-w-[360px]">
            <div className="grid grid-cols-[1fr_140px] text-[9px]">

                <div className={cellClass}>
                    Item Total
                </div>
                <div className={`${cellClass} text-right`}>
                    {formatCurrency(breakup.itemTotal)}
                </div>

                <div className={cellClass}>
                    Discount
                </div>
                <div className={`${cellClass} text-right`}>
                    {formatCurrency(breakup.discount)}
                </div>

                <div className={cellClass}>
                    Taxable Amount
                </div>
                <div className={`${cellClass} text-right`}>
                    {formatCurrency(breakup.taxableAmount)}
                </div>

                {breakup.cgstAmount > 0 && (
                    <>
                        <div className={cellClass}>
                            Add: CGST ({breakup.cgstPercent}%)
                        </div>
                        <div className={`${cellClass} text-right`}>
                            {formatCurrency(breakup.cgstAmount)}
                        </div>
                    </>
                )}

                {breakup.sgstAmount > 0 && (
                    <>
                        <div className={cellClass}>
                            Add: SGST ({breakup.sgstPercent}%)
                        </div>
                        <div className={`${cellClass} text-right`}>
                            {formatCurrency(breakup.sgstAmount)}
                        </div>
                    </>
                )}

                {breakup.igstAmount > 0 && (
                    <>
                        <div className={cellClass}>
                            Add: IGST ({breakup.igstPercent}%)
                        </div>
                        <div className={`${cellClass} text-right`}>
                            {formatCurrency(breakup.igstAmount)}
                        </div>
                    </>
                )}

                <div className={`${cellClass} font-semibold`}>
                    Total Tax Amount
                </div>
                <div className={`${cellClass} text-right font-semibold`}>
                    {formatCurrency(breakup.gstAmount)}
                </div>

                <div className={`${cellClass} bg-gray-100 font-bold`}>
                    Total Amount After Tax
                </div>
                <div className={`${cellClass} bg-gray-100 text-right font-bold`}>
                    {formatCurrency(breakup.finalAmount)}
                </div>
            </div>
        </div>
    </div>
</div>



                        {/* BANK DETAILS AND TERMS */}
                        <div className="grid grid-cols-2 border-t border-black">
                            <div className="border-r border-black">
                                <div className="bg-gray-200 px-3 py-2 text-[10px] font-bold">
                                    BANK DETAILS
                                </div>

                                <div className="space-y-2 p-3 text-[10px]">
                                    <p>
                                        <strong>Bank Name:</strong>{" "}
                                        {details.bankName || "—"}
                                    </p>

                                    <p>
                                        <strong>Account Number:</strong>{" "}
                                        {details.accountNumber || "—"}
                                    </p>

                                    <p>
                                        <strong>IFSC:</strong>{" "}
                                        {details.ifscCode || "—"}
                                    </p>

                                    <p>
                                        <strong>Branch:</strong>{" "}
                                        {details.branch || "—"}
                                    </p>
                                </div>
                            </div>

                            <div>
                                <div className="bg-gray-200 px-3 py-2 text-[10px] font-bold">
                                    PAYMENT DETAILS
                                </div>

                             <div className="space-y-2 p-3 text-[10px] leading-relaxed">
    <p className="font-semibold">
        Kindly arrange payment as per the Proforma Invoice.
    </p>

    <p>
        <strong>Amount Payable:</strong>{" "}
        {formatCurrency(breakup.finalAmount)}
    </p>

    <p>
        <strong>Amount in Words:</strong>{" "}
        {numberToWords(Number(breakup.finalAmount ?? 0))}
    </p>
</div>
                            </div>
                        </div>

                        {/* SEAL AND SIGNATURE */}
                        <div className="grid grid-cols-2 border-t border-black">
                            <div className="border-r border-black p-3">
                                <p className="text-[10px] font-bold">
                                    COMMON SEAL
                                </p>

                                {seal && (
                                    <img
                                        src={seal}
                                        alt="Company Seal"
                                        className="mt-3 max-h-24 max-w-36 object-contain"
                                    />
                                )}
                            </div>

                            <div className="p-3 text-right">
                                <p className="text-[10px] font-bold">
                                    For {companyName}
                                </p>

                                {signature && (
                                    <img
                                        src={signature}
                                        alt="Authorized Signature"
                                        className="ml-auto mt-2 max-h-16 max-w-36 object-contain"
                                    />
                                )}

                                <div className="mt-4 border-t border-black pt-2 text-[10px]">
                                    Authorized Signatory
                                </div>
                            </div>
                        </div>

                    </div>
                </div>
            </ModalBody>

          <ModalFooter className="flex justify-end gap-2">
    <Button variant="outline" onClick={onClose}>
        Close Preview
    </Button>

    <Button
        variant="outline"
        onClick={() =>
            downloadProformaInvoiceExcel(
                values,
                invoiceNumber,
                companyConfig ?? {}
            )
        }
    >
        Download Excel
    </Button>

    <Button
        onClick={() =>
            downloadProformaInvoicePdf(
                values,
                invoiceNumber,
                companyConfig ?? {}
            )
        }
    >
        Download PDF
    </Button>
</ModalFooter>
        </Modal>
    );
}
