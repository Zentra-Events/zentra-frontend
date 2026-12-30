
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

import type { ProformaInvoiceFormSubmitValues } from "@/components/billing/proforma-invoice-form";

type CompanyConfig = Record<string, unknown>;

const formatCurrency = (value: number | null | undefined): string =>
    `Rs. ${Number(value ?? 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
const numberToWords = (amount: number): string => {
    const ones = [
        "", "One", "Two", "Three", "Four", "Five",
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
            result += `${ones[Math.floor(num / 100)]} Hundred `;
            num %= 100;
        }

        if (num >= 20) {
            result += `${tens[Math.floor(num / 10)]} `;
            num %= 10;
        } else if (num >= 10) {
            result += `${teens[num - 10]} `;
            num = 0;
        }

        if (num > 0) result += `${ones[num]} `;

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

    const absoluteAmount = Math.abs(amount);
    const rupees = Math.floor(absoluteAmount);
    const paise = Math.round((absoluteAmount - rupees) * 100);

    let result = `Rupees ${convert(rupees)}`;

    if (paise > 0) {
        result += ` and ${convert(paise)} Paise`;
    }

    return `${amount < 0 ? "Minus " : ""}${result} Only`;
};
const getText = (value: unknown): string =>
    typeof value === "string" ? value : "";

async function loadImage(path: string): Promise<string | null> {
    if (!path) return null;

    try {
        const response = await fetch(path);
        if (!response.ok) return null;

        const blob = await response.blob();

        return await new Promise((resolve) => {
            const reader = new FileReader();

            reader.onload = () => {
                resolve(
                    typeof reader.result === "string"
                        ? reader.result
                        : null,
                );
            };

            reader.onerror = () => resolve(null);
            reader.readAsDataURL(blob);
        });
    } catch {
        return null;
    }
}

function addSectionHeading(
    doc: jsPDF,
    title: string,
    x: number,
    y: number,
    width: number,
    height = 6,
): number {
    doc.setFillColor(235, 235, 235);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.15);
    doc.rect(x, y, width, height, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.5);
    doc.setTextColor(0, 0, 0);
    doc.text(title, x + 2, y + height - 2);

    return y + height;
}

function addLabelValue(
    doc: jsPDF,
    label: string,
    value: string,
    x: number,
    y: number,
    width: number,
    height = 5.5,
): void {
    const labelWidth = width * 0.38;

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.12);

    doc.rect(x, y, labelWidth, height);
    doc.rect(x + labelWidth, y, width - labelWidth, height);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(5.8);
    doc.text(label, x + 1.5, y + 3.6);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(5.8);

    const safeValue = value || "—";
    const lines = doc.splitTextToSize(
        safeValue,
        width - labelWidth - 3,
    );

    doc.text(lines[0] ?? "—", x + labelWidth + 1.5, y + 3.6);
}

export async function generateProformaInvoicePdfBlob(
    values: ProformaInvoiceFormSubmitValues,
    invoiceNumber: string,
    companyConfig: CompanyConfig | null,
): Promise<Blob> {
    const { details, items, breakup } = values;

    const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
        compress: true,
    });

    const margin = 7;
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const contentWidth = pageWidth - margin * 2;
    const halfWidth = contentWidth / 2;

    const companyName = getText(companyConfig?.companyName);
    const companyAddress = getText(companyConfig?.address);
    const companyPhone = getText(companyConfig?.phone);
    const companyWebsite = getText(companyConfig?.website);
    const companyPan = getText(companyConfig?.pan);
    const companyGstin = getText(companyConfig?.gstin);

    const logoPath = getText(companyConfig?.logo);
    const sealPath = getText(companyConfig?.seal);
    const signaturePath = getText(companyConfig?.signature);

    const [logo, seal, signature] = await Promise.all([
        loadImage(logoPath),
        loadImage(sealPath),
        loadImage(signaturePath),
    ]);

    let y = margin;

    // --------------------------------------------------
    // 1. COMPANY HEADER
    // --------------------------------------------------

    const headerHeight = 25;
    const logoWidth = 48;
    const companyWidth = contentWidth - logoWidth;

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.15);

    doc.rect(margin, y, companyWidth, headerHeight);
    doc.rect(
        margin + companyWidth,
        y,
        logoWidth,
        headerHeight,
    );

    doc.setTextColor(0, 0, 0);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);

    doc.text(companyName, margin + 3, y + 5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(5.8);

    const addressLines = doc.splitTextToSize(
        companyAddress,
        companyWidth - 6,
    );

    doc.text(addressLines.slice(0, 2), margin + 3, y + 9);

    let companyDetailsY = y + 9 + Math.min(addressLines.length, 2) * 2.7;

    [
        `Tel: ${companyPhone}`,
        ...(companyWebsite ? [companyWebsite] : []),
        `PAN: ${companyPan}`,
        `GSTIN: ${companyGstin}`,
    ].forEach((line) => {
        if (companyDetailsY < y + headerHeight - 1) {
            doc.text(line, margin + 3, companyDetailsY);
            companyDetailsY += 2.7;
        }
    });

    if (logo) {
        try {
            doc.addImage(
                logo,
                logo.startsWith("data:image/png") ? "PNG" : "JPEG",
                margin + companyWidth + 5,
                y + 3,
                logoWidth - 10,
                headerHeight - 6,
                undefined,
                "FAST",
            );
        } catch (error) {
            console.error("Failed to add company logo:", error);
        }
    }

    y += headerHeight;

    // --------------------------------------------------
    // 2. PROFORMA INVOICE HEADING
    // --------------------------------------------------

    doc.setFillColor(231, 231, 231);
    doc.rect(margin, y, contentWidth, 7, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);

    doc.text(
        "PROFORMA INVOICE",
        pageWidth / 2,
        y + 4.8,
        { align: "center" },
    );

    y += 7;

    // --------------------------------------------------
    // 3. INVOICE DETAILS
    // --------------------------------------------------

    const leftDetails = [
        ["Invoice Number", invoiceNumber],
        ["Invoice Date", details.invoiceDate],
        ["Place of Supply", details.state],
        ["State Code", details.stateCode],
    ];

    const rightDetails = [
        ["Reverse Charge", "No"],
        ["Customer Type", details.customerType],
        ["SEZ", details.isSez ? "Yes" : "No"],
        ["Estimate Number", values.estimateNo],
    ];

    leftDetails.forEach(([label, value], index) => {
        addLabelValue(
            doc,
            label,
            value,
            margin,
            y + index * 5.5,
            halfWidth,
        );
    });

    rightDetails.forEach(([label, value], index) => {
        addLabelValue(
            doc,
            label,
            value,
            margin + halfWidth,
            y + index * 5.5,
            halfWidth,
        );
    });

    y += 22;

    // --------------------------------------------------
    // 4. BILL TO PARTY
    // --------------------------------------------------

    y = addSectionHeading(
        doc,
        "BILL TO PARTY",
        margin,
        y,
        contentWidth,
    );

    const billToY = y;
    const billToHeight = 21;

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.15);

    doc.rect(margin, billToY, halfWidth, billToHeight);
    doc.rect(
        margin + halfWidth,
        billToY,
        halfWidth,
        billToHeight,
    );

    const leftBillTo = [
        `Name: ${details.clientName || "—"}`,
        `PAN: ${details.pan || "—"}`,
        `GSTIN: ${details.gst || "—"}`,
        `Contact: ${details.contact || "—"}`,
        `Phone: ${details.phone || "—"}`,
    ];

    doc.setFont("helvetica", "normal");
    doc.setFontSize(5.8);

    leftBillTo.forEach((line, index) => {
        doc.text(line, margin + 2, billToY + 3.5 + index * 3.4);
    });

    doc.setFont("helvetica", "bold");
    doc.text(
        "Billing Address",
        margin + halfWidth + 2,
        billToY + 4,
    );

    doc.setFont("helvetica", "normal");

    const addressLinesBill = doc.splitTextToSize(
        details.billingAddress || "—",
        halfWidth - 5,
    );

    doc.text(
        addressLinesBill.slice(0, 2),
        margin + halfWidth + 2,
        billToY + 8,
    );

    doc.text(
        `State: ${details.state || "—"}`,
        margin + halfWidth + 2,
        billToY + 17,
    );

    y = billToY + billToHeight + 2;

    // --------------------------------------------------
    // 5. ITEM TABLE
    // --------------------------------------------------

    const itemRows = items.map((item, index) => [
        String(index + 1),
        item.name || "—",
        item.sacHsnCode || "—",
        String(item.quantity ?? 0),
        item.unit || "—",
        formatCurrency(Number(item.rate ?? 0)),
        formatCurrency(Number(item.amount ?? 0)),
        formatCurrency(Number(item.discount ?? 0)),
        formatCurrency(
            Number(item.taxableValue ?? item.amount ?? 0),
        ),
        formatCurrency(
            Number(item.total ?? item.amount ?? 0),
        ),
    ]);

    const itemFontSize = items.length > 8 ? 4.8 : 5.3;

    autoTable(doc, {
        startY: y,
        head: [[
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
        ]],
        body: itemRows.length
            ? itemRows
            : [["", "No items available", "", "", "", "", "", "", "", ""]],
        theme: "grid",
        pageBreak: "avoid",
        rowPageBreak: "avoid",
        margin: {
            left: margin,
            right: margin,
            top: margin,
            bottom: margin,
        },
        tableWidth: contentWidth,
        styles: {
            font: "helvetica",
            fontSize: itemFontSize,
            cellPadding: 0.8,
            minCellHeight: 4.5,
            overflow: "ellipsize",
            lineColor: [0, 0, 0],
            lineWidth: 0.12,
            textColor: [0, 0, 0],
            valign: "middle",
        },
        headStyles: {
            fillColor: [230, 224, 248],
            textColor: [0, 0, 0],
            fontStyle: "bold",
            halign: "center",
            fontSize: 5.3,
        },
        columnStyles: {
    0: { cellWidth: 10, halign: "center" },
    1: { cellWidth: 70, halign: "left" },
    2: { cellWidth: 23, halign: "center" },
    3: { cellWidth: 12, halign: "center" },
    4: { cellWidth: 12, halign: "center" },
    5: { cellWidth: 27, halign: "right" },
    6: { cellWidth: 29, halign: "right" },
    7: { cellWidth: 25, halign: "right" },
    8: { cellWidth: 39, halign: "right" },
    9: { cellWidth: 36, halign: "right", fontStyle: "bold" },
},
    });

    y = (doc as jsPDF & {
        lastAutoTable?: { finalY: number };
    }).lastAutoTable?.finalY ?? y + 10;

    // --------------------------------------------------
    // 6. INVOICE SUMMARY
    // --------------------------------------------------

    y += 2;

    y = addSectionHeading(
        doc,
        "INVOICE SUMMARY",
        margin,
        y,
        contentWidth,
        5.5,
    );

    const summaryRows: string[][] = [
        ["Item Total", formatCurrency(breakup.itemTotal)],
        ["Discount", formatCurrency(breakup.discount)],
        ["Taxable Amount", formatCurrency(breakup.taxableAmount)],
    ];

    if (breakup.cgstAmount > 0) {
        summaryRows.push([
           `Add: CGST (${Number(breakup.cgstPercent.toFixed(2))}%)`,
            formatCurrency(breakup.cgstAmount),
        ]);
    }

    if (breakup.sgstAmount > 0) {
        summaryRows.push([
            `Add: SGST (${breakup.sgstPercent}%)`,
            formatCurrency(breakup.sgstAmount),
        ]);
    }

    if (breakup.igstAmount > 0) {
        summaryRows.push([
            `Add: IGST (${breakup.igstPercent}%)`,
            formatCurrency(breakup.igstAmount),
        ]);
    }

    summaryRows.push(
        ["Total Tax Amount", formatCurrency(breakup.gstAmount)],
        ["Total Amount After Tax", formatCurrency(breakup.finalAmount)],
    );

    const summaryWidth = 90;
    const summaryX = margin + contentWidth - summaryWidth;

    autoTable(doc, {
        startY: y,
        head: [],
        body: summaryRows,
        theme: "grid",
        pageBreak: "avoid",
        tableWidth: summaryWidth,
        margin: {
            left: summaryX,
            right: margin,
            top: margin,
            bottom: margin,
        },
        styles: {
            font: "helvetica",
            fontSize: 5.8,
            cellPadding: 0.8,
            minCellHeight: 4,
            lineColor: [0, 0, 0],
            lineWidth: 0.12,
            textColor: [0, 0, 0],
        },
        columnStyles: {
            0: { cellWidth: 58 },
            1: { cellWidth: 32, halign: "right" },
        },
        didParseCell(data) {
            const rowIndex = data.row.index;

            if (rowIndex >= summaryRows.length - 2) {
                data.cell.styles.fontStyle = "bold";
            }

            if (rowIndex === summaryRows.length - 2) {
                data.cell.styles.fillColor = [235, 235, 235];
            }
        },
    });

    y = (doc as jsPDF & {
        lastAutoTable?: { finalY: number };
    }).lastAutoTable?.finalY ?? y + 25;

    // --------------------------------------------------
    // 7. BANK DETAILS AND PAYMENT DETAILS
    // --------------------------------------------------

    y += 2;

    const footerHalfWidth = contentWidth / 2;
    const bankHeight = 30;

    y = addSectionHeading(
        doc,
        "BANK DETAILS",
        margin,
        y,
        footerHalfWidth,
        5.5,
    );

    addSectionHeading(
        doc,
        "PAYMENT DETAILS",
        margin + footerHalfWidth,
        y - 5.5,
        footerHalfWidth,
        5.5,
    );

    doc.rect(margin, y, footerHalfWidth, bankHeight);
    doc.rect(
        margin + footerHalfWidth,
        y,
        footerHalfWidth,
        bankHeight,
    );

    const bankLines = [
        `Bank Name: ${details.bankName || "—"}`,
        `Account Number: ${details.accountNumber || "—"}`,
        `IFSC: ${details.ifscCode || "—"}`,
        `Branch: ${details.branch || "—"}`,
    ];

    doc.setFont("helvetica", "normal");
    doc.setFontSize(5.8);

    bankLines.forEach((line, index) => {
        doc.text(line, margin + 2, y + 4 + index * 4);
    });

   const paymentX = margin + footerHalfWidth;
const paymentTextX = paymentX + 3;
const paymentTextWidth = footerHalfWidth - 6;
const finalAmount = Number(breakup.finalAmount ?? 0);

doc.setFont("helvetica", "normal");
doc.setFontSize(5.8);

const instructionLines = doc.splitTextToSize(
    "Kindly arrange payment as per the Proforma Invoice.",
    paymentTextWidth,
);

doc.text(instructionLines, paymentTextX, y + 5);

doc.setFont("helvetica", "bold");
doc.text(
    `Amount Payable: ${formatCurrency(finalAmount)}`,
    paymentTextX,
    y + 11,
);

const words = numberToWords(finalAmount);
const wordsLines = doc.splitTextToSize(
    `Amount in Words: ${words}`,
    paymentTextWidth,
);

doc.setFont("helvetica", "normal");
doc.text(wordsLines, paymentTextX, y + 15);

    y += bankHeight + 2;

    // --------------------------------------------------
    // 8. SEAL AND SIGNATURE
    // --------------------------------------------------

    const sealHeight = 25;
    const signatureWidth = footerHalfWidth;

    doc.rect(margin, y, signatureWidth, sealHeight);
    doc.rect(
        margin + signatureWidth,
        y,
        signatureWidth,
        sealHeight,
    );

    doc.setFont("helvetica", "bold");
    doc.setFontSize(5.8);

    doc.text("COMMON SEAL", margin + 2, y + 4);

    doc.text(
        `For ${companyName}`,
        margin + contentWidth - 2,
        y + 4,
        { align: "right" },
    );

    if (seal) {
        try {
            doc.addImage(
                seal,
                seal.startsWith("data:image/png") ? "PNG" : "JPEG",
                margin + 5,
                y + 5,
                20,
                17,
                undefined,
                "FAST",
            );
        } catch (error) {
            console.error("Failed to add company seal:", error);
        }
    }

    if (signature) {
        try {
            doc.addImage(
                signature,
                signature.startsWith("data:image/png") ? "PNG" : "JPEG",
                margin + contentWidth - 38,
                y + 4,
                25,
                13,
                undefined,
                "FAST",
            );
        } catch (error) {
            console.error("Failed to add company signature:", error);
        }
    }

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.15);

    doc.line(
        margin + contentWidth - 43,
        y + 20,
        margin + contentWidth - 2,
        y + 20,
    );

    doc.setFont("helvetica", "normal");
    doc.setFontSize(5.5);

    doc.text(
        "Authorized Signatory",
        margin + contentWidth - 2,
        y + 23,
        { align: "right" },
    );

    // --------------------------------------------------
    // 9. COMPLETE PAGE OUTER BORDER
    // --------------------------------------------------

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.4);

    doc.rect(
        3,
        3,
        pageWidth - 6,
        pageHeight - 6,
    );

    return doc.output("blob");
}

export async function downloadProformaInvoicePdf(
    values: ProformaInvoiceFormSubmitValues,
    invoiceNumber: string,
    companyConfig: CompanyConfig | null,
): Promise<void> {
    const blob = await generateProformaInvoicePdfBlob(
        values,
        invoiceNumber,
        companyConfig,
    );

    const url = window.URL.createObjectURL(blob);
    const anchor = document.createElement("a");

    anchor.href = url;
    anchor.download = `${invoiceNumber.replaceAll("/", "-")}.pdf`;

    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    window.URL.revokeObjectURL(url);
}
