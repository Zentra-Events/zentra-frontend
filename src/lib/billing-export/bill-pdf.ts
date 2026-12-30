import { jsPDF } from "jspdf";
import autoTable, { type RowInput } from "jspdf-autotable";
import { formatShortDate } from "../utils/date";
import {
    buildBillDocumentModel,
    formatExportCurrency,
    type BillDocumentConfig,
    type BillDocumentModel,
    type BillExportRow,
    type BillSummaryVariant,
} from "./bill-document";

async function loadImageAsDataUrl(
    imagePath: string
): Promise<{ dataUrl: string; format: "PNG" | "JPEG" }> {
    const response = await fetch(imagePath);

    if (!response.ok) {
        throw new Error("Failed to load company image");
    }

    const blob = await response.blob();

    const format: "PNG" | "JPEG" = blob.type.toLowerCase().includes("png")
        ? "PNG"
        : "JPEG";

    const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();

        reader.onloadend = () => {
            if (typeof reader.result === "string") {
                resolve(reader.result);
            } else {
                reject(new Error("Failed to read company image"));
            }
        };

        reader.onerror = () =>
            reject(new Error("Failed to read company image"));

        reader.readAsDataURL(blob);
    });

    return { dataUrl, format };
}
const PDF_COLORS = {
    titleBg: [231, 231, 231] as [number, number, number],
    headerBg: [230, 224, 248] as [number, number, number],
    totalBg: [180, 198, 231] as [number, number, number],
    subTotalBg: [255, 242, 204] as [number, number, number],
    summaryBg: [244, 244, 244] as [number, number, number],
};

const formatPdfCurrency = (value?: number | null) => formatExportCurrency(Number(value ?? 0));



function summaryFillColor(variant: BillSummaryVariant): [number, number, number] {
    if (variant === "total") return PDF_COLORS.totalBg;
    if (variant === "outstanding") return PDF_COLORS.subTotalBg;
    return PDF_COLORS.summaryBg;
}

function summaryFontStyle(variant: BillSummaryVariant): "bold" | undefined {
    if (variant === "total" || variant === "outstanding") {
        return "bold";
    }

    return undefined;
}

type CellOptions = {
    bold?: boolean;
    fontSize?: number;
    padding?: number;
    align?: "left" | "center" | "right";
    fill?: [number, number, number];
    color?: [number, number, number];
};

function drawCell(
    doc: jsPDF,
    x: number,
    y: number,
    width: number,
    height: number,
    value: string,
    options: CellOptions = {},
) {
    const {
        bold = false,
        fontSize = 7,
        padding = 2,
        align = "left",
        fill,
        color = [0, 0, 0],
    } = options;

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.15);

    if (fill) {
        doc.setFillColor(...fill);
        doc.rect(x, y, width, height, "FD");
    } else {
        doc.rect(x, y, width, height, "S");
    }

    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(fontSize);
    doc.setTextColor(...color);

    const text = value || "";
    const availableWidth = Math.max(width - padding * 2, 2);

    const lines = doc.splitTextToSize(text, availableWidth);

    const lineHeight = fontSize * 0.45;
    const maxLines = Math.max(1, Math.floor((height - padding * 2) / lineHeight));

    const visibleLines = lines.slice(0, maxLines);

    const textX =
        align === "right" ? x + width - padding : align === "center" ? x + width / 2 : x + padding;

    doc.text(visibleLines, textX, y + padding + fontSize * 0.35, { align });
}

function drawSectionHeading(
    doc: jsPDF,
    x: number,
    y: number,
    width: number,
    heading: string,
): number {
    const height = 8;

    drawCell(doc, x, y, width, height, heading, {
        bold: true,
        fontSize: 8,
        padding: 2,
        fill: PDF_COLORS.summaryBg,
    });

    return height;
}

function drawLabeledCell(
    doc: jsPDF,
    x: number,
    y: number,
    width: number,
    height: number,
    label: string,
    value: string,
) {
    const labelWidth = Math.min(35, width * 0.38);

    drawCell(doc, x, y, labelWidth, height, label, {
        bold: true,
        fontSize: 7,
    });

    drawCell(doc, x + labelWidth, y, width - labelWidth, height, value, {
        fontSize: 7,
    });
}

