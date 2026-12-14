import type { BillableLine } from "@/lib/utils/billing";

/* ------------------------------------------------------------------ */
/*  Bill status                                                        */
/* ------------------------------------------------------------------ */

/**
 * Lifecycle status of a bill.
 *
 * The values mirror the `BillStatus` enum of the backend, which persists the
 * name of the constant (`UNPAID`, `PARTIALLY_PAID`, ...).
 */
export type BillStatus =
    | "PENDING"
    | "UNPAID"
    | "PARTIALLY_PAID"
    | "PAID"
    | "OVERDUE"
    | "DRAFT"
    | "CANCELLED"
    | "REJECTED"
    | "CREDIT_NOTE_ISSUED";

/* ------------------------------------------------------------------ */
/*  Client bill                                                        */
/* ------------------------------------------------------------------ */

/**
 * A client bill as persisted by the backend `ClientBill` collection
 * (`POST/GET /api/client-bills`).
 *
 * The backend entity is a flat record without a status field and without an
 * event id column, so the event linkage is carried by `billNo` /
 * `enquiryCordinate` (see `buildClientBillNumber`).
 */
export interface ClientBill {
    id?: string;
    /** Event the bill was raised for. */
    eventID?: string | null;
    /** Identifier / version title of the estimate the bill was raised against. */
    estimateNo?: string | null;
    /** Enquiry the event belongs to. */
    enquiryCordinate?: string | null;
    /** Client phone number captured on the bill. */
    phonecompany?: string | null;
    /** Client details captured when the bill is created. */
clientName?: string | null;
gstin?: string | null;
gstn?: string | null;
pan?: string | null;
contact?: string | null;
phone?: string | null;
billingAddress?: string | null;
    /** Event title (free text, as stored by the backend). */
    event?: string | null;
    eventDate?: string | null;
    /** Client's own purchase order reference. */
    clientPONumber?: string | null;
    /** Bill number, e.g. `CB/<eventID>/<MM-YYYY>`. */
    billNo?: string | null;

billAddress?: string | null;

receipt?: {
    type?: string | null;
    data?: string | null;
} | null;

billReceivedDate?: string | null;

    /** Company bank details stored with this bill. */
    bankName?: string | null;
    accountNumber?: string | null;
    ifscCode?: string | null;
    branch?: string | null;

    billDate?: string | null;
    /** Lifecycle status of the bill, maintained by the backend. */
    status?: BillStatus | null;
    /** Taxable amount of the bill (before GST). */
    billAmt?: number | null;
    /** GST amount. */
    gst?: number | null;
   /** Client state name used for GST calculation. */
state?: string | null;

/** State code used for GST calculation. */
stateCode?: string | null;

/** Whether the client is registered as an SEZ unit. */
isSez?: boolean | null;

/** Integrated GST amount. */
isgst?: number | null;

/** Combined CGST and SGST amount. */
scgst?: number | null;
/** Individual GST percentages saved with the Credit Note. */
cgstPercent?: number | null;
sgstPercent?: number | null;
igstPercent?: number | null;
/** Customer category, such as SEZ or Normal. */
customerType?: string | null;
    /** Gross bill value including GST. */
    totalAmt?: number | null;
    /** TDS deducted by the client. */
    clientTDSDeduction?: number | null;
    /** Amount already received from the client. */
    advanceAmtReceived?: number | null;
    advanceReceivedDate?: string | null;

    /** Total bill amount received from the client. */
    billRecivedFromClient?: number | null;

    /** TDS amount paid by the client. */
    tdsPaidByClient?: number | null;
    
    /** Purchase order amount the bill was raised against. */
    poAmt?: number | null;
    /** TDS payable on the vendor side. */
    tdsPayable?: number | null;
    reverseCredit?: number | null;
    profit?: number | null;
    netHand?: number | null;
    items?: BillableLine[] | null;
    discount?: number;
    balance?: number;
    advance?: number;
     /** Credit Note reference number. */
    creditNoteNumber?: string | null;

    /** Reason for issuing the Credit Note. */
    creditNoteReason?: string | null;

    /** Credit Note issue date. */
    creditNoteDate?: string | null;

    /** Credit Note details stored independently from the original bill. */
    creditNote?: ClientBill | null;
}

/* ------------------------------------------------------------------ */
/*  Vendor bill                                                        */
/* ------------------------------------------------------------------ */

/**
 * A vendor bill as persisted by the backend `VendorBill` collection
 * (`POST/GET /api/vendor-bills`).
 *
 * The backend entity carries the vendor's identity and its line items but no
 * monetary fields, so the amounts live in the purchase order / vendor
 * summary of the event.
 */
export interface VendorBill {
    id?: string;
    /** Event the bill was raised for. */
    eventID?: string | null;
    /** Vendor name. */
    name?: string | null;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    poc?: string | null;
    /** Vendor GSTIN. */
    gst?: string | null;
    pan?: string | null;
    gstCertificate?: string | null;
    /** Bill reference, e.g. `VB/<eventID>/<MM-YYYY>`. */
    invoiceNumber?: string | null;
    /** Lifecycle status of the bill, maintained by the backend. */
    status?: BillStatus | null;
    vendorBankName?: string | null;
    vendorBankAccount?: string | null;
    bankifscCode?: string | null;
    placeOfSupply?: string | null;
    accountHolderName?: string | null;
    items?: BillableLine[] | null;
    billCreateDate?: string | null;
    eventDate?: string | null;
    /** Uploaded vendor bill document (invoice) file reference returned by the backend. */
    billDocument?: string | null;
    /** Original file name of the uploaded vendor bill document. */
    billDocumentFileName?: string | null;
    /** MIME type of the uploaded vendor bill document (e.g. application/pdf, image/jpeg). */
    billDocumentContentType?: string | null;
}

/* ------------------------------------------------------------------ */
/*  Paginated list envelope                                            */
/* ------------------------------------------------------------------ */

/** Spring Data `Page` shape returned by the backend list endpoints. */
export interface PagedResponse<T> {
    content?: T[] | null;
    totalElements?: number;
    totalPages?: number;
    number?: number;
    size?: number;
    last?: boolean;
    first?: boolean;
    empty?: boolean;
}
