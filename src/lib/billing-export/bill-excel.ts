
import ExcelJS from "exceljs";
import {
    buildBillDocumentModel,
    type BillDocumentConfig,
} from "./bill-document";
import { downloadBlob } from "@/lib/document-export/download";
import { formatShortDate } from "../utils/date";
const BORDER: Partial<ExcelJS.Borders> = {
    top: { style: "thin" },
    left: { style: "thin" },
    bottom: { style: "thin" },
    right: { style: "thin" },
};


async function loadExcelImage(imagePath: string): Promise<{
    base64: string;
    extension: "png" | "jpeg";
}> {
    const response = await fetch(imagePath);

    if (!response.ok) {
        throw new Error("Failed to load company logo");
    }

    const blob = await response.blob();

    const dataUrl: string = await new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onloadend = () => {
            if (typeof reader.result === "string") {
                resolve(reader.result);
            } else {
                reject(new Error("Failed to read company logo"));
            }
        };

        reader.onerror = () => reject(new Error("Failed to read company logo"));

        reader.readAsDataURL(blob);
    });

    const extension = blob.type.toLowerCase().includes("png")
        ? "png"
        : "jpeg";

    return {
        base64: dataUrl,
        extension,
    };
}


export async function generateBillExcelBuffer(
    config: BillDocumentConfig,
): Promise<ArrayBuffer> {
    const model = buildBillDocumentModel(config);
    const isCreditNote = config.title === "Credit Note";
    const workbook = new ExcelJS.Workbook();

    workbook.creator = "Zentra";

    const sheet = workbook.addWorksheet("Client Bill", {
        views: [{ showGridLines: true }],
    });


sheet.views = [{ showGridLines: false }];

// Company logo
if (model.logo) {
    try {
        const logoImage = await loadExcelImage(model.logo);

        const imageId = workbook.addImage({
            base64: logoImage.base64,
            extension: logoImage.extension,
        });

       sheet.addImage(imageId, "A1:C5");
    } catch (error) {
        console.error("Failed to add company logo to Excel:", error);
    }
}


  
sheet.columns = [
    { width: 8 },   // Sl. No.
    { width: 32 },  // Description
    { width: 14 },  // SAC / HSN
    { width: 10 },  // Quantity
    { width: 10 },  // Unit
    { width: 14 },  // Rate
    { width: 12 },  // Discount
    { width: 16 },  // Taxable Value
    { width: 16 },  // Total
];


// Company header
sheet.mergeCells("D1:I1");
sheet.getCell("D1").value = model.issuer?.companyName ?? "";
sheet.getCell("D1").font = {
    bold: true,
    size: 16,
};
sheet.getCell("D1").alignment = {
    horizontal: "center",
    vertical: "middle",
    wrapText: true,
};

sheet.mergeCells("D2:I3");
sheet.getCell("D2").value = model.issuer?.address ?? "";
sheet.getCell("D2").alignment = {
    horizontal: "center",
    vertical: "middle",
    wrapText: true,
};

sheet.mergeCells("D4:I4");
sheet.getCell("D4").value = [
    model.issuer?.phone,
    model.issuer?.email,
].filter(Boolean).join(" | ");

sheet.getCell("D4").alignment = {
    horizontal: "center",
    vertical: "middle",
    wrapText: true,
};

sheet.getRow(1).height = 30;
sheet.getRow(2).height = 24;
sheet.getRow(3).height = 24;
sheet.getRow(4).height = 24;


   // Invoice title
sheet.mergeCells("A6:I6");

const titleCell = sheet.getCell("A6");
titleCell.value = isCreditNote ? "CREDIT NOTE" : "TAX INVOICE";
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

sheet.getRow(6).height = 32;

   let rowIndex = 7;

// Invoice details heading
sheet.mergeCells(rowIndex, 1, rowIndex, 9);
sheet.getCell(rowIndex, 1).value = "INVOICE DETAILS";
sheet.getCell(rowIndex, 1).font = { bold: true, size: 11 };
sheet.getCell(rowIndex, 1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE6E0F8" },
};
sheet.getRow(rowIndex).height = 24;

rowIndex++;

// Invoice details
const invoiceDetails = isCreditNote
    ? [
          ["Credit Note Number", model.billNumber ?? ""],
          ["Credit Note Date", formatShortDate(model.billDate) || ""],
          ["Against Invoice Number", model.invoiceDetails?.invoiceNumber ?? ""],
          [
              "Original Invoice Date",
              formatShortDate(model.invoiceDetails?.invoiceDate) || "",
          ],
          [
              "Date of Supply",
              formatShortDate(model.invoiceDetails?.dateOfSupply) || "",
          ],
          [
              "Reason for Credit Note",
              model.meta.find(entry => entry.label === "Reason")?.value ?? "",
          ],
          [
              "Place of Supply",
              model.invoiceDetails?.placeOfSupply ?? "",
          ],
          [
              "Reverse Charge",
              model.invoiceDetails?.reverseCharge === true ? "Yes" : "No",
          ],
          ["State", model.invoiceDetails?.state ?? ""],
          ["State Code", model.invoiceDetails?.stateCode ?? ""],
          ["SEZ", model.invoiceDetails?.sez ?? ""],
      ]
    : [
          ["Invoice Number", model.invoiceDetails?.invoiceNumber ?? model.billNumber ?? ""],
          ["Invoice Date", model.invoiceDetails?.invoiceDate ?? model.billDate ?? ""],
          ["Date of Supply", model.invoiceDetails?.dateOfSupply ?? ""],
          ["Place of Supply", model.invoiceDetails?.placeOfSupply ?? ""],
          ["Reverse Charge Applicable", model.invoiceDetails?.reverseCharge === true ? "Yes" : "No"],
          ["State", model.invoiceDetails?.state ?? ""],
          ["State Code", model.invoiceDetails?.stateCode ?? ""],
          ["SEZ", model.invoiceDetails?.sez ?? ""],
      ];

for (const [label, value] of invoiceDetails) {
    sheet.mergeCells(rowIndex, 1, rowIndex, 2);
    sheet.getCell(rowIndex, 1).value = label;
    sheet.getCell(rowIndex, 1).font = { bold: true };

    sheet.mergeCells(rowIndex, 3, rowIndex, 9);
    sheet.getCell(rowIndex, 3).value = value;

    for (let col = 1; col <= 9; col++) {
        sheet.getCell(rowIndex, col).border = BORDER;
        sheet.getCell(rowIndex, col).alignment = {
            vertical: "middle",
            wrapText: true,
        };
    }

    rowIndex++;
}



rowIndex++;

// Bill To Party section
sheet.mergeCells(rowIndex, 1, rowIndex, 9);

sheet.getCell(rowIndex, 1).value = "BILL TO PARTY";
sheet.getCell(rowIndex, 1).font = {
    bold: true,
    size: 11,
};
sheet.getCell(rowIndex, 1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE6E0F8" },
};

sheet.getRow(rowIndex).height = 24;

rowIndex++;

const partyDetails = [
    ["Client Name", model.billTo?.name ?? ""],
    ["GSTIN", model.billTo?.gstin ?? ""],
    ["PAN", model.billTo?.pan ?? ""],
];

const addressStartRow = rowIndex;
const addressEndRow = rowIndex + 2;

// Left side: Client Name, GSTIN and PAN
for (let i = 0; i < partyDetails.length; i++) {
    const currentRow = rowIndex + i;

    sheet.mergeCells(currentRow, 1, currentRow, 2);
    sheet.getCell(currentRow, 1).value = partyDetails[i][0];
    sheet.getCell(currentRow, 1).font = { bold: true };

    sheet.mergeCells(currentRow, 3, currentRow, 4);
    sheet.getCell(currentRow, 3).value = partyDetails[i][1];

    sheet.getRow(currentRow).height = 30;
}

// Right side: One single Billing Address box
sheet.mergeCells(addressStartRow, 5, addressEndRow, 9);

const addressCell = sheet.getCell(addressStartRow, 6);

addressCell.value = {
    richText: [
        {
            text: "Billing Address: ",
            font: { bold: true },
        },
        {
            text: model.billTo?.address ?? "",
            font: { bold: false },
        },
    ],
};

addressCell.alignment = {
    vertical: "top",
    horizontal: "left",
    wrapText: true,
    indent: 1,
};

// Apply borders to all cells in the section
for (let row = addressStartRow; row <= addressEndRow; row++) {
    for (let col = 1; col <= 9; col++) {
        sheet.getCell(row, col).border = BORDER;
    }
}

// Explicitly apply the outer border to the Billing Address area
for (let col = 5; col <= 9; col++) {
    sheet.getCell(addressStartRow, col).border = {
        ...sheet.getCell(addressStartRow, col).border,
        top: { style: "thin" },
    };

    sheet.getCell(addressEndRow, col).border = {
        ...sheet.getCell(addressEndRow, col).border,
        bottom: { style: "thin" },
    };
}

for (let row = addressStartRow; row <= addressEndRow; row++) {
    sheet.getCell(row, 5).border = {
        ...sheet.getCell(row, 5).border,
        left: { style: "thin" },
    };

    sheet.getCell(row, 9).border = {
        ...sheet.getCell(row, 9).border,
        right: { style: "thin" },
    };
}

// Move to the next section
rowIndex = addressEndRow + 1;
// Table header
   const excelColumns = [
    "Sl. No.",
    "Description",
    "SAC / HSN",
    "Quantity",
    "Unit",
    "Rate",
    "Discount",
    "Taxable Value",
    "Total",
];

excelColumns.forEach((header, index) => {
    const cell = sheet.getCell(rowIndex, index + 1);
    cell.value = header;
    cell.font = { bold: true };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFE6E0F8" },
    };
    cell.border = BORDER;
});