/**
 * Render the complete invoice preview layout into a PDF.
 */
export async function generateBillPdfBlob(
    config: BillDocumentConfig,
    options?: {
        hideCompanyFooter?: boolean;
    },
): Promise<Blob> {
    const model: BillDocumentModel = buildBillDocumentModel(config);
    const isCreditNote = config.title === "Credit Note";

    // Landscape gives the 11-column invoice table enough horizontal space.
    const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
    });

    const margin = 7;

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    const contentWidth = pageWidth - margin * 2;

    let y = margin;

    const ensureSpace = (height: number) => {
        if (y + height > pageHeight - margin) {
            doc.addPage();
            y = margin;
        }
    };

    // --------------------------------------------------
    // 1. COMPANY HEADER
    // --------------------------------------------------

    const companyHeaderHeight = 25;
    const logoColumnWidth = 55;
    const companyColumnWidth = contentWidth - logoColumnWidth;

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.2);

    doc.rect(margin, y, companyColumnWidth, companyHeaderHeight);

    doc.rect(margin + companyColumnWidth, y, logoColumnWidth, companyHeaderHeight);

    const issuer = model.issuer;

    doc.setTextColor(0, 0, 0);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);

    doc.text(issuer?.companyName || "", margin + 4, y + 6);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);

    const issuerAddress = issuer?.address || "";

    if (issuerAddress) {
        doc.text(doc.splitTextToSize(issuerAddress, companyColumnWidth - 8), margin + 4, y + 12);
    }

    const issuerDetails = [
        `GSTIN: ${issuer?.gstin || ""}`,
        `PAN: ${issuer?.pan || ""}`,
        `State: ${issuer?.state || ""}`,
        `State Code: ${issuer?.stateCode || ""}`,
        `Phone: ${issuer?.phone || ""}`,
        `Email: ${issuer?.email || ""}`,
    ];

    doc.setFontSize(6.5);

    issuerDetails.forEach((detail, index) => {
        doc.text(detail, margin + 4, y + 21 + index * 3.2);
    });

    // Match the placeholder visible in BillPreviewModal.
    const logoBoxWidth = 38;
    const logoBoxHeight = 25;

    const logoBoxX = margin + companyColumnWidth + (logoColumnWidth - logoBoxWidth) / 2;

    const logoBoxY = y + (companyHeaderHeight - logoBoxHeight) / 2;

  if (model.logo) {
    try {
        const logoImage = await loadImageAsDataUrl(model.logo);

        doc.addImage(
            logoImage.dataUrl,
            logoImage.format,
            logoBoxX,
            logoBoxY,
            logoBoxWidth,
            logoBoxHeight,
            undefined,
            "FAST",
        );
    } catch (error) {
        console.error("Failed to add company logo to PDF:", error);
    }
}

    y += companyHeaderHeight;

    // --------------------------------------------------
    // 2. INVOICE TITLE
    // --------------------------------------------------
drawCell(
    doc,
    margin,
    y,
    contentWidth,
    10,
    isCreditNote ? "CREDIT NOTE INVOICE" : "INVOICE",
    {
        bold: true,
        fontSize: 12,
        align: "center",
        fill: PDF_COLORS.titleBg,
    },
);

    y += 10;

    // --------------------------------------------------
    // 3. INVOICE DETAILS
    // --------------------------------------------------

    const invoice = model.invoiceDetails;

   
