"use client";

import { CreditCard, Wallet, Calendar } from "lucide-react";
import { Modal, ModalBody, ModalFooter } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatShortDate } from "@/lib/utils/date";
import { formatCurrency } from "@/lib/utils";
import type { FundTransaction } from "@/types/fund-allocation";

interface FundTransactionDetailsModalProps {
    isOpen: boolean;
    onClose: () => void;
    transaction: FundTransaction | null;
}

export function FundTransactionDetailsModal({
    isOpen,
    onClose,
    transaction,
}: FundTransactionDetailsModalProps) {
    if (!isOpen || !transaction) return null;

    const typeIcon: Record<string, typeof CreditCard> = {
        allocation: Wallet,
        transfer: Wallet,
        salary: CreditCard,
        return: Wallet,
        expense: Calendar,
    };

    const Icon = typeIcon[transaction.type] || Wallet;

    return (
        <Modal
            open={isOpen}
            onClose={onClose}
            title="Transaction Details"
            description={`Reference: ${transaction.reference}`}
            size="lg"
            showCloseIcon
            icon={
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-light text-primary">
                    <Icon size={20} aria-hidden="true" />
                </span>
            }
        >
            <ModalBody className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Transaction Type</p>
                        <Badge className="text-xs">{transaction.type}</Badge>
                    </div>
                    <div className="flex flex-col gap-1">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Status</p>
                        <Badge className="text-xs">{transaction.status}</Badge>
                    </div>
                    <div className="flex flex-col gap-1">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Reference</p>
                        <p className="text-sm font-medium text-foreground truncate">{transaction.reference}</p>
                    </div>
                    <div className="flex flex-col gap-1">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Amount</p>
                        <p className="text-sm font-semibold text-foreground">{formatCurrency(transaction.amount)}</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">User</p>
                        <p className="text-sm text-foreground">{transaction.userName}</p>
                    </div>
                    <div className="flex flex-col gap-1">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Event</p>
                        <p className="text-sm text-foreground truncate">{transaction.eventName}</p>
                    </div>
                    <div className="flex flex-col gap-1">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Transaction Date</p>
                        <p className="text-sm text-foreground">{formatShortDate(transaction.transactionDate)}</p>
                    </div>
                    <div className="flex flex-col gap-1">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Recorded By</p>
                        <p className="text-sm text-foreground">{transaction.recordedBy || "—"}</p>
                    </div>
                </div>

                {transaction.sourceUserName || transaction.destinationUserName ? (
                    <div className="flex flex-col gap-1">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Transfer Details</p>
                        <p className="text-sm text-foreground">
                            {transaction.sourceUserName ? `From: ${transaction.sourceUserName}` : ""}
                            {transaction.sourceUserName && transaction.destinationUserName ? " → " : ""}
                            {transaction.destinationUserName ? `To: ${transaction.destinationUserName}` : ""}
                        </p>
                    </div>
                ) : null}

                {transaction.remarks ? (
                    <div className="flex flex-col gap-1">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Remarks</p>
                        <p className="text-sm text-foreground whitespace-pre-line">{transaction.remarks}</p>
                    </div>
                ) : null}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-border">
                    <div className="flex flex-col gap-1">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Created At</p>
                        <p className="text-sm text-foreground">{transaction.createdAt ? formatShortDate(transaction.createdAt) : "—"}</p>
                    </div>
                    <div className="flex flex-col gap-1">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Updated At</p>
                        <p className="text-sm text-foreground">{transaction.updatedAt ? formatShortDate(transaction.updatedAt) : "—"}</p>
                    </div>
                </div>
            </ModalBody>
            <ModalFooter className="flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                <Button variant="outline" onClick={onClose}>
                    Close
                </Button>
            </ModalFooter>
        </Modal>
    );
}
