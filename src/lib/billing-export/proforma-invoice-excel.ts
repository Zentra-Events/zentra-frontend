
import ExcelJS from "exceljs";
import type { ProformaInvoiceFormSubmitValues } from "@/components/billing/proforma-invoice-form";
import { downloadBlob } from "@/lib/document-export/download";

type CompanyConfig = Record<string, unknown>;

const BORDER: Partial<ExcelJS.Borders> = {
    top: { style: "thin" },
    left: { style: "thin" },
    bottom: { style: "thin" },
    right: { style: "thin" },
};

const CURRENCY_FORMAT = '"₹" #,##0.00';

const formatDate = (value: string): string => {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return value;

    return date.toLocaleDateString("en-IN");
};

const getCompanyText = (
    config: CompanyConfig,
    key: string,
): string => {
    const value = config[key];
    return typeof value === "string" ? value : "";
};

const getValue = (value: unknown): string =>
    value === null || value === undefined ? "" : String(value);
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
async function loadExcelImage(
    path: string,
): Promise<{
    base64: string;
    extension: "png" | "jpeg";
} | null> {
    if (!path) return null;

    try {
        const response = await fetch(path);

        if (!response.ok) return null;

        const blob = await response.blob();

        const base64 = await new Promise<string | null>((resolve) => {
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

        if (!base64) return null;

        const extension = blob.type.toLowerCase().includes("png")
            ? "png"
            : "jpeg";

        return { base64, extension };
    } catch (error) {
        console.error("Failed to load Excel image:", error);
        return null;
    }
}

// ExcelJS image anchor helper
const excelAnchor = (col: number, row: number): ExcelJS.Anchor =>
    ({ col, row }) as ExcelJS.Anchor;

export async function generateProformaInvoiceExcelBuffer(
    values: ProformaInvoiceFormSubmitValues,
    invoiceNumber: string,
    companyConfig: CompanyConfig,
): Promise<ArrayBuffer> {
    const workbook = new ExcelJS.Workbook();

    workbook.creator = "Zentra";
    workbook.subject = "Proforma Invoice";
    workbook.title = invoiceNumber;

    const sheet = workbook.addWorksheet("Proforma Invoice", {
        views: [{ showGridLines: false }],
        pageSetup: {
            orientation: "landscape",
            paperSize: 9,
            fitToPage: true,
            fitToWidth: 1,
            fitToHeight: 0,
            margins: {
                left: 0.25,
                right: 0.25,
                top: 0.4,
                bottom: 0.4,
                header: 0.1,
                footer: 0.1,
            },
        },
    });

    // --------------------------------------------------
    // COLUMN WIDTHS
    // --------------------------------------------------

    sheet.columns = [
        { width: 9 },  // A - Serial Number
        { width: 30 }, // B - Description
        { width: 14 }, // C - SAC / HSN
        { width: 10 }, // D - Quantity
        { width: 10 }, // E - Unit
        { width: 15 }, // F - Rate
        { width: 15 }, // G - Amount
        { width: 15 }, // H - Discount
        { width: 17 }, // I - Taxable Amount
        { width: 17 }, // J - Total
    ];

    const details = values.details;
    const breakup = values.breakup;

    const companyName =
        getCompanyText(companyConfig, "companyName") || "Company";

    const companyAddress = getCompanyText(companyConfig, "address");
    const companyPhone = getCompanyText(companyConfig, "phone");
    const companyWebsite = getCompanyText(companyConfig, "website");
    const companyPan = getCompanyText(companyConfig, "pan");
    const companyGstin = getCompanyText(companyConfig, "gstin");

    const logoPath = getCompanyText(companyConfig, "logo");
    const sealPath = getCompanyText(companyConfig, "seal");
    const signaturePath = getCompanyText(companyConfig, "signature");

    const [logo, seal, signature] = await Promise.all([
        loadExcelImage(logoPath),
        loadExcelImage(sealPath),
        loadExcelImage(signaturePath),
    ]);

    const applyBorder = (row: number, startCol = 1, endCol = 10) => {
        for (let col = startCol; col <= endCol; col++) {
            sheet.getCell(row, col).border = BORDER;
        }
    };

    const styleHeading = (
        row: number,
        startCol = 1,
        endCol = 10,
    ) => {
        for (let col = startCol; col <= endCol; col++) {
            const cell = sheet.getCell(row, col);

            cell.fill = {
                type: "pattern",
                pattern: "solid",
                fgColor: { argb: "FFE6E0F8" },
            };

            cell.border = BORDER;
            cell.alignment = {
                vertical: "middle",
            };
        }
    };

    // --------------------------------------------------
    // 1. COMPANY HEADER - ADDRESS LEFT, LOGO RIGHT
    // --------------------------------------------------

    sheet.mergeCells("A1:H1");
    sheet.mergeCells("A2:H2");
    sheet.mergeCells("A3:H3");
    sheet.mergeCells("A4:H4");
    sheet.mergeCells("A5:H5");

    sheet.getCell("A1").value = companyName;
    sheet.getCell("A1").font = {
        bold: true,
        size: 17,
    };

    sheet.getCell("A1").alignment = {
        horizontal: "left",
        vertical: "middle",
    };

    sheet.getCell("A2").value = companyAddress;
    sheet.getCell("A2").alignment = {
        horizontal: "left",
        vertical: "middle",
        wrapText: true,
    };

    sheet.getCell("A3").value = [
        companyPhone ? `Tel: ${companyPhone}` : "",
        companyWebsite,
    ]
        .filter(Boolean)
        .join(" | ");

    sheet.getCell("A4").value = `PAN: ${companyPan}`;
    sheet.getCell("A5").value = `GSTIN: ${companyGstin}`;

    for (const address of ["A2", "A3", "A4", "A5"]) {
        sheet.getCell(address).font = { size: 10 };
        sheet.getCell(address).alignment = {
            horizontal: "left",
            vertical: "middle",
            wrapText: true,
        };
    }

    sheet.getRow(1).height = 28;
    sheet.getRow(2).height = 25;
    sheet.getRow(3).height = 20;
    sheet.getRow(4).height = 18;
    sheet.getRow(5).height = 18;

    sheet.mergeCells("I1:J5");

    if (logo) {
        const imageId = workbook.addImage({
            base64: logo.base64,
            extension: logo.extension,
        });

        sheet.addImage(imageId, {
            tl: excelAnchor(8.25, 0.25),
            br: excelAnchor(9.75, 4.75),
            editAs: "oneCell",
        });
    }

    // --------------------------------------------------
    // 2. PROFORMA INVOICE TITLE
    // --------------------------------------------------

    sheet.mergeCells("A7:J7");

    const titleCell = sheet.getCell("A7");

    titleCell.value = "PROFORMA INVOICE";
    titleCell.font = {
        bold: true,
        size: 16,
    };

    titleCell.alignment = {
        horizontal: "center",
        vertical: "middle",
    };

    titleCell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFE6E0F8" },
    };

    styleHeading(7);
    sheet.getRow(7).height = 32;

    let rowIndex = 9;

    // --------------------------------------------------
    // HELPER - SECTION HEADING
    // --------------------------------------------------

    const addSectionHeading = (heading: string) => {
        sheet.mergeCells(rowIndex, 1, rowIndex, 10);

        const cell = sheet.getCell(rowIndex, 1);

        cell.value = heading;
        cell.font = {
            bold: true,
            size: 11,
        };

        cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFE6E0F8" },
        };

        cell.border = BORDER;
        cell.alignment = {
            vertical: "middle",
        };

        sheet.getRow(rowIndex).height = 23;

        rowIndex++;
    };

    // --------------------------------------------------
    // HELPER - TWO-SIDED DETAIL ROW
    // --------------------------------------------------

    const addDualDetailRow = (
        leftLabel: string,
        leftValue: unknown,
        rightLabel: string,
        rightValue: unknown,
    ) => {
        sheet.mergeCells(rowIndex, 1, rowIndex, 2);
        sheet.mergeCells(rowIndex, 3, rowIndex, 5);
        sheet.mergeCells(rowIndex, 6, rowIndex, 7);
        sheet.mergeCells(rowIndex, 8, rowIndex, 10);

        sheet.getCell(rowIndex, 1).value = leftLabel;
        sheet.getCell(rowIndex, 1).font = { bold: true };

        sheet.getCell(rowIndex, 3).value = getValue(leftValue);

        sheet.getCell(rowIndex, 6).value = rightLabel;
        sheet.getCell(rowIndex, 6).font = { bold: true };

        sheet.getCell(rowIndex, 8).value = getValue(rightValue);

        for (let col = 1; col <= 10; col++) {
            const cell = sheet.getCell(rowIndex, col);

            cell.border = BORDER;
            cell.alignment = {
                vertical: "middle",
                wrapText: true,
            };
        }

        sheet.getRow(rowIndex).height = 23;
        rowIndex++;
    };

    // --------------------------------------------------
    // 3. PROFORMA INVOICE DETAILS
    // --------------------------------------------------

    addSectionHeading("PROFORMA INVOICE DETAILS");

    addDualDetailRow(
        "Invoice Number",
        invoiceNumber,
        "Invoice Date",
        formatDate(details.invoiceDate),
    );

    addDualDetailRow(
        "Status",
        details.status,
        "Estimate Number",
        values.estimateNo,
    );

    addDualDetailRow(
        "Place of Supply",
        details.state,
        "State Code",
        details.stateCode,
    );

    addDualDetailRow(
        "Customer Type",
        details.customerType,
        "Reverse Charge",
        "No",
    );

    addDualDetailRow(
        "SEZ",
        details.isSez ? "Yes" : "No",
        "",
        "",
    );

    rowIndex++;

    // --------------------------------------------------
    // 4. BILL TO PARTY
    // --------------------------------------------------

    addSectionHeading("BILL TO PARTY");

    addDualDetailRow(
        "Client Name",
        details.clientName,
        "Contact Person",
        details.contact,
    );

    addDualDetailRow(
        "Phone",
        details.phone,
        "PAN",
        details.pan,
    );

    addDualDetailRow(
        "GSTIN",
        details.gst,
        "State",
        details.state,
    );

    addDualDetailRow(
        "State Code",
        details.stateCode,
        "",
        "",
    );

    sheet.mergeCells(rowIndex, 1, rowIndex, 2);
    sheet.mergeCells(rowIndex, 3, rowIndex, 10);

    sheet.getCell(rowIndex, 1).value = "Billing Address";
    sheet.getCell(rowIndex, 1).font = { bold: true };
    sheet.getCell(rowIndex, 3).value = getValue(details.billingAddress);

    applyBorder(rowIndex);

    for (let col = 1; col <= 10; col++) {
        sheet.getCell(rowIndex, col).alignment = {
            vertical: "middle",
            wrapText: true,
        };
    }

    sheet.getRow(rowIndex).height = 35;
    rowIndex += 2;

    // --------------------------------------------------
    // 5. ITEM TABLE
    // --------------------------------------------------

    const headers = [
        "Sl. No.",
        "Description",
        "SAC / HSN",
        "Quantity",
        "Unit",
        "Rate",
        "Amount",
        "Discount",
        "Taxable Amount",
        "Total",
    ];

    headers.forEach((header, index) => {
        const cell = sheet.getCell(rowIndex, index + 1);

        cell.value = header;
        cell.font = {
            bold: true,
            size: 10,
        };

        cell.alignment = {
            horizontal: "center",
            vertical: "middle",
            wrapText: true,
        };

        cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFE6E0F8" },
        };

        cell.border = BORDER;
    });

    sheet.getRow(rowIndex).height = 32;
    rowIndex++;

    values.items.forEach((item, index) => {
        const excelRow = sheet.getRow(rowIndex);

        excelRow.values = [
            index + 1,
            item.name || "",
            item.sacHsnCode ?? "",
            Number(item.quantity ?? 0),
            item.unit ?? "",
            Number(item.rate ?? 0),
            Number(item.amount ?? 0),
            Number(item.discount ?? 0),
            Number(item.taxableValue ?? item.amount ?? 0),
            Number(item.total ?? item.amount ?? 0),
        ];

        for (let col = 1; col <= 10; col++) {
            const cell = excelRow.getCell(col);

            cell.border = BORDER;
            cell.alignment = {
                vertical: "middle",
                horizontal:
                    col === 1 || col === 4 || col === 5
                        ? "center"
                        : col >= 6
                          ? "right"
                          : "left",
                wrapText: true,
            };
        }

        for (const col of [6, 7, 8, 9, 10]) {
            excelRow.getCell(col).numFmt = CURRENCY_FORMAT;
        }

        excelRow.height = 28;
        rowIndex++;
    });

    if (values.items.length === 0) {
        sheet.mergeCells(rowIndex, 2, rowIndex, 10);
        sheet.getCell(rowIndex, 2).value = "No items available";

        applyBorder(rowIndex);
        sheet.getRow(rowIndex).height = 24;
        rowIndex++;
    }

    rowIndex++;

    // --------------------------------------------------
    // 6. INVOICE SUMMARY
    // --------------------------------------------------

    addSectionHeading("INVOICE SUMMARY");

    const summaryRows: [string, number][] = [
        ["Item Total", breakup.itemTotal],
        ["Discount", breakup.discount],
        ["Taxable Amount", breakup.taxableAmount],
    ];

    if (breakup.cgstAmount > 0) {
        summaryRows.push([
            `CGST (${Number(breakup.cgstPercent.toFixed(2))}%)`,
            breakup.cgstAmount,
        ]);
    }

    if (breakup.sgstAmount > 0) {
        summaryRows.push([
            `SGST (${Number(breakup.sgstPercent.toFixed(2))}%)`,
            breakup.sgstAmount,
        ]);
    }

    if (breakup.igstAmount > 0) {
        summaryRows.push([
            `IGST (${Number(breakup.igstPercent.toFixed(2))}%)`,
            breakup.igstAmount,
        ]);
    }

    summaryRows.push(
        ["Total GST", breakup.gstAmount],
        ["Total Amount After Tax", breakup.finalAmount],
         ["Amount Payable", breakup.finalAmount],
    );

    summaryRows.forEach(([label, amount]) => {
        sheet.mergeCells(rowIndex, 1, rowIndex, 8);

        const labelCell = sheet.getCell(rowIndex, 1);
        labelCell.value = label;
        labelCell.font = { bold: true };

        const amountCell = sheet.getCell(rowIndex, 9);
        amountCell.value = amount;
        amountCell.numFmt = CURRENCY_FORMAT;
        amountCell.alignment = {
            horizontal: "right",
            vertical: "middle",
        };

        sheet.getCell(rowIndex, 10).border = BORDER;

        const isTotal =
            label === "Total Amount After Tax" ||
            label === "Amount Requested";

        for (let col = 1; col <= 10; col++) {
            const cell = sheet.getCell(rowIndex, col);

            cell.border = BORDER;

            if (isTotal) {
                cell.font = { bold: true };

                cell.fill = {
                    type: "pattern",
                    pattern: "solid",
                    fgColor: { argb: "FFE6E0F8" },
                };
            }
        }

        sheet.getRow(rowIndex).height = 23;
        rowIndex++;
    });

    rowIndex += 2;