const leftDetails = isCreditNote
    ? [
          {
              label: "Credit Note Number",
              value: model.billNumber || "",
          },
          {
              label: "Credit Note Date",
              value: formatShortDate(model.billDate) || "",
          },
          {
              label: "Against Invoice Number",
              value: invoice?.invoiceNumber || "",
          },
          {
              label: "Original Invoice Date",
              value: formatShortDate(invoice?.invoiceDate) || "",
          },
          {
              label: "Reverse Charge",
              value: invoice?.reverseCharge === true ? "Yes" : "No",
          },
      ]
    : [
          {
              label: "Invoice Number",
              value: invoice?.invoiceNumber || model.billNumber || "",
          },
          {
              label: "Invoice Date",
              value: invoice?.invoiceDate || model.billDate || "",
          },
          {
              label: "Date of Supply",
              value: invoice?.dateOfSupply || "",
          },
          {
              label: "Reverse Charge Applicable",
              value: invoice?.reverseCharge === true ? "Yes" : "No",
          },
      ];

const rightDetails = isCreditNote
    ? [
          {
              label: "Place of Supply",
              value: invoice?.placeOfSupply || "",
          },
          {
              label: "State",
              value: invoice?.state || "",
          },
          {
              label: "State Code",
              value: invoice?.stateCode || "",
          },
          {
              label: "SEZ",
              value: invoice?.sez || "",
          },
          {
              label: "Date of Supply",
              value: invoice?.dateOfSupply || "",
          },
      ]
    : [
          {
              label: "Place of Supply",
              value: invoice?.placeOfSupply || "",
          },
          {
              label: "State",
              value: invoice?.state || "",
          },
          {
              label: "State Code",
              value: invoice?.stateCode || "",
          },
          {
              label: "SEZ",
              value: invoice?.sez || "",
          },
      ];
const detailColumnWidth = contentWidth / 2;
const detailRowHeight = 5.5;
const detailRowCount = Math.max(
    leftDetails.length,
    rightDetails.length,
);

leftDetails.forEach((entry, index) => {
    drawLabeledCell(
        doc,
        margin,
        y + index * detailRowHeight,
        detailColumnWidth,
        detailRowHeight,
        entry.label,
        entry.value,
    );
});

rightDetails.forEach((entry, index) => {
    drawLabeledCell(
        doc,
        margin + detailColumnWidth,
        y + index * detailRowHeight,
        detailColumnWidth,
        detailRowHeight,
        entry.label,
        entry.value,
    );
});

y += detailRowHeight * detailRowCount;


