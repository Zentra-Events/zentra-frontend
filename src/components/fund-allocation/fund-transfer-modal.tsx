"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Formik, Form, type FormikHelpers } from "formik";
import * as Yup from "yup";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { FormikFieldDatePicker } from "@/components/ui/formik-field-date-picker";
import { FormikFieldInput } from "@/components/ui/formik-field-input";
import { FormikFieldSelect } from "@/components/ui/formik-field-select";
import { Input } from "@/components/ui/input";
import { Modal, ModalBody, ModalFooter } from "@/components/ui/modal";
import { EventDropdown } from "@/components/fund-allocation/event-dropdown";
import { fetchFundAllocationDropdownOptions, transferFund } from "@/lib/api/fund-allocation";
import type { FundViewMode, FundAllocationDropdownOption } from "@/types/fund-allocation";
import type { User } from "@/types/user";

interface FundTransferModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: () => Promise<void>;
    viewMode: FundViewMode;
    sourceUserId: string;
    sourceUserName: string;
    sourceEventId: string;
    sourceEventName: string;
    users: User[];
}

interface FundTransferFormValues {
    sourceUserId: string;
    sourceUserName: string;
    sourceEventId: string;
    sourceEventName: string;
    destinationUserId: string;
    destinationUserName: string;
    destinationEventId: string;
    destinationEventName: string;
    amount: string;
    transactionDate: string;
}

const createValidationSchema = (viewMode: FundViewMode) =>
    Yup.object({
        sourceEventId: Yup.string().required("Source event is required"),
        sourceUserId:
            viewMode === "user-wise"
                ? Yup.string().required("Source user is required")
                : Yup.string().optional(),
        destinationUserId:
            viewMode === "user-wise"
                ? Yup.string()
                      .required("Destination user is required")
                      .test(
                          "destination-user-different",
                          "Destination user must differ from source user",
                          function (value) {
                              const { sourceUserId } = (this as unknown as {
                                  parent: { sourceUserId: string };
                              }).parent;
                              return Boolean(value && value !== sourceUserId);
                          },
                      )
                : Yup.string().optional(),
        destinationEventId:
            viewMode === "event-wise"
                ? Yup.string()
                      .required("Destination event is required")
                      .test(
                          "destination-event-different",
                          "Destination event must differ from source event",
                          function (value) {
                              const { sourceEventId } = (this as unknown as {
                                  parent: { sourceEventId: string };
                              }).parent;
                              return Boolean(value && value !== sourceEventId);
                          },
                      )
                : Yup.string().optional(),
        amount: Yup.string()
            .trim()
            .required("Transfer amount is required")
            .test("is-positive-amount", "Amount must be greater than 0", function (value) {
                return Boolean(value && parseFloat(value || "0") > 0);
            }),
        transactionDate: Yup.string().required("Transfer date is required"),
    });

function RequiredMark() {
    return <span className="text-error" aria-hidden="true">*</span>;
}