sheet.getRow(rowIndex).height = 24;
rowIndex++;

    sheet.getRow(rowIndex).height = 24;
    rowIndex++;

 
// Bill items
for (const row of model.rows) {
    if (row.type !== "item") continue;

    const item = row.item;
    const excelRow = sheet.getRow(rowIndex);

    
excelRow.values = [
    row.serial,
    item.name + (item.details ? `\n${item.details}` : ""),
    item.sacHsnCode ?? "",
    item.quantity,
    item.unit,
    item.rate,
    item.discount ?? 0,
    item.taxableValue ?? item.amount,
    item.total ?? item.amount,
];


   
for (let col = 1; col <= 9; col++) {
    const cell = excelRow.getCell(col);

    cell.border = BORDER;
    cell.alignment = {
        vertical: "middle",
        horizontal: col === 1 || col === 4
            ? "center"
            : col >= 6
              ? "right"
              : "left",
        wrapText: true,
    };
}


    
for (const col of [6, 7, 8, 9]) {
    excelRow.getCell(col).numFmt = "#,##0.00";
}


    excelRow.height = 38;
    rowIndex++;
}


  

// Summary
for (const summary of model.summary) {
    const excelRow = sheet.getRow(rowIndex);

    sheet.mergeCells(rowIndex, 1, rowIndex, 9);

    excelRow.getCell(1).value = summary.label;
    excelRow.getCell(1).font = { bold: true };

    excelRow.getCell(9).value = summary.value;
    excelRow.getCell(9).numFmt = "#,##0.00";
    excelRow.getCell(9).alignment = {
        horizontal: "right",
        vertical: "middle",
    };

    for (let col = 1; col <= 9; col++) {
        const cell = excelRow.getCell(col);

        cell.border = BORDER;

        cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: {
                argb:
                    summary.variant === "total" ||
                    summary.variant === "outstanding"
                        ? "FFB4C6E7"
                        : summary.variant === "deduction"
                          ? "FFFFF2CC"
                          : "FFE6E0F8",
            },
        };
    }

    rowIndex++;
}