if (isCreditNote) {
    const creditNoteReason =
        model.meta.find(entry => entry.label === "Reason")?.value || "";

    y += 2;

    y += drawSectionHeading(
        doc,
        margin,
        y,
        contentWidth,
        "REASON FOR CREDIT NOTE",
    );

    const reasonLines = doc.splitTextToSize(
        creditNoteReason,
        contentWidth - 6,
    );

    const reasonHeight = Math.max(12, reasonLines.length * 5 + 6);

    doc.rect(margin, y, contentWidth, reasonHeight);

    doc.text(
        reasonLines,
        margin + 3,
        y + 5,
    );

    y += reasonHeight + 2;
}

    // --------------------------------------------------
    // 4. BILL TO PARTY
    // --------------------------------------------------

    const billTo = model.billTo;

    y += 2;

    y += drawSectionHeading(doc, margin, y, contentWidth, "BILL TO PARTY");

    const billToColumnWidth = contentWidth / 2;
    const billToStartY = y;

    const billToLeft = [
        {
            label: "Name",
            value: billTo?.name || "",
            height: 5.5,
        },
        {
            label: "PAN",
            value: billTo?.pan || "",
            height: 5.5,
        },
        {
            label: "GSTIN",
            value: billTo?.gstin || "",
            height: 7,
        },
    ];

    const billToRight = [
        {
            label: "Address",
            value: billTo?.address || "",
            height: 16.5,
        },
    ];

    let leftY = billToStartY;

    billToLeft.forEach(entry => {
        drawCell(
            doc,
            margin,
            leftY,
            billToColumnWidth,
            entry.height,
            `${entry.label}: ${entry.value}`,
            {
                fontSize: 7,
                padding: 3,
            },
        );

        leftY += entry.height;
    });

    let rightY = billToStartY;

    billToRight.forEach(entry => {
        drawCell(
            doc,
            margin + billToColumnWidth,
            rightY,
            billToColumnWidth,
            entry.height,
            `${entry.label}: ${entry.value}`,
            {
                fontSize: 7,
                padding: 3,
            },
        );

        rightY += entry.height;
    });

   y = billToStartY + 16.5;

    // --------------------------------------------------
    // 5. INVOICE ITEM TABLE
    // --------------------------------------------------

    y += 3;

    const itemRows: RowInput[] = [];

    model.rows.forEach((row: BillExportRow) => {
    if (row.type !== "item") return;

    const item = row.item;

    itemRows.push([
        String(row.serial),
        [item.name, item.details].filter(Boolean).join("\n") || "—",
        item.sacHsnCode ? `${item.itemType || "SAC"} - ${item.sacHsnCode}` : "—",
        String(item.quantity ?? 0),
        item.unit || "—",
        formatPdfCurrency(item.rate),
        formatPdfCurrency(item.discount ?? 0),
        formatPdfCurrency(item.taxableValue ?? item.amount),
        formatPdfCurrency(item.total ?? item.amount),
    ]);
});
   const tableHead = [
    [
        "S. No.",
        "Description",
        "SAC / HSN",
        "Qty",
        "Unit",
        "Rate",
        "Discount",
        "Taxable Value",
        "Total",
    ],
];

    if (itemRows.length > 0) {
        autoTable(doc, {
            startY: y,
            head: tableHead,
            body: itemRows,
            tableWidth: contentWidth,
            theme: "grid",

            styles: {
                font: "helvetica",
                fontSize: 5.3,
                cellPadding: 0.8,
                lineColor: [0, 0, 0],
                lineWidth: 0.1,
                overflow: "linebreak",
                valign: "middle",
                textColor: [0, 0, 0],
            },

            headStyles: {
                fillColor: PDF_COLORS.headerBg,
                textColor: [0, 0, 0],
                fontStyle: "bold",
                fontSize: 6.5,
                halign: "center",
                cellPadding: 1,
            },

           columnStyles: {
    0: { halign: "center" },
    1: { halign: "left" },
    2: {
        halign: "center",
        overflow: "ellipsize",
    },
    3: { halign: "center" },
    4: { halign: "center" },
    5: { halign: "right" },
    6: { halign: "right" },
    7: { halign: "right" },
    8: {
        halign: "right",
        fontStyle: "bold",
    },
},

            showHead: "everyPage",

            margin: {
                left: margin,
                right: margin,
                bottom: margin,
            },
        });

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        y = (doc as any).lastAutoTable.finalY + 4;
    } else {
        ensureSpace(12);

        drawCell(doc, margin, y, contentWidth, 12, "No bill items available", {
            align: "center",
            fontSize: 8,
        });

        y += 12;
    }

    // --------------------------------------------------
    // 6. INVOICE SUMMARY
    // --------------------------------------------------

    ensureSpace(18);

    y += drawSectionHeading(doc, margin, y, contentWidth, "INVOICE SUMMARY");

    const summaryRows: RowInput[] = model.summary.map(row => [
        row.label,
        formatPdfCurrency(row.value),
    ]);

    if (summaryRows.length > 0) {
        const summaryWidth = Math.min(115, contentWidth);

        autoTable(doc, {
            startY: y,
            body: summaryRows,
            tableWidth: summaryWidth,
            theme: "grid",

            styles: {
                fontSize: 5.8,
                cellPadding: 0.8,
                lineColor: [0, 0, 0],
                lineWidth: 0.1,
                textColor: [0, 0, 0],
            },

            columnStyles: {
                0: { halign: "left" },
                1: { halign: "right" },
            },

            didParseCell: data => {
                if (data.section !== "body") return;

                const row = model.summary[data.row.index];

                if (!row) return;

                data.cell.styles.fillColor = summaryFillColor(row.variant);

                const fontStyle = summaryFontStyle(row.variant);

                if (fontStyle) {
                    data.cell.styles.fontStyle = fontStyle;
                }
            },

            margin: {
                left: pageWidth - margin - summaryWidth,
                right: margin,
                bottom: margin,
            },
        });

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        y = (doc as any).lastAutoTable.finalY + 3;
    }

    // --------------------------------------------------
    // 7. AMOUNT IN WORDS
    // --------------------------------------------------

    const amountWords = model.amountInWords || "";

    const amountWordsLines = doc.splitTextToSize(amountWords, contentWidth - 35);

    const amountWordsHeight = Math.max(12, amountWordsLines.length * 4 + 5);

    ensureSpace(amountWordsHeight);

    doc.setDrawColor(0, 0, 0);
    doc.rect(margin, y, contentWidth, amountWordsHeight);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);

    doc.text("Amount in Words:", margin + 3, y + 5);

    doc.setFont("helvetica", "normal");

    doc.text(amountWordsLines, margin + 36, y + 5);

    y += amountWordsHeight;

    // --------------------------------------------------
    // 8. ADDITIONAL EVENT DETAILS
    // --------------------------------------------------

   const creditNoteAdditionalFields = [
    "Event ID",
    "Event",
    "Event Date",
    "Venue",
    "Estimate",
];

