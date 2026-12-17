"use client";

import React, { useCallback, useMemo, useState } from "react";
import { Formik, Form, type FormikHelpers } from "formik";
import * as Yup from "yup";
import { Plus, AlertCircle } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { FormikFieldInput, FormikFieldSelect } from "@/components/ui";
import { FormikFieldDatePicker } from "@/components/ui/formik-field-date-picker";
import { Modal, ModalBody, ModalFooter } from "@/components/ui/modal";
import { SelectOption } from "@/components/ui/select-option";
import { UserSelectDropdown } from "@/components/user-select-dropdown";
import { useAuth } from "@/context/auth";
import { createTransaction, updateTransaction } from "@/lib/api/transaction";
import type {
    BackendTransaction,
    BackendTransactionCreateRequest,
    BackendTransactionUpdateRequest,
    BackendPaymentMode,
    FundAllocationDropdownOption,
} from "@/types/fund-allocation";
import type { User } from "@/types/user";
import type { BackendTransactionStatus, BackendTransactionType } from "@/lib/utils/transactions";
import {
    ALL_TRANSACTION_STATUSES,
    ALL_TRANSACTION_TYPES,
    getTransactionStatusLabel,
    getTransactionTypeLabel,
} from "@/lib/utils/transactions";

interface TransactionModalProps {
    open: boolean;
    onClose: () => void;
    onSave: () => void | Promise<void>;
    /** When editing, the existing transaction to pre-populate the form. */
    transaction?: BackendTransaction | null;
    users: User[];
    eventOptions: FundAllocationDropdownOption[];
}

interface TransactionModalFormValues {
    id?: string;
    transactionType?: string | null;
    transactionStatus?: string | null;
    fromUserId?: string | null;
    toUserId?: string | null;
    eventId?: string | null;
    fromAccountId?: string | null;
    fromAccountType?: string | null;
    toAccountId?: string | null;
    toAccountType?: string | null;
    fromEventId?: string | null;
    toEventId?: string | null;
    amount: string;
    referenceTransactionId?: string | null;
    expenseId?: string | null;
    description?: string | null;
    requestedBy?: string | null;
    approvedBy?: string | null;
    transactionDate: string | null;
    paymentMode?: string | null;
}

const PAYMENT_MODE_OPTIONS: SelectOption[] = [
    { label: "Cash", value: "CASH" },
    { label: "UPI", value: "UPI" },
    { label: "Credit Card", value: "CREDIT_CARD" },
    { label: "Debit Card", value: "DEBIT_CARD" },
    { label: "Internet Banking", value: "INTERNET_BANKING" },
];

const validationSchema = Yup.object<TransactionModalFormValues>({
    transactionType: Yup.string().required("Transaction type is required"),
    transactionStatus: Yup.string().required("Transaction status is required"),
    amount: Yup.string()
        .trim()
        .required("Amount is required")
        .test("is-non-negative", "Amount must be non-negative", function (value) {
            const parsed = Number(value ?? "");
            return Number.isFinite(parsed) && parsed >= 0;
        }),
    transactionDate: Yup.string().required("Transaction date is required"),
});

function RequiredMark() {
    return (
        <span className="text-error" aria-hidden="true">
            *
        </span>
    );
}

