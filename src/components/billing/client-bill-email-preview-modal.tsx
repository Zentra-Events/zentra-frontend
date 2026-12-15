
"use client";

import { useState, useCallback } from "react";
import { FileText, Eye } from "lucide-react";
import type { ChangeEvent } from "react";
import {
    Button,
    Modal,
    ModalBody,
    ModalFooter,
    Input,
    Textarea,
    EmailTagInput,
} from "@/components/ui";
import { generateBillPdfBlob } from "@/lib/billing-export/bill-pdf";
import CreditNotePreviewModal from "./credit-note-preview-modal";
import type { ClientBill } from "@/types/bill";
import {
    buildBillDocumentModel,
    type BillDocumentConfig,
} from "@/lib/billing-export/bill-document";
import { apiRequest } from "@/lib/api/api-client";
import { API_ENDPOINTS } from "@/lib/api/endpoint";
import { toast } from "sonner";
import { BillPreviewModal } from "./bill-preview-modal";
import type { BillItemRow } from "./bill-items-table";

interface ClientBillEmailPreviewModalProps {
    config: BillDocumentConfig;
    clientEmail?: string;
    eventName?: string;
    open: boolean;
    onClose: () => void;
    onSuccess: () => void;
    items: BillItemRow[];
    creditNote?: Partial<ClientBill>;

originalBill?: ClientBill | null;

creditNoteClientDetails?: {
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

creditNoteBreakUpRows?: {
    label: string;
    value: number;
    key: string;
    highlight?: boolean;
}[];
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseEmailList(value: string): string[] {
    return value
        .split(/[,;]/)
        .map(email => email.trim().replace(/^mailto:/i, ""))
        .filter(Boolean);
}

function validateEmailList(emails: string[], label: string): string | null {
    for (const email of emails) {
        if (!EMAIL_REGEX.test(email)) {
            return `${label}: "${email}" is not a valid email address`;
        }
    }
    return null;
}

function formatSendEmailError(raw: string, status: number): string {
    const trimmed = raw.trim();

    if (!trimmed) {
        return status === 404
            ? "Email service is unavailable. Please try again later."
            : "Failed to send email";
    }

    if (trimmed.startsWith("{")) {
        try {
            const parsed = JSON.parse(trimmed) as {
                message?: string;
                error?: string;
            };
            return parsed.message || parsed.error || "Failed to send email";
        } catch {
            // Continue with plain-text handling.
        }
    }

    if (/<html|<!doctype/i.test(trimmed)) {
        return "Failed to send email. The email service could not be reached.";
    }

    return trimmed.length > 300 ? `${trimmed.slice(0, 300)}…` : trimmed;
}

export function ClientBillEmailPreviewModal({
    config,
    clientEmail = "",
    eventName,
    open,
    onClose,
    onSuccess,
    items,
    creditNote,
    originalBill,
    creditNoteClientDetails,
    creditNoteBreakUpRows,
}: ClientBillEmailPreviewModalProps) {
    const model = buildBillDocumentModel(config);
const isCreditNote = config.title
    .toLowerCase()
    .includes("credit note");

const documentLabel = isCreditNote ? "Credit Note" : "Client Bill";
    const [to, setTo] = useState(clientEmail);
    const [cc, setCc] = useState("");
   const [subject, setSubject] = useState(
    `${documentLabel}: ${model.filenameBase.replace(/_/g, " ")}`,
);
   const [body, setBody] = useState(
    `Dear Client,\n\nPlease find attached the ${documentLabel.toLowerCase()} for ${eventName || model.title}.\n\n${documentLabel} Number: ${model.billNumber || model.filenameBase}\n\nPlease review the attached document and let us know if you have any questions.\n\nBest regards,\nZentra Team`,
);

    const [sending, setSending] = useState(false);
    const [showPreview, setShowPreview] = useState(false);

    const [toError, setToError] = useState<string | null>(null);
    const [ccError, setCcError] = useState<string | null>(null);
    const [subjectError, setSubjectError] = useState<string | null>(null);
    const [bodyError, setBodyError] = useState<string | null>(null);

    const validate = useCallback(() => {
        let valid = true;

        const toList = parseEmailList(to);

        if (toList.length === 0) {
            setToError("To field is required");
            valid = false;
        } else {
            const error = validateEmailList(toList, "To");
            setToError(error);
            if (error) valid = false;
        }

        const ccList = parseEmailList(cc);
        const ccValidationError = validateEmailList(ccList, "CC");
        setCcError(ccValidationError);
        if (ccValidationError) valid = false;

        if (!subject.trim()) {
            setSubjectError("Subject is required");
            valid = false;
        } else {
            setSubjectError(null);
        }

        if (!body.trim()) {
            setBodyError("Body is required");
            valid = false;
        } else {
            setBodyError(null);
        }

        return valid;
    }, [to, cc, subject, body]);

    const handleSend = useCallback(async () => {
        if (sending || !validate()) return;

        setSending(true);

        try {
            let pdfBlob: Blob;

            try {
                // Uses the latest edited document configuration.
               pdfBlob = await generateBillPdfBlob(config, {
    hideCompanyFooter: true,
});
            } catch (error) {
                console.error("Failed to generate client bill PDF:", error);
                throw new Error("Failed to generate the client bill PDF.");
            }

            if (!pdfBlob || pdfBlob.size === 0) {
                throw new Error("Generated client bill PDF is empty.");
            }

            const pdfFile = new File(
                [pdfBlob],
                `${model.filenameBase}.pdf`,
                {
                    type: pdfBlob.type || "application/pdf",
                },
            );

            const formData = new FormData();

            parseEmailList(to).forEach(email =>
                formData.append("to", email),
            );

            parseEmailList(cc).forEach(email =>
                formData.append("cc", email),
            );

            formData.append("subject", subject.trim());
            formData.append("body", body.trim());
            formData.append("pdfFile", pdfFile);

            const response = await apiRequest(
                API_ENDPOINTS.notifications.sendEmail,
                {
                    method: "POST",
                    body: formData,
                },
            );

            if (!response.ok) {
                const errorText = await response.text().catch(() => "");
                throw new Error(
                    formatSendEmailError(errorText, response.status),
                );
            }

            toast.success(`${documentLabel} sent to client successfully`);
            onSuccess();
            onClose();
        } catch (error) {
            console.error("Failed to send client bill email:", error);
            toast.error(
                error instanceof Error
                    ? error.message
                    : "Failed to send email",
            );
        } finally {
            setSending(false);
        }
    }, [
        sending,
        validate,
        config,
        model.filenameBase,
        documentLabel,
        to,
        cc,
        subject,
        body,
        onSuccess,
        onClose,
    ]);

    const handleCancel = () => {
        if (!sending) onClose();
    };

    return (
        <>
          {showPreview && isCreditNote &&
    creditNote &&
    originalBill &&
    creditNoteClientDetails &&
    creditNoteBreakUpRows && (
        <CreditNotePreviewModal
            open={showPreview}
            config={config}
            onClose={() => setShowPreview(false)}
            creditNote={creditNote}
            originalBill={originalBill}
            clientDetails={creditNoteClientDetails}
            items={items}
            breakUpRows={creditNoteBreakUpRows}
            showCompanyFooter={false}
        />
    )}

{showPreview && !isCreditNote && (
    <BillPreviewModal
        open={showPreview}
        onClose={() => setShowPreview(false)}
        config={config}
        title="Client bill preview"
        description={eventName}
        items={items}
    />
)}

            <Modal
                open={open}
                onClose={handleCancel}
                size="xl"
                title={`Send ${documentLabel} to Client`}
                description={model.filenameBase.replace(/_/g, " ")}
                showCloseIcon
                closeOnBackdrop={!sending}
            >
                <ModalBody>
                    <div className="space-y-4">
                        <EmailTagInput
                            label="To"
                            placeholder="client@example.com"
                            value={parseEmailList(to)}
                            onChange={(tags: string[]) => {
                                setTo(tags.join(", "));
                                setToError(null);
                            }}
                            error={toError ?? undefined}
                            disabled={sending}
                            required
                        />

                        <EmailTagInput
                            label="CC"
                            placeholder="cc@example.com"
                            value={parseEmailList(cc)}
                            onChange={(tags: string[]) => {
                                setCc(tags.join(", "));
                                setCcError(null);
                            }}
                            error={ccError ?? undefined}
                            disabled={sending}
                        />

                        <Input
                            label={
                                <span>
                                    Subject <span className="text-error">*</span>
                                </span>
                            }
                            value={subject}
                            onChange={(event: ChangeEvent<HTMLInputElement>) => {
                                setSubject(event.target.value);
                                setSubjectError(null);
                            }}
                            error={subjectError ?? undefined}
                            disabled={sending}
                        />

                        <Textarea
                            label={
                                <span>
                                    Body <span className="text-error">*</span>
                                </span>
                            }
                            value={body}
                            onChange={(event: ChangeEvent<HTMLTextAreaElement>) => {
                                setBody(event.target.value);
                                setBodyError(null);
                            }}
                            error={bodyError ?? undefined}
                            rows={8}
                            className="min-h-[180px]"
                            disabled={sending}
                        />

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setShowPreview(true)}
                                disabled={sending}
                                className="inline-flex items-center gap-2 rounded-md border border-border-hover bg-muted/50 px-3 py-2 text-sm text-muted-foreground hover:bg-muted cursor-pointer"
                            >
                                <FileText size={16} className="text-primary" />
                                <span>{model.filenameBase}.pdf</span>
                                <Eye size={14} />
                            </button>

                            <span className="text-xs text-muted-foreground">
                                Attached to email — click to preview
                            </span>
                        </div>

                        {sending && (
                            <p className="text-xs text-muted-foreground">
                                Generating PDF and sending email...
                            </p>
                        )}
                    </div>
                </ModalBody>

                <ModalFooter>
                    <Button
                        variant="outline"
                        onClick={handleCancel}
                        disabled={sending}
                    >
                        Cancel
                    </Button>

                    <Button
                        variant="primary"
                        onClick={handleSend}
                        isLoading={sending}
                        disabled={sending}
                    >
                        {sending ? "Sending..." : "Send"}
                    </Button>
                </ModalFooter>
            </Modal>
        </>
    );
}