const additionalMeta = isCreditNote
    ? model.meta.filter(entry =>
          creditNoteAdditionalFields.includes(entry.label),
      )
    : model.meta.filter(
          entry =>
              !["Client", "Billing Address", "GSTIN", "PAN"].includes(
                  entry.label,
              ),
      );

    if (additionalMeta.length > 0) {
        ensureSpace(18);

        y += 3;

        y += drawSectionHeading(doc, margin, y, contentWidth, "ADDITIONAL DETAILS");

        const metaColumnWidth = contentWidth / 2;

        for (let index = 0; index < additionalMeta.length; index += 2) {
            ensureSpace(7);

            const leftEntry = additionalMeta[index];
            const rightEntry = additionalMeta[index + 1];

            drawCell(
                doc,
                margin,
                y,
                metaColumnWidth,
                7,
                `${leftEntry.label}: ${leftEntry.value || ""}`,
                { fontSize: 7 },
            );

            if (rightEntry) {
                drawCell(
                    doc,
                    margin + metaColumnWidth,
                    y,
                    metaColumnWidth,
                    7,
                    `${rightEntry.label}: ${rightEntry.value || ""}`,
                    { fontSize: 7 },
                );
            }

            y += 7;
        }
    }

    // --------------------------------------------------
    // 9. BANK DETAILS AND TERMS
    // --------------------------------------------------
