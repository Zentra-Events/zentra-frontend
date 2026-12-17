"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Wallet, AlertCircle } from "lucide-react";
import { Formik, Form, type FormikHelpers } from "formik";
import * as Yup from "yup";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { FormikFieldDatePicker } from "@/components/ui/formik-field-date-picker";
import { FormikFieldInput } from "@/components/ui/formik-field-input";
import { Input } from "@/components/ui/input";
import { Modal, ModalBody, ModalFooter } from "@/components/ui/modal";
import { EventDropdown } from "@/components/fund-allocation/event-dropdown";
import { fetchUserFundAllocations, requestReturn } from "@/lib/api/fund-allocation";
import type { FundAllocation } from "@/types/fund-allocation";
import type { User } from "@/types/user";
import type { Event } from "@/types/event";
import { useAuth } from "@/context/auth";

interface FundReturnModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: () => Promise<void>;
    userId: string;
    userName: string;
    eventId: string;
    eventName: string;
    users: User[];
    events: Event[];
}

interface FundReturnFormValues {
    eventId: string;
    returnAmount: string;
    requestDate: string;
}

const validationSchema = Yup.object({
    eventId: Yup.string().required("Event is required"),
    returnAmount: Yup.string()
        .trim()
        .required("Return amount is required")
        .test("is-positive-amount", "Return amount must be greater than 0", function (value) {
            return Boolean(value && parseFloat(value || "0") > 0);
        }),
    requestDate: Yup.string().optional(),
});

function RequiredMark() {
    return (
        <span className="text-error" aria-hidden="true">
            *
        </span>
    );
}

export function FundReturnModal({
    isOpen,
    onClose,
    onSave,
    userId,
    userName,
    eventId,
    eventName: _eventName,
    events: _events,
    users,
}: FundReturnModalProps) {
    const { user } = useAuth();
    const currentUserId = user?.id ?? "";

    const [allocations, setAllocations] = useState<FundAllocation[]>([]);
    const [allocationsLoading, setAllocationsLoading] = useState(false);

    useEffect(() => {
        let cancelled = false;
        if (!isOpen || !userId) {
            setAllocations([]);
            setAllocationsLoading(false);
            return;
        }
        setAllocationsLoading(true);
        fetchUserFundAllocations(userId)
            .then(data => {
                if (!cancelled) setAllocations(data);
            })
            .catch(() => {
                if (!cancelled) setAllocations([]);
            })
            .finally(() => {
                if (!cancelled) setAllocationsLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [isOpen, userId]);

    const fundAllocationByEvent = useMemo(() => {
        const map = new Map<string, string>();
        for (const allocation of allocations) {
            if (allocation.accountType === "USER" && allocation.eventId) {
                map.set(allocation.eventId, allocation.id);
            }
        }
        return map;
    }, [allocations]);

    const initialValues: FundReturnFormValues = useMemo(
        () => ({
            eventId,
            returnAmount: "",
            requestDate: new Date(Date.now()).toISOString(),
        }),
        [eventId],
    );

    const handleSave = async (
        values: FundReturnFormValues,
        { setSubmitting }: FormikHelpers<FundReturnFormValues>,
    ) => {
        try {
            const parsedAmount = Number(values.returnAmount);
            if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
                setSubmitting(false);
                return;
            }

            if (!userId) {
                setSubmitting(false);
                toast.error("User is required to request a return.");
                return;
            }

            const fundAllocationId = fundAllocationByEvent.get(values.eventId);
            if (!fundAllocationId) {
                setSubmitting(false);
                toast.error("No fund allocation found for the selected event.");
                return;
            }

            await requestReturn({
                fundAllocationId,
                userId,
                eventId: values.eventId,
                returnAmount: parsedAmount,
                currentUserId,
            });

            await onSave();
            onClose();
        } catch (err) {
            setSubmitting(false);
            toast.error(err instanceof Error ? err.message : "Failed to request return.");
        }
    };

    if (!isOpen) return null;

    const selectedUser = users.find(u => u.id === userId);

    return (
        <Modal
            open={isOpen}
            onClose={onClose}
            title="Request Return"
            description="Record a request for a user to return unused funds allocated for an event."
            size="xl"
            showCloseIcon
            icon={
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-warning-light text-warning">
                    <Wallet size={20} aria-hidden="true" />
                </span>
            }
        >
            <Formik
                initialValues={initialValues}
                enableReinitialize
                validationSchema={validationSchema}
                onSubmit={handleSave}
            >
                {({ isSubmitting }) => (
                    <Form noValidate>
                        <ModalBody className="space-y-5">
                            <div className="grid grid-cols-1 gap-4">
                                <div className="flex flex-col gap-1.5">
                                    <label className="flex min-h-5 flex-wrap items-center gap-1.5 font-medium text-foreground">
                                        User <RequiredMark />
                                    </label>
                                    <Input
                                        value={selectedUser?.name || userName}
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
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <FormikFieldInput
                                        name="returnAmount"
                                        label={
                                            <span className="inline-flex items-center gap-1">
                                                Return Amount <RequiredMark />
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
                                        name="requestDate"
                                        label="Request Date"
                                        placeholderText="Select date"
                                        showTimeSelect={false}
                                        dateFormat="MMM d, yyyy"
                                    />
                                </div>
                            </div>

                            <div className="rounded-lg border border-border bg-info-light p-3">
                                <div>
                                    <div className="flex-1 flex items-center gap-2 mb-2">
                                        <AlertCircle
                                            size={16}
                                            className="text-info"
                                            aria-hidden="true"
                                        />
                                        <p className="text-xs font-semibold text-info uppercase tracking-wider">
                                            Return Workflow
                                        </p>
                                    </div>
                                    <ul className="text-xs text-info-foreground space-y-1 list-disc pl-5">
                                        <li>Request Created – Pending.</li>
                                        <li>Return Received – Finance verifies and confirms.</li>
                                        <li>Return Completed – Balances updated.</li>
                                    </ul>
                                </div>
                            </div>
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
                                    disabled={isSubmitting || allocationsLoading}
                                    className="w-full sm:w-auto"
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="submit"
                                    isLoading={isSubmitting}
                                    disabled={isSubmitting || allocationsLoading}
                                    className="w-full sm:w-auto"
                                >
                                    {isSubmitting ? "Requesting..." : "Request Return"}
                                </Button>
                            </div>
                        </ModalFooter>
                    </Form>
                )}
            </Formik>
        </Modal>
    );
}