export function TransactionModal({
    open,
    onClose,
    onSave,
    transaction = null,
    users,
    eventOptions = [],
}: TransactionModalProps) {
    const { user } = useAuth();
    const isEdit = Boolean(transaction?.id);

    const userOptions = useMemo<SelectOption[]>(
        () => users.filter(u => Boolean(u.name)).map(u => ({ label: u.name ?? u.id, value: u.id })),
        [users],
    );

    const eventSelectOptions = useMemo<SelectOption[]>(
        () => [
            { label: "None", value: "" },
            ...eventOptions.map(o => ({ label: o.label, value: o.value })),
        ],
        [eventOptions],
    );

    const initialValues = useMemo<TransactionModalFormValues>(() => {
        const base: TransactionModalFormValues = {
            transactionType: "",
            transactionStatus: "",
            fromUserId: "",
            toUserId: "",
            eventId: "",
            fromAccountId: "",
            fromAccountType: "",
            toAccountId: "",
            toAccountType: "",
            fromEventId: "",
                toEventId: "",
                amount: "",
                referenceTransactionId: "",
                expenseId: "",
                description: "",
                requestedBy: user?.name ?? "",
                approvedBy: "",
                transactionDate: null,
                paymentMode: "",
        };
        if (isEdit && transaction) {
            return {
                ...base,
                id: transaction.id,
                transactionType: transaction.transactionType ?? "",
                transactionStatus: transaction.transactionStatus ?? "",
                fromUserId: transaction.fromUserId ?? "",
                toUserId: transaction.toUserId ?? "",
                eventId: transaction.eventId ?? "",
                fromAccountId: transaction.fromAccountId ?? "",
                fromAccountType: transaction.fromAccountType ?? "",
                toAccountId: transaction.toAccountId ?? "",
                toAccountType: transaction.toAccountType ?? "",
                fromEventId: transaction.fromEventId ?? "",
                toEventId: transaction.toEventId ?? "",
                amount: String(transaction.amount ?? ""),
                referenceTransactionId: transaction.referenceTransactionId ?? "",
                expenseId: transaction.expenseId ?? "",
                description: transaction.description ?? "",
                requestedBy: transaction.requestedBy ?? "",
                approvedBy: transaction.approvedBy ?? "",
                transactionDate: transaction.transactionDate ?? null,
                paymentMode: transaction.paymentMode ?? "",
            };
        }
        return {
            ...base,
            transactionDate: new Date(Date.now()).toISOString(),
        };
    }, [isEdit, transaction, user]);

    const editDisabledFields = useMemo(
        () => new Set([
            "amount",
            "fromUserId",
            "toUserId",
            "eventId",
            "fromAccountId",
            "toAccountId",
            "fromEventId",
            "toEventId",
            "expenseId",
        ]),
        [],
    );

    const isDisabled = (name: string) => isEdit && editDisabledFields.has(name);

    const [submitting, setSubmitting] = useState(false);

    const handleSave = useCallback(
        async (
            values: TransactionModalFormValues,
            formikHelpers: FormikHelpers<TransactionModalFormValues>,
        ) => {
            setSubmitting(true);
            try {
                const amount = Number(values.amount);
                if (!Number.isFinite(amount) || amount < 0) {
                    formikHelpers.setSubmitting(false);
                    toast.error("Amount must be a non-negative number.");
                    return;
                }

                const base: BackendTransactionCreateRequest = {
                    transactionType: (values.transactionType || undefined) as
                        | BackendTransactionType
                        | undefined,
                    transactionStatus: (values.transactionStatus || undefined) as
                        | BackendTransactionStatus
                        | undefined,
                    fromUserId: values.fromUserId || undefined,
                    toUserId: values.toUserId || undefined,
                    eventId: values.eventId || undefined,
                    fromAccountId: values.fromAccountId || undefined,
                    toAccountId: values.toAccountId || undefined,
                    fromEventId: values.fromEventId || undefined,
                    toEventId: values.toEventId || undefined,
                    amount,
                    referenceTransactionId: values.referenceTransactionId || undefined,
                    expenseId: values.expenseId || undefined,
                    description: values.description || undefined,
                    requestedBy: values.requestedBy || undefined,
                    approvedBy: values.approvedBy || undefined,
                    transactionDate: values.transactionDate || undefined,
                    paymentMode: (values.paymentMode || undefined) as
                        | BackendPaymentMode
                        | undefined,
                };

                if (isEdit && transaction) {
                    await updateTransaction({
                        ...base,
                        id: transaction.id,
                    } as BackendTransactionUpdateRequest);
                    toast.success("Transaction updated successfully.");
                } else {
                    await createTransaction(base);
                    toast.success("Transaction created successfully.");
                }

                await onSave();
                onClose();
            } catch (err) {
                formikHelpers.setSubmitting(false);
                const message = err instanceof Error ? err.message : "Failed to save transaction.";
                toast.error(message);
            } finally {
                setSubmitting(false);
            }
        },
        [isEdit, transaction, onSave, onClose],
    );

    if (!open) return null;

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={isEdit ? "Edit Transaction" : "Add Transaction"}
            description={
                isEdit
                    ? "Update the transaction details below. createdDate and updatedDate are managed by the backend."
                    : "Enter the details for the new transaction."
            }
            size="xxl"
            showCloseIcon
            icon={
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                    <Plus size={20} aria-hidden="true" />
                </span>
            }
        >
            <Formik
                initialValues={initialValues}
                enableReinitialize
                validationSchema={validationSchema}
                onSubmit={handleSave}
            >
                {({ isSubmitting, errors, touched, setFieldValue, values }) => (
                    <Form noValidate>
                        <ModalBody className="space-y-5">
                            {!isEdit && (
                                <div className="rounded-lg border border-warning bg-warning-light p-3">
                                    <div className="flex items-center gap-2 mb-2">
                                        <AlertCircle
                                            size={16}
                                            className="text-warning"
                                            aria-hidden="true"
                                        />
                                        <p className="text-xs font-semibold text-warning uppercase tracking-wider">
                                            Manual Transaction Warning
                                        </p>
                                    </div>
                                    <p className="text-xs text-warning-foreground">
                                        Manually adding a transaction will not automatically update
                                        expenses or fund allocation amounts. Verify the amounts and
                                        accounts are correct before saving.
                                    </p>
                                </div>
                            )}
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                <div className="flex flex-col gap-1.5">
                                    <label className="flex min-h-5 flex-wrap items-center gap-1.5 font-medium text-foreground">
                                        Transaction Type <RequiredMark />
                                    </label>
                                    <FormikFieldSelect
                                        name="transactionType"
                                        options={ALL_TRANSACTION_TYPES.map(t => ({
                                            label: getTransactionTypeLabel(t),
                                            value: t,
                                        }))}
                                        placeholder="Select type"
                                        isClearable={false}
                                        wrapperClassName="w-full"
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="flex min-h-5 flex-wrap items-center gap-1.5 font-medium text-foreground">
                                        Status <RequiredMark />
                                    </label>
                                    <FormikFieldSelect
                                        name="transactionStatus"
                                        options={ALL_TRANSACTION_STATUSES.map(s => ({
                                            label: getTransactionStatusLabel(s),
                                            value: s,
                                        }))}
                                        placeholder="Select status"
                                        isClearable={false}
                                        wrapperClassName="w-full"
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="flex min-h-5 flex-wrap items-center gap-1.5 font-medium text-foreground">
                                        Amount <RequiredMark />
                                    </label>
                                    <FormikFieldInput
                                        name="amount"
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        placeholder="0.00"
                                        disabled={isDisabled("amount")}
                                        wrapperClassName="w-full"
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="flex min-h-5 flex-wrap items-center gap-1.5 font-medium text-foreground">
                                        Transaction Date <RequiredMark />
                                    </label>
                                    <FormikFieldDatePicker
                                        name="transactionDate"
                                        showTimeSelect
                                        dateFormat="MMM d, yyyy h:mm aa"
                                        wrapperClassName="w-full"
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="flex min-h-5 flex-wrap items-center gap-1.5 font-medium text-foreground">
                                        From User
                                    </label>
                                    <FormikFieldSelect
                                        name="fromUserId"
                                        options={userOptions}
                                        placeholder="Select user"
                                        isDisabled={isDisabled("fromUserId")}
                                        wrapperClassName="w-full"
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="flex min-h-5 flex-wrap items-center gap-1.5 font-medium text-foreground">
                                        To User
                                    </label>
                                    <FormikFieldSelect
                                        name="toUserId"
                                        options={userOptions}
                                        placeholder="Select user"
                                        isDisabled={isDisabled("toUserId")}
                                        wrapperClassName="w-full"
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="flex min-h-5 flex-wrap items-center gap-1.5 font-medium text-foreground">
                                        Event
                                    </label>
                                    <FormikFieldSelect
                                        name="eventId"
                                        options={eventSelectOptions}
                                        placeholder="Select event"
                                        isDisabled={isDisabled("eventId")}
                                        wrapperClassName="w-full"
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="flex min-h-5 flex-wrap items-center gap-1.5 font-medium text-foreground">
                                        From Account ID
                                    </label>
                                    <FormikFieldInput
                                        name="fromAccountId"
                                        placeholder="Account ID"
                                        disabled={isDisabled("fromAccountId")}
                                        wrapperClassName="w-full"
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="flex min-h-5 flex-wrap items-center gap-1.5 font-medium text-foreground">
                                        To Account ID
                                    </label>
                                    <FormikFieldInput
                                        name="toAccountId"
                                        placeholder="Account ID"
                                        disabled={isDisabled("toAccountId")}
                                        wrapperClassName="w-full"
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="flex min-h-5 flex-wrap items-center gap-1.5 font-medium text-foreground">
                                        From Event ID
                                    </label>
                                    <FormikFieldInput
                                        name="fromEventId"
                                        placeholder="Event ID"
                                        disabled={isDisabled("fromEventId")}
                                        wrapperClassName="w-full"
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="flex min-h-5 flex-wrap items-center gap-1.5 font-medium text-foreground">
                                        To Event ID
                                    </label>
                                    <FormikFieldInput
                                        name="toEventId"
                                        placeholder="Event ID"
                                        disabled={isDisabled("toEventId")}
                                        wrapperClassName="w-full"
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="flex min-h-5 flex-wrap items-center gap-1.5 font-medium text-foreground">
                                        Reference Transaction ID
                                    </label>
                                    <FormikFieldInput
                                        name="referenceTransactionId"
                                        placeholder="Reference ID"
                                        wrapperClassName="w-full"
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="flex min-h-5 flex-wrap items-center gap-1.5 font-medium text-foreground">
                                        Expense ID
                                    </label>
                                    <FormikFieldInput
                                        name="expenseId"
                                        placeholder="Expense ID"
                                        disabled={isDisabled("expenseId")}
                                        wrapperClassName="w-full"
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="flex min-h-5 flex-wrap items-center gap-1.5 font-medium text-foreground">
                                        Description
                                    </label>
                                    <FormikFieldInput
                                        name="description"
                                        placeholder="Description"
                                        wrapperClassName="w-full"
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="flex min-h-5 flex-wrap items-center gap-1.5 font-medium text-foreground">
                                        Requested By
                                    </label>
                                    <UserSelectDropdown
                                        value={values.requestedBy || ""}
                                        onChange={name => setFieldValue("requestedBy", name)}
                                        placeholder="Requested by"
                                        wrapperClassName="w-full"
                                        isClearable={false}
                                        smallLabel
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="flex min-h-5 flex-wrap items-center gap-1.5 font-medium text-foreground">
                                        Approved By
                                    </label>
                                    <UserSelectDropdown
                                        value={values.approvedBy || ""}
                                        onChange={name => setFieldValue("approvedBy", name)}
                                        placeholder="Approved by"
                                        wrapperClassName="w-full"
                                        isClearable={false}
                                        smallLabel
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="flex min-h-5 flex-wrap items-center gap-1.5 font-medium text-foreground">
                                        Payment Mode
                                    </label>
                                    <FormikFieldSelect
                                        name="paymentMode"
                                        options={PAYMENT_MODE_OPTIONS}
                                        placeholder="Select mode"
                                        wrapperClassName="w-full"
                                    />
                                </div>
                            </div>

                            {Object.keys(errors).length > 0 && (
                                <div className="rounded-lg border border-error bg-error-light p-3">
                                    <div className="flex items-center gap-2 mb-2">
                                        <AlertCircle
                                            size={16}
                                            className="text-error"
                                            aria-hidden="true"
                                        />
                                        <p className="text-xs font-semibold text-error uppercase tracking-wider">
                                            Validation Errors
                                        </p>
                                    </div>
                                    <ul className="text-xs text-error-foreground space-y-1 list-disc pl-5">
                                        {Object.entries(errors).map(([field, message]) => (
                                            <li key={field}>
                                                {touched[field as keyof typeof errors] && message}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </ModalBody>
                        <ModalFooter className="flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                Fields marked <span className="font-semibold text-error">*</span>{" "}
                                are required.
                            </p>
                            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={onClose}
                                    disabled={isSubmitting}
                                    className="w-full sm:w-auto"
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="submit"
                                    isLoading={isSubmitting || submitting}
                                    disabled={isSubmitting || submitting}
                                    className="w-full sm:w-auto"
                                >
                                    {isSubmitting || submitting
                                        ? "Saving..."
                                        : isEdit
                                          ? "Update Transaction"
                                          : "Add Transaction"}
                                </Button>
                            </div>
                        </ModalFooter>
                    </Form>
                )}
            </Formik>
        </Modal>
    );
}