if (!options?.hideCompanyFooter) {
    const footer = model.footer;

    const terms = footer?.termsAndConditions ?? [];

    const termsHeight = Math.max(28, 7 + terms.length * 4);

    const bankBodyHeight = Math.max(25, termsHeight);
    const bankSectionHeight = 8 + bankBodyHeight;

    // Reserve space for bank details, terms and signatures together.
    // This prevents the signature section from moving to a separate page.
    ensureSpace(bankSectionHeight + 3 + 28 + 3);
    y += 3;

    const footerColumnWidth = contentWidth / 2;

    drawSectionHeading(doc, margin, y, footerColumnWidth, "BANK DETAILS");

    drawSectionHeading(
        doc,
        margin + footerColumnWidth,
        y,
        footerColumnWidth,
        "TERMS AND CONDITIONS",
    );

    y += 8;

    // Bank details
    const bankDetails = [
        `Bank Name: ${footer?.bankName || ""}`,

        `Account Number: ${footer?.accountNumber || ""}`,
        `IFSC: ${footer?.ifsc || ""}`,
        `Branch: ${footer?.branch || ""}`,
    ];

    // Bank details - distribute rows evenly to match Terms box height
    const bankRowHeight = bankBodyHeight / bankDetails.length;

    bankDetails.forEach((detail, index) => {
        drawCell(doc, margin, y + index * bankRowHeight, footerColumnWidth, bankRowHeight, detail, {
            fontSize: 7,
            padding: 3,
        });
    });

    // Terms and conditions
    const termsText = terms.map((term, index) => `${index + 1}. ${term}`).join("\n");

    drawCell(doc, margin + footerColumnWidth, y, footerColumnWidth, bankBodyHeight, termsText, {
        fontSize: 7,
        padding: 3,
    });

    y += bankBodyHeight;

    // --------------------------------------------------
    // 10. COMMON SEAL AND AUTHORIZED SIGNATORY
    // --------------------------------------------------

   ensureSpace(30);

const signatureHeight = 25;

const leftSignatureX = margin;
const rightSignatureX = margin + footerColumnWidth;

// Draw the two footer boxes
drawCell(doc, leftSignatureX, y, footerColumnWidth, signatureHeight, "");
drawCell(doc, rightSignatureX, y, footerColumnWidth, signatureHeight, "");

// Section headings
doc.setFont("helvetica", "bold");
doc.setFontSize(7.5);

doc.text("COMMON SEAL", leftSignatureX + 3, y + 5);

doc.text(
    `For ${issuer?.companyName || ""}`,
    rightSignatureX + footerColumnWidth - 3,
    y + 5,
    { align: "right" },
);

// Add Be Good company seal
if (footer?.sealImage) {
    try {
        const sealImage = await loadImageAsDataUrl(footer.sealImage);

        const props = doc.getImageProperties(sealImage.dataUrl);

        const maxWidth = footerColumnWidth - 10;
        const maxHeight = 15;

        const scale = Math.min(
            maxWidth / props.width,
            maxHeight / props.height,
        );

        const imageWidth = props.width * scale;
        const imageHeight = props.height * scale;

        doc.addImage(
            sealImage.dataUrl,
            sealImage.format,
            leftSignatureX + 3,
            y + 8,
            imageWidth,
            imageHeight,
            undefined,
            "FAST",
        );
    } catch (error) {
        console.error("Failed to add company seal to PDF:", error);
    }
}

// Add Be Good authorized signature
if (footer?.signatureImage) {
    try {
        const signatureImage = await loadImageAsDataUrl(
            footer.signatureImage,
        );

        const props = doc.getImageProperties(signatureImage.dataUrl);

        const maxWidth = footerColumnWidth - 10;
        const maxHeight = 12;

        const scale = Math.min(
            maxWidth / props.width,
            maxHeight / props.height,
        );

        const imageWidth = props.width * scale;
        const imageHeight = props.height * scale;

        doc.addImage(
            signatureImage.dataUrl,
            signatureImage.format,
            rightSignatureX + footerColumnWidth - 3 - imageWidth,
            y + 9,
            imageWidth,
            imageHeight,
            undefined,
            "FAST",
        );
    } catch (error) {
        console.error("Failed to add company signature to PDF:", error);
    }
}

// Authorized signatory line
doc.setLineWidth(0.2);

doc.line(
    rightSignatureX + footerColumnWidth - 42,
    y + 17,
    rightSignatureX + footerColumnWidth - 3,
    y + 17,
);

doc.setFont("helvetica", "bold");
doc.setFontSize(7);

doc.text(
    "Authorized Signatory",
    rightSignatureX + footerColumnWidth - 3,
    y + 21,
    { align: "right" },
);

doc.setFont("helvetica", "normal");

doc.text(
    footer?.authorizedSignatory || "",
    rightSignatureX + footerColumnWidth - 3,
    y + 23,
    { align: "right" },
);

doc.text(
    footer?.commonSealText || "",
    leftSignatureX + 3,
    y + 21,
);}
const finalPageCount = doc.getNumberOfPages();

for (let page = 1; page <= finalPageCount; page++) {
    doc.setPage(page);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.4);
    doc.rect(3, 3, pageWidth - 6, pageHeight - 6);
}
    return doc.output("blob");
}

/**
 * Generate and download the complete invoice PDF.
 */
export async function downloadBillPdf(config: BillDocumentConfig): Promise<void> {
    const model = buildBillDocumentModel(config);

    const blob = await generateBillPdfBlob(config);

    const url = window.URL.createObjectURL(blob);

    const anchor = document.createElement("a");

    anchor.href = url;
    anchor.download = `${model.filenameBase}.pdf`;

    anchor.click();

    window.URL.revokeObjectURL(url);
}