// Amount in Words
rowIndex++;

sheet.mergeCells(rowIndex, 1, rowIndex, 9);

const amountCell = sheet.getCell(rowIndex, 1);
amountCell.value = `Amount in words: ${model.amountInWords}`;
amountCell.font = { bold: true };
amountCell.alignment = {
    wrapText: true,
    vertical: "middle",
};

for (let col = 1; col <= 9; col++) {
    sheet.getCell(rowIndex, col).border = BORDER;
}

sheet.getRow(rowIndex).height = 32;

// Bank Details and Terms & Conditions headings
rowIndex += 2;

// Bank Details heading: A–D
sheet.mergeCells(rowIndex, 1, rowIndex, 4);

sheet.getCell(rowIndex, 1).value = "BANK DETAILS";
sheet.getCell(rowIndex, 1).font = { bold: true, size: 11 };
sheet.getCell(rowIndex, 1).alignment = {
    vertical: "middle",
    horizontal: "center",
};

sheet.getCell(rowIndex, 1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE6E0F8" },
};

// Terms heading: E-I
sheet.mergeCells(rowIndex, 5, rowIndex, 9);

sheet.getCell(rowIndex, 6).value = "TERMS & CONDITIONS";
sheet.getCell(rowIndex, 6).font = { bold: true, size: 11 };
sheet.getCell(rowIndex, 6).alignment = {
    vertical: "middle",
    horizontal: "center",
};

sheet.getCell(rowIndex, 6).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE6E0F8" },
};

// Give both heading boxes complete borders
for (let col = 1; col <= 9; col++) {
    sheet.getCell(rowIndex, col).border = BORDER;
}

sheet.getRow(rowIndex).height = 26;

rowIndex++;

const bankDetails = [
    ["Bank Name", model.footer?.bankName ?? ""],
    ["Account Number", model.footer?.accountNumber ?? ""],
    ["IFSC", model.footer?.ifsc ?? ""],
    ["Branch", model.footer?.branch ?? ""],
];