// Amount in Words
sheet.mergeCells(rowIndex, 1, rowIndex, 10);

const wordsCell = sheet.getCell(rowIndex, 1);
wordsCell.value = `Amount in Words: ${numberToWords(breakup.finalAmount)}`;
wordsCell.font = {
    bold: true,
    size: 10,
};
wordsCell.alignment = {
    vertical: "middle",
    wrapText: true,
};
wordsCell.border = BORDER;

sheet.getRow(rowIndex).height = 30;
rowIndex += 2;
    // --------------------------------------------------
    // 7. BANK DETAILS AND PAYMENT DETAILS
    // --------------------------------------------------

    addSectionHeading("BANK AND PAYMENT DETAILS");

    sheet.mergeCells(rowIndex, 1, rowIndex, 5);
    sheet.mergeCells(rowIndex, 6, rowIndex, 10);

    sheet.getCell(rowIndex, 1).value = "BANK DETAILS";
    sheet.getCell(rowIndex, 6).value = "PAYMENT DETAILS";

    for (const col of [1, 6]) {
        sheet.getCell(rowIndex, col).font = { bold: true };
        sheet.getCell(rowIndex, col).fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFE6E0F8" },
        };
    }

    applyBorder(rowIndex);
    rowIndex++;

    const bankDetails: [string, unknown][] = [
        ["Bank Name", details.bankName],
        ["Account Number", details.accountNumber],
        ["IFSC Code", details.ifscCode],
        ["Branch", details.branch],
    ];

    bankDetails.forEach(([label, value], index) => {
        sheet.mergeCells(rowIndex, 1, rowIndex, 2);
        sheet.mergeCells(rowIndex, 3, rowIndex, 5);
        sheet.mergeCells(rowIndex, 6, rowIndex, 10);

        sheet.getCell(rowIndex, 1).value = label;
        sheet.getCell(rowIndex, 1).font = { bold: true };

        sheet.getCell(rowIndex, 3).value = getValue(value);

        if (index === 0) {
    sheet.getCell(rowIndex, 6).value =
        "Kindly arrange payment as per the Proforma Invoice.";
} else if (index === 1) {
    sheet.getCell(rowIndex, 6).value = "Amount Payable";
    sheet.getCell(rowIndex, 6).font = { bold: true };

    sheet.getCell(rowIndex, 8).value = breakup.finalAmount;
    sheet.getCell(rowIndex, 8).numFmt = CURRENCY_FORMAT;
    sheet.getCell(rowIndex, 8).font = { bold: true };
    sheet.getCell(rowIndex, 8).alignment = {
        horizontal: "right",
        vertical: "middle",
    };
}
   applyBorder(rowIndex);

        for (let col = 1; col <= 10; col++) {
            sheet.getCell(rowIndex, col).alignment = {
                vertical: "middle",
                wrapText: true,
            };
        }

        sheet.getRow(rowIndex).height = index === 1 ? 28 : 22;
        rowIndex++;
    });

    rowIndex += 2;



    // --------------------------------------------------
    // 9. COMPANY SEAL AND SIGNATURE
    // --------------------------------------------------

    const signatureRow = rowIndex;

    // Merge each row separately to avoid overlapping merged cells.
    for (let row = signatureRow; row <= signatureRow + 5; row++) {
        sheet.mergeCells(row, 1, row, 5);
        sheet.mergeCells(row, 6, row, 10);
    }

    sheet.getCell(signatureRow, 1).value = "COMMON SEAL";
    sheet.getCell(signatureRow, 1).font = {
        bold: true,
        size: 10,
    };

    sheet.getCell(signatureRow, 6).value = `For ${companyName}`;
    sheet.getCell(signatureRow, 6).font = {
        bold: true,
        size: 10,
    };

    sheet.getCell(signatureRow, 1).alignment = {
        vertical: "top",
        horizontal: "left",
    };

    sheet.getCell(signatureRow, 6).alignment = {
        vertical: "top",
        horizontal: "right",
    };

    for (let row = signatureRow; row <= signatureRow + 5; row++) {
        for (let col = 1; col <= 10; col++) {
            sheet.getCell(row, col).border = BORDER;
        }

        sheet.getRow(row).height = 19;
    }

    if (seal) {
        const sealId = workbook.addImage({
            base64: seal.base64,
            extension: seal.extension,
        });

        sheet.addImage(sealId, {
            tl: excelAnchor(1.3, signatureRow + 0.7),
            br: excelAnchor(3.3, signatureRow + 5.3),
            editAs: "oneCell",
        });
    }

    if (signature) {
        const signatureId = workbook.addImage({
            base64: signature.base64,
            extension: signature.extension,
        });

        sheet.addImage(signatureId, {
            tl: excelAnchor(7.1, signatureRow + 0.7),
            br: excelAnchor(9.3, signatureRow + 3.8),
            editAs: "oneCell",
        });
    }

    sheet.getCell(signatureRow + 4, 6).value =
        "Authorized Signatory";

    sheet.getCell(signatureRow + 4, 6).font = {
        size: 9,
    };

    sheet.getCell(signatureRow + 4, 6).alignment = {
        horizontal: "right",
        vertical: "middle",
    };

    const lastRow = signatureRow + 5;


    // --------------------------------------------------
    // 10. COMPLETE OUTER BORDER
    // --------------------------------------------------

    for (let col = 1; col <= 10; col++) {
        sheet.getCell(1, col).border = {
            ...sheet.getCell(1, col).border,
            top: { style: "medium" },
        };

        sheet.getCell(lastRow, col).border = {
            ...sheet.getCell(lastRow, col).border,
            bottom: { style: "medium" },
        };
    }

    for (let row = 1; row <= lastRow; row++) {
        sheet.getCell(row, 1).border = {
            ...sheet.getCell(row, 1).border,
            left: { style: "medium" },
        };

        sheet.getCell(row, 10).border = {
            ...sheet.getCell(row, 10).border,
            right: { style: "medium" },
        };
    }

    sheet.getColumn(1).alignment = {
        vertical: "middle",
    };

    // --------------------------------------------------
    // 11. PRINT SETTINGS
    // --------------------------------------------------

    sheet.pageSetup.printArea = `A1:J${lastRow}`;
    sheet.pageSetup.horizontalCentered = true;

    const buffer = await workbook.xlsx.writeBuffer();

    return buffer as ArrayBuffer;
}

export async function downloadProformaInvoiceExcel(
    values: ProformaInvoiceFormSubmitValues,
    invoiceNumber: string,
    companyConfig: CompanyConfig,
): Promise<void> {
    const buffer = await generateProformaInvoiceExcelBuffer(
        values,
        invoiceNumber,
        companyConfig,
    );

    const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    const safeInvoiceNumber = invoiceNumber.replaceAll("/", "-");

    downloadBlob(blob, `${safeInvoiceNumber}.xlsx`);
}
