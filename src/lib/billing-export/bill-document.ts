
import { formatExportCurrency, numberToWords } from "@/lib/utils";

export type BillSummaryVariant =
    | "subtotal"
    | "tax"
    | "deduction"
    | "total"
    | "paid"
    | "outstanding";

/** Details displayed for each invoice line item. */
export interface BillLineItem {
    name: string;
    details: string;
    quantity: number;
    days?: number;
    unit: string;
    rate: number;
    amount: number;
    itemType?: "SAC" | "HSN";
    sacHsnCode?: string;
    reverseChargeApplicable?: boolean;
    discount?: number;
    taxableValue?: number;
    igstRate?: number;
    igstAmount?: number;
    cgstRate?: number;
    cgstAmount?: number;
    sgstRate?: number;
    sgstAmount?: number;
    total?: number;
}

export interface BillIssuerDetails {
    companyName?: string;
    address?: string;
    phone?: string;
    email?: string;
    gstin?: string;
    pan?: string;
    state?: string;
    stateCode?: string;
}

export interface BillPartyDetails {
    name?: string;
    address?: string;
    gstin?: string;
    pan?: string;
    state?: string;
    stateCode?: string;
}

export interface BillInvoiceDetails {
    invoiceNumber?: string;
    invoiceDate?: string;
    dateOfSupply?: string;
    reverseCharge?: boolean;
    placeOfSupply?: string;
    state?: string;
    stateCode?: string;
    sez?: string;
}

export interface BillFooterDetails {
    bankName?: string;
    accountName?: string;
    accountNumber?: string;
    ifsc?: string;
    branch?: string;
    termsAndConditions?: string[];
    authorizedSignatory?: string;
    commonSealText?: string;
     // Company-specific images
    sealImage?: string;
    signatureImage?: string;
}

export type BillExportRow =
    | { type: "meta"; label: string; value: string }
    | { type: "table-header" }
    | { type: "item"; serial: number; item: BillLineItem }
    | {
          type: "summary";
          label: string;
          value: number;
          variant: BillSummaryVariant;
      };

export interface BillDocumentModel {
    title: string;
    subtitle?: string;
    billNumber?: string;
    billDate?: string;

    meta: { label: string; value: string }[];
    rows: BillExportRow[];
    summary: {
        label: string;
        value: number;
        variant: BillSummaryVariant;
    }[];

    issuer?: BillIssuerDetails;
    billTo?: BillPartyDetails;
    invoiceDetails?: BillInvoiceDetails;
    footer?: BillFooterDetails;

    amountInWords: string;
    filenameBase: string;
    logo?: string;
}

/** Existing columns retained for compatibility with the current Excel exporter. */
export const BILL_EXPORT_COLUMNS = [
    "Sl. No",
    "Elements",
    "Details",
    "nos",
    "Unit",
    "Rate",
    "Amount",
] as const;

/** Columns for the new GST invoice layout. */
export const INVOICE_EXPORT_COLUMNS = [
    "Sl. No.",
    "Description of Goods / Services",
    "SAC / HSN",
    "Qty",
    "Unit",
    "Rate",
    "Discount",
    "Taxable Value",
    "GST",
    "Total",
] as const;

export interface BillDocumentConfig {
    title: string;
    subtitle?: string;
    billNumber?: string;
    billDate?: string;

    meta: { label: string; value: string }[];
    items: BillLineItem[];
    summary: {
        label: string;
        value: number;
        variant: BillSummaryVariant;
    }[];

    totalAmount: number;
    filenameBase: string;
    logo?: string;

    // Optional invoice details. Existing callers do not need to supply
    // these until the corresponding form/backend fields are available.
    issuer?: BillIssuerDetails;
    billTo?: BillPartyDetails;
    invoiceDetails?: BillInvoiceDetails;
    footer?: BillFooterDetails;
}

export function buildBillDocumentModel(
    config: BillDocumentConfig,
): BillDocumentModel {
    const rows: BillExportRow[] = config.meta.map(entry => ({
        type: "meta",
        label: entry.label,
        value: entry.value,
    }));

    rows.push({ type: "table-header" });

    config.items.forEach((item, index) => {
        rows.push({
            type: "item",
            serial: index + 1,
            item,
        });
    });

    return {
        title: config.title,
        subtitle: config.subtitle,
        billNumber: config.billNumber,
        billDate: config.billDate,
        meta: config.meta,
        rows,
        summary: config.summary,
        issuer: config.issuer,
        billTo: config.billTo,
        invoiceDetails: config.invoiceDetails,
        footer: config.footer,
       amountInWords: numberToWords(
    Math.round(
        config.summary.find(
            (item) => item.label === "Total Amount After Tax"
        )?.value ?? config.totalAmount
    )
),
        filenameBase: config.filenameBase,
        logo: config.logo,
    };
}

export function billSummaryRow(
    label: string,
    value: number,
    variant: BillSummaryVariant,
): {
    label: string;
    value: number;
    variant: BillSummaryVariant;
} {
    return { label, value, variant };
}

export function toFilenameFragment(
    value: string | undefined | null,
): string {
    return (value ?? "")
        .replace(/[^\w\s-]/g, "")
        .trim()
        .replace(/[\s_]+/g, "-")
        .toLowerCase() || "bill";
}

export { formatExportCurrency };
