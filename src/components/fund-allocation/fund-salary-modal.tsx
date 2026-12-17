"use client";

import React, { useMemo } from "react";
import { CreditCard } from "lucide-react";
import { Formik, Form, type FormikHelpers } from "formik";
import * as Yup from "yup";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { FormikFieldDatePicker } from "@/components/ui/formik-field-date-picker";
import { FormikFieldInput } from "@/components/ui/formik-field-input";
import { Input } from "@/components/ui/input";
import { Modal, ModalBody, ModalFooter } from "@/components/ui/modal";
import { EventDropdown } from "@/components/fund-allocation/event-dropdown";
import { allocateSalary } from "@/lib/api/fund-allocation";
import type { User } from "@/types/user";

interface FundSalaryModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: () => Promise<void>;
    userId: string;
    userName: string;
    eventId: string;
    eventName: string;
    parentAccountId: string;
    users: User[];
}

interface FundSalaryFormValues {
    userId: string;
    userName: string;
    eventId: string;
    eventName: string;
    salaryAmount: string;
    paymentDate: string;
    parentAccountId: string;
}

const validationSchema = Yup.object({
    userId: Yup.string().required("User is required"),
    eventId: Yup.string().required("Event is required"),
    salaryAmount: Yup.string()
        .trim()
        .required("Salary amount is required")
        .test(
            "is-valid-amount",
            "Enter a valid salary amount (zero or greater)",
            function (value) {
                if (value === undefined || value === null || value === "") {
                    return false;
                }
                const parsed = parseFloat(value);
                return Number.isFinite(parsed) && parsed >= 0;
            },
        ),
    paymentDate: Yup.string().required("Payment date is required"),
});

function RequiredMark() {
    return <span className="text-error" aria-hidden="true">*</span>;
}

export function FundSalaryModal({
    isOpen,
    onClose,
    onSave,
    userId,
    userName,
    eventId,
    eventName,
    parentAccountId,
    users,
}: FundSalaryModalProps) {
    const initialValues: FundSalaryFormValues = useMemo(() => ({
        userId,
        userName,
        eventId,
        eventName,
        salaryAmount: "",
        paymentDate: new Date(Date.now()).toISOString(),
        parentAccountId,
    }), [userId, userName, eventId, eventName, parentAccountId]);

    const handleSave = async (
        values: FundSalaryFormValues,
        { setSubmitting }: FormikHelpers<FundSalaryFormValues>,
    ) => {
        try {
            const parsedAmount = Number(values.salaryAmount);
            if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
                setSubmitting(false);
                return;
            }

            const paymentDate = values.paymentDate || new Date(Date.now()).toISOString();

            // Send only the fields the backend SalaryAllocationRequest accepts.
            // The amount is the new total salary advance, not the difference.
            await allocateSalary({
                userId: values.userId,
                eventId: values.eventId,
                paymentDate,
                amount: parsedAmount,
                parentAccountId: values.parentAccountId,
            });

            await onSave();
            onClose();
        } catch (err) {
            setSubmitting(false);
            toast.error(err instanceof Error ? err.message : "Failed to allocate salary.");
        }
    };

    if (!isOpen) return null;

    const selectedUser = users.find(u => u.id === userId);

    return (
        <Modal
            open={isOpen}
            onClose={onClose}
            title="Allocate Salary"
            description="Record salary allocated or paid to a team member against an event."
            size="xl"
            showCloseIcon
            icon={
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-light text-primary">
                    <CreditCard size={20} aria-hidden="true" />
                </span>
            }
        >
            <Formik
                initialValues={initialValues}
                enableReinitialize
                validationSchema={validationSchema}
                onSubmit={handleSave}
            >
                {({ isSubmitting, values, setFieldValue, errors, touched }) => (
                    <Form noValidate>
                        <ModalBody className="space-y-5">
                            <div className="grid grid-cols-1 gap-4">
                                <div className="flex flex-col gap-1.5">
                                    <label className="flex min-h-5 flex-wrap items-center gap-1.5 font-medium text-foreground">
                                        User <RequiredMark />
                                    </label>
                                    <Input
                                        value={selectedUser?.name || values.userName}
                                        readOnly
                                        disabled
                                        className="flex h-10 w-full rounded-md border border-input bg-surface px-3 py-2 text-sm text-foreground transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <EventDropdown
                                        name="eventId"
                                        label={
                                            <span className="inline-flex items-center gap-1">
                                                Event <RequiredMark />
                                            </span>
                                        }
                                        placeholder="Select event"
                                        isClearable
                                        onSelect={opt => {
                                            setFieldValue(
                                                "eventName",
                                                opt?.label ?? values.eventName,
                                            );
                                            setFieldValue(
                                                "parentAccountId",
                                                opt?.id ?? "",
                                            );
                                        }}
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <FormikFieldInput
                                        name="salaryAmount"
                                        label={
                                            <span className="inline-flex items-center gap-1">
                                                Salary Amount <RequiredMark />
                                            </span>
                                        }
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        placeholder="0.00"
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <FormikFieldDatePicker
                                        name="paymentDate"
                                        label="Payment Date"
                                        placeholderText="Select date"
                                        showTimeSelect={false}
                                        dateFormat="MMM d, yyyy"
                                        error={touched.paymentDate ? errors.paymentDate : undefined}
                                    />
                                </div>
                            </div>
                        </ModalBody>
                        <ModalFooter className="flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                Fields marked <span className="font-semibold text-error">*</span> are required.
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
                                    isLoading={isSubmitting}
                                    disabled={isSubmitting}
                                    className="w-full sm:w-auto"
                                >
                                    {isSubmitting ? "Allocating..." : "Allocate Salary"}
                                </Button>
                            </div>
                        </ModalFooter>
                    </Form>
                )}
            </Formik>
        </Modal>
    );
}