export function FundTransferModal({
    isOpen,
    onClose,
    onSave,
    viewMode,
    sourceUserId,
    sourceUserName,
    sourceEventId,
    sourceEventName,
    users,
}: FundTransferModalProps) {
    const isEventWise = viewMode === "event-wise";

    const initialValues: FundTransferFormValues = useMemo(() => ({
        sourceUserId: isEventWise ? "" : sourceUserId,
        sourceUserName: isEventWise ? "" : sourceUserName,
        sourceEventId,
        sourceEventName,
        destinationUserId: "",
        destinationUserName: "",
        destinationEventId: "",
        destinationEventName: "",
        amount: "",
        transactionDate: new Date(Date.now()).toISOString(),
    }), [isEventWise, sourceUserId, sourceUserName, sourceEventId, sourceEventName]);

    const [userOptions, setUserOptions] = useState<FundAllocationDropdownOption[]>([]);
    const [userOptionsLoading, setUserOptionsLoading] = useState(false);
    const [userOptionsError, setUserOptionsError] = useState<string | null>(null);
    const pendingEventIdRef = useRef<string | null>(null);
    /** The source event id we last (re)loaded users for, used to distinguish a
     *  fresh card preset applied via props from a user-driven event switch. */
    const prevSourceEventIdRef = useRef<string | null>(null);

    const loadUserOptions = useCallback(async (eventId: string) => {
        pendingEventIdRef.current = eventId;
        setUserOptionsLoading(true);
        setUserOptionsError(null);
        try {
            const optionValues = await fetchFundAllocationDropdownOptions("USER", eventId);
            if (pendingEventIdRef.current !== eventId) return;
            // Resolve display labels from the page-fetched users list so the
            // dropdown shows the user's name even when the API returns only userId.
            setUserOptions(
                optionValues
                    .map(opt => {
                        const user = users.find(u => u.id === opt.value);
                        return { value: opt.value, label: user ? user.name : opt.label };
                    })
                    .sort((a, b) => a.label.localeCompare(b.label)),
            );
        } catch (err) {
            if (pendingEventIdRef.current !== eventId) return;
            setUserOptionsError(
                err instanceof Error ? err.message : "Failed to load users for this event.",
            );
            setUserOptions([]);
        } finally {
            if (pendingEventIdRef.current === eventId) setUserOptionsLoading(false);
        }
    }, [users]);

    const handleSave = async (
        values: FundTransferFormValues,
        { setSubmitting }: FormikHelpers<FundTransferFormValues>,
    ) => {
        try {
            const parsedAmount = Number(values.amount);
            if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
                setSubmitting(false);
                return;
            }

            const transactionDate = values.transactionDate || new Date(Date.now()).toISOString();

            if (isEventWise) {
                if (!values.sourceEventId || !values.destinationEventId) {
                    setSubmitting(false);
                    return;
                }
                if (values.sourceEventId === values.destinationEventId) {
                    setSubmitting(false);
                    toast.error("Source and target events cannot be the same.");
                    return;
                }
                await transferFund({
                    sourceEventId: values.sourceEventId,
                    targetEventId: values.destinationEventId,
                    accountType: "EVENT",
                    transferDate: transactionDate,
                    transferAmount: parsedAmount,
                });
            } else {
                if (!values.sourceUserId || !values.destinationUserId) {
                    setSubmitting(false);
                    return;
                }
                if (values.sourceUserId === values.destinationUserId) {
                    setSubmitting(false);
                    toast.error("Source and target users cannot be the same.");
                    return;
                }
                await transferFund({
                    sourceUserId: values.sourceUserId,
                    targetUserId: values.destinationUserId,
                    accountType: "USER",
                    transferDate: transactionDate,
                    transferAmount: parsedAmount,
                });
            }

            await onSave();
            onClose();
        } catch (err) {
            setSubmitting(false);
            toast.error(err instanceof Error ? err.message : "Failed to transfer funds.");
        }
    };

    if (!isOpen) return null;

    return (
        <Modal
            open={isOpen}
            onClose={onClose}
            title="Transfer Fund"
            description="Transfer funds from one user/event to another."
            size="xl"
            showCloseIcon
            icon={
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-light text-primary">
                    <ArrowRight size={20} aria-hidden="true" />
                </span>
            }
        >
            <Formik
                initialValues={initialValues}
                enableReinitialize
                validationSchema={createValidationSchema(viewMode)}
                onSubmit={handleSave}
            >
                {({ isSubmitting, values, setFieldValue, errors, touched }) => {
                    // Reload event-scoped users whenever the source event changes and
                    // reset any previously selected users.
                    const latestSetFieldValue = useRef(setFieldValue);
                    latestSetFieldValue.current = setFieldValue;

                    useEffect(() => {
                        if (isEventWise) return;
                        const nextEventId = values.sourceEventId;
                        const prevEventId = prevSourceEventIdRef.current;
                        const eventChanged = prevEventId !== null && nextEventId !== prevEventId;

                        // A card preset is applied via Formik re-initialization, which sets
                        // sourceUserId to the prop value. Only clear a stale source user when
                        // the event changed and the current source user is not the applied
                        // preset (i.e. the user picked a different user or switched events
                        // manually). This keeps a fund-card's preset Source User intact
                        // across the asynchronous user-options load.
                        if (eventChanged && values.sourceUserId !== sourceUserId) {
                            latestSetFieldValue.current("sourceUserId", "");
                            latestSetFieldValue.current("destinationUserId", "");
                            setUserOptions([]);
                            setUserOptionsError(null);
                        }
                        prevSourceEventIdRef.current = nextEventId;

                        setUserOptionsLoading(false);
                        if (!nextEventId) {
                            return;
                        }
                        loadUserOptions(nextEventId);
                    }, [isEventWise, values.sourceEventId, values.sourceUserId, sourceUserId, loadUserOptions]);

                    return (
                        <Form noValidate>
                            <ModalBody className="space-y-5">
                                <div className="grid grid-cols-1 gap-4">
                                    {isEventWise ? (
                                        <>
                                            {/* EVENT tab: source event is fixed to the selected event. */}
                                            <div className="flex flex-col gap-1.5">
                                                <label className="flex min-h-5 flex-wrap items-center gap-1.5 font-medium text-foreground">
                                                    Source Event <RequiredMark />
                                                </label>
                                                <Input
                                                    value={
                                                        values.sourceEventName || sourceEventName
                                                    }
                                                    readOnly
                                                    disabled
                                                    className="flex h-10 w-full rounded-md border border-input bg-surface px-3 py-2 text-sm text-foreground transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                                                />
                                            </div>
                                            <div className="flex flex-col gap-1.5">
                                                <EventDropdown
                                                    name="destinationEventId"
                                                    label={
                                                        <span className="inline-flex items-center gap-1">
                                                            Destination Event <RequiredMark />
                                                        </span>
                                                    }
                                                    excludeValue={values.sourceEventId}
                                                    placeholder="Select destination event"
                                                    isClearable
                                                />
                                            </div>
                                        </>
                                    ) : (
                                        <>
                                            {/* USER tab: pick an event, then its users on both sides. */}
                                            <div className="flex flex-col gap-1.5">
                                                <EventDropdown
                                                    name="sourceEventId"
                                                    label={
                                                        <span className="inline-flex items-center gap-1">
                                                            Source Event <RequiredMark />
                                                        </span>
                                                    }
                                                    placeholder="Select event"
                                                    isClearable
                                                />
                                            </div>
                                            <div className="flex flex-col gap-1.5">
                                                <FormikFieldSelect
                                                    name="sourceUserId"
                                                    label={
                                                        <span className="inline-flex items-center gap-1">
                                                            Source User <RequiredMark />
                                                        </span>
                                                    }
                                                    options={userOptions}
                                                    placeholder={
                                                        userOptionsLoading
                                                            ? "Loading users..."
                                                            : "Select source user"
                                                    }
                                                    isDisabled={userOptionsLoading}
                                                    isClearable
                                                />
                                            </div>
                                            <div className="flex flex-col gap-1.5">
                                                <FormikFieldSelect
                                                    name="destinationUserId"
                                                    label={
                                                        <span className="inline-flex items-center gap-1">
                                                            Destination User <RequiredMark />
                                                        </span>
                                                    }
                                                    options={userOptions}
                                                    placeholder={
                                                        userOptionsLoading
                                                            ? "Loading users..."
                                                            : "Select destination user"
                                                    }
                                                    isDisabled={userOptionsLoading}
                                                    isClearable
                                                />
                                            </div>
                                            {userOptionsLoading && (
                                                <p className="text-xs text-muted-foreground">
                                                    Loading users for the selected event...
                                                </p>
                                            )}
                                            {userOptionsError && (
                                                <p className="text-xs text-error">
                                                    {userOptionsError}
                                                </p>
                                            )}
                                            {!userOptionsLoading &&
                                                !userOptionsError &&
                                                values.sourceEventId &&
                                                userOptions.length === 0 && (
                                                    <p className="text-xs text-muted-foreground">
                                                        No users found for the selected event.
                                                    </p>
                                                )}
                                        </>
                                    )}
                                    <div className="flex flex-col gap-1.5">
                                        <FormikFieldInput
                                            name="amount"
                                            label={
                                                <span className="inline-flex items-center gap-1">
                                                    Transfer Amount <RequiredMark />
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
                                            name="transactionDate"
                                            label="Transfer Date"
                                            placeholderText="Select date"
                                            showTimeSelect={false}
                                            dateFormat="MMM d, yyyy"
                                            error={
                                                touched.transactionDate
                                                    ? errors.transactionDate
                                                    : undefined
                                            }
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
                                        {isSubmitting ? "Transferring..." : "Transfer Fund"}
                                    </Button>
                                </div>
                            </ModalFooter>
                        </Form>
                    );
                }}
            </Formik>
        </Modal>
    );
}