const terms = model.footer?.termsAndConditions ?? [];

const maxRows = Math.max(bankDetails.length, terms.length);

for (let i = 0; i < maxRows; i++) {
   // Bank Details: A–D
if (bankDetails[i]) {
    sheet.mergeCells(rowIndex, 1, rowIndex, 2);

    sheet.getCell(rowIndex, 1).value = bankDetails[i][0];
    sheet.getCell(rowIndex, 1).font = { bold: true };

    sheet.mergeCells(rowIndex, 3, rowIndex, 4);
    sheet.getCell(rowIndex, 3).value = bankDetails[i][1];
}

// Terms & Conditions: E–I
if (terms[i]) {
    sheet.mergeCells(rowIndex, 5, rowIndex, 9);
    sheet.getCell(rowIndex, 5).value = `${i + 1}. ${terms[i]}`;
}

    // Borders around both separate sections
    for (let col = 1; col <= 9; col++) {
        const cell = sheet.getCell(rowIndex, col);

        cell.border = BORDER;
        cell.alignment = {
            vertical: "top",
            wrapText: true,
        };
    }

    sheet.getRow(rowIndex).height = 30;
    rowIndex++;
}
// Common Seal and Authorized Signatory headings
sheet.mergeCells(rowIndex, 1, rowIndex, 4);
sheet.mergeCells(rowIndex, 5, rowIndex, 9);

sheet.getCell(rowIndex, 1).value = "COMMON SEAL";
sheet.getCell(rowIndex, 6).value = "AUTHORIZED SIGNATORY";

for (const col of [1, 5]) {
    sheet.getCell(rowIndex, col).font = {
        bold: true,
        size: 11,
    };

    sheet.getCell(rowIndex, col).alignment = {
        vertical: "middle",
        horizontal: "center",
    };

    sheet.getCell(rowIndex, col).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFE6E0F8" },
    };
}

for (let col = 1; col <= 9; col++) {
    sheet.getCell(rowIndex, col).border = BORDER;
}

sheet.getRow(rowIndex).height = 26;
rowIndex++;

// Image area
const imageStartRow = rowIndex;

for (let i = 0; i < 3; i++) {
    const excelRow = sheet.getRow(rowIndex);

    excelRow.height = 24;

    for (let col = 1; col <= 9; col++) {
        excelRow.getCell(col).border = BORDER;
    }

    rowIndex++;
}

// Add company seal image
if (model.footer?.sealImage) {
    try {
        const sealImage = await loadExcelImage(model.footer.sealImage);

        const sealImageId = workbook.addImage({
            base64: sealImage.base64,
            extension: sealImage.extension,
        });

       sheet.addImage(sealImageId, {
    tl: { col: 1.5, row: imageStartRow - 1 },
    ext: { width: 100, height: 100 },
    editAs: "oneCell",
});
    } catch (error) {
        console.error("Failed to add company seal to Excel:", error);
    }
}

// Add authorized signature image
if (model.footer?.signatureImage) {
    try {
        const signatureImage = await loadExcelImage(
            model.footer.signatureImage,
        );

        const signatureImageId = workbook.addImage({
            base64: signatureImage.base64,
            extension: signatureImage.extension,
        });

        sheet.addImage(signatureImageId, {
    tl: { col: 5.5, row: imageStartRow - 1 },
    ext: { width: 150, height: 65 },
    editAs: "oneCell",
});
    } catch (error) {
        console.error("Failed to add company signature to Excel:", error);
    }
}

// Complete outer border around the entire invoice
const lastInvoiceRow = rowIndex - 1;

for (let col = 1; col <= 9; col++) {
    // Top border
    sheet.getCell(1, col).border = {
        ...sheet.getCell(1, col).border,
        top: { style: "medium" },
    };

    // Bottom border
    sheet.getCell(lastInvoiceRow, col).border = {
        ...sheet.getCell(lastInvoiceRow, col).border,
        bottom: { style: "medium" },
    };
}

for (let row = 1; row <= lastInvoiceRow; row++) {
    // Left border
    sheet.getCell(row, 1).border = {
        ...sheet.getCell(row, 1).border,
        left: { style: "medium" },
    };

    // Right border
    sheet.getCell(row, 9).border = {
        ...sheet.getCell(row, 9).border,
        right: { style: "medium" },
    };
}


const buffer = await workbook.xlsx.writeBuffer();
return buffer;
}


export async function downloadBillExcel(config: BillDocumentConfig) {
    const model = buildBillDocumentModel(config);
    const buffer = await generateBillExcelBuffer(config);

    const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    downloadBlob(blob, `${model.filenameBase}.xlsx`);
}
