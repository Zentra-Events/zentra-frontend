
"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { indianStates } from "@/constants/indian-states";

interface ClientBillFormProps {
    children?: ReactNode;
    onBack: () => void;
    clientName: string;
    gst: string;
    pan: string;
    contact: string;
    phone: string;
    billingAddress: string;
    // Company bank details
    bankName?: string;
    accountNumber?: string;
    ifscCode?: string;
    branch?: string;

    clientState?: string;
    clientStateCode?: string;
    clientIsSez?: boolean; 
    customerType?: string;
     onTaxDetailsChange?: (values: {
        state: string;
        stateCode: string;
        isSez: boolean;
    }) => void;
    onClientDetailsChange?: (values: ClientBillDetails) => void;
}

interface ClientBillDetails {
    clientName: string;
    gst: string;
    pan: string;
    contact: string;
    phone: string;
    billingAddress: string;
    state: string;
    isSez: boolean;
    customerType: string;
    companyName: string;
    bankName: string;
    accountNumber: string;
     stateCode: string;
    ifscCode: string;
    branch: string;
    
}



export function ClientBillForm({
    children,
    onBack,
    clientName,
    gst,
    pan,
    contact,
    phone,
    billingAddress,
    onTaxDetailsChange,
    onClientDetailsChange,
    clientState = "",
    clientStateCode = "",
    clientIsSez = false,
customerType = "",
    bankName = "",
accountNumber = "",
ifscCode = "",
branch = "",
}: ClientBillFormProps) {
    const [clientDetailsOpen, setClientDetailsOpen] = useState(false);

    const [details, setDetails] = useState<ClientBillDetails>({
        clientName,
        gst,
        pan,
        contact,
        phone,
        billingAddress,
        state: clientState,
        stateCode: clientStateCode,
        isSez: clientIsSez,
        customerType,
        companyName: "",
        bankName: "",
        accountNumber: "",
        ifscCode: "",
        branch: "",
    });

useEffect(() => {
    setDetails((previous) => ({
        ...previous,
        clientName,
        gst,
        pan,
        contact,
        phone,
        billingAddress,
        state: clientState,
        stateCode: clientStateCode,
        // Preserve the Customer Type selected by the user.
        customerType,
isSez:
    customerType === "SEZ_UNIT" ||
    customerType === "SEZ_DEVELOPER",
    }));
}, [
    clientName,
    gst,
    pan,
    contact,
    phone,
    billingAddress,
    clientState,
    clientStateCode,
]);

   const handleChange = (
    field: keyof ClientBillDetails,
    value: string
) => {
    setDetails((previous) => {
        const updatedDetails = {
            ...previous,
            [field]: value,
        };

        onClientDetailsChange?.(updatedDetails);

        return updatedDetails;
    });
};

    const inputClass =
        "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary";

    const renderInput = (
        label: string,
       field: Exclude<keyof ClientBillDetails, "isSez">
    ) => (
        <div>
            <label className="mb-1 block text-xs text-muted-foreground">
                {label}
            </label>
            <input
                className={inputClass}
                value={details[field]}
                onChange={(e) => handleChange(field, e.target.value)}
            />
        </div>
    );

    return (
        <div className="space-y-5">
            <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground">
                    Create Client Bill
                </h3>

                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    icon={<ArrowLeft size={14} />}
                    onClick={onBack}
                >
                    Back to Client Bills
                </Button>
            </div>

            <section className="rounded-lg border border-border bg-surface p-4">
                <button
                    type="button"
                    onClick={() => setClientDetailsOpen(!clientDetailsOpen)}
                    className="flex w-full items-center justify-between gap-3"
                >
                    <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-foreground">
                        <Receipt size={14} className="text-muted-foreground" />
                        Client details
                    </h4>

                    <span className="text-xs text-muted-foreground">
                        {clientDetailsOpen ? "▲" : "▼"}
                    </span>
                </button>

                
{clientDetailsOpen && (
    <div className="mt-4 space-y-5">

        {/* Client Details */}
      <div className="space-y-4">
    <h4 className="text-sm font-semibold text-foreground">
        Client Information
    </h4>

    <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">

        {/* First column: Client Name and Billing Address */}
        <div className="space-y-4">
            {renderInput("Client Name", "clientName")}

            <div>
                <label className="mb-1 block text-xs text-muted-foreground">
                    Billing Address
                </label>
                <textarea
                    className={inputClass}
                    rows={4}
                    value={details.billingAddress}
                    onChange={(e) =>
                        handleChange("billingAddress", e.target.value)
                    }
                />
            </div>
        </div>

        {/* Second column: GSTIN */}
        <div className="space-y-4">
            {renderInput("GSTIN", "gst")}
{renderInput("Contact Person", "contact")}
    {renderInput("Phone", "phone")}
           
        </div>

        {/* Third column: PAN and Contact */}
        <div className="space-y-4">
            {renderInput("PAN", "pan")}
             <label className="mb-1 block text-xs text-muted-foreground">
                    State *
                </label>
                <select
                    className={inputClass}
                    value={details.state}
       onChange={(e) => {
    const selectedState = e.target.value;

    const selected = indianStates.find(
        (item) => item.value === selectedState
    );

    const stateCode = selected?.code ?? "";

    const updatedDetails = {
        ...details,
        state: selectedState,
        stateCode,
    };

    setDetails(updatedDetails);

    onClientDetailsChange?.(updatedDetails);

    onTaxDetailsChange?.({
        state: selectedState,
        stateCode,
        isSez: updatedDetails.isSez,
    });
}}
                >
                    <option value="">Select State</option>
                    {indianStates.map((item) => (
    <option key={item.value} value={item.value}>
        {item.label}
    </option>
))}
                </select>

                 <label className="mb-1 block text-xs text-muted-foreground">
        State Code
    </label>
    <input
        className={`${inputClass} bg-muted`}
        value={
            indianStates.find(
                (item) => item.value === details.state
            )?.code ?? details.stateCode
        }
        readOnly
        placeholder="Auto-filled"
    />
        </div>
         
            

         <div className="space-y-4">

    {/* Customer Type */}
    
        <label className="mb-1 block text-xs text-muted-foreground">
            Customer Type *
        </label>

        <select
            className={inputClass}
            value={details.customerType}
          onChange={(e) => {
    const customerType = e.target.value;

    const isSez =
        customerType === "SEZ_UNIT" ||
        customerType === "SEZ_DEVELOPER";

    const updatedDetails = {
        ...details,
        customerType,
        isSez,
    };

    setDetails(updatedDetails);

    onClientDetailsChange?.(updatedDetails);

    onTaxDetailsChange?.({
        state: updatedDetails.state,
        stateCode: updatedDetails.stateCode,
        isSez,
    });
}}
        >
            <option value="">Select Customer Type</option>
            <option value="REGULAR">Regular (B2B)</option>
            <option value="SEZ_UNIT">SEZ Unit</option>
            <option value="SEZ_DEVELOPER">SEZ Developer</option>
            <option value="UNREGISTERED">Unregistered (B2C)</option>
            <option value="EXPORT">Export</option>
        </select>
    

    {/* SEZ Client - Read Only */}
    <div>
        <label className="mb-1 block text-xs text-muted-foreground">
            SEZ Client
        </label>

        <input
            className={`${inputClass} bg-muted`}
            value={details.isSez ? "Yes" : "No"}
            readOnly
        />
    </div>

</div>
        

    </div>
</div>

       {/* Bank Account Details */}
<div className="rounded-lg border border-border p-4 space-y-4">
    <div>
        <h4 className="text-sm font-semibold text-foreground">
            🏦 Our Bank Details (For Payments)
        </h4>
        <p className="text-xs text-muted-foreground mt-1">
            ℹ These company bank details will be shared with your client.
        </p>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
 {
    label: "Bank Name",
    value: bankName,
},
{
    label: "Account Number",
    value: accountNumber,
},
{
    label: "IFSC Code",
    value: ifscCode,
},
{
    label: "Branch",
    value: branch,
},
        ].map((detail) => (
            <div
                key={detail.label}
                className="rounded-md border border-border bg-muted/30 p-3"
            >
                <p className="text-xs text-muted-foreground mb-1">
                    {detail.label}
                </p>
                <p className="text-sm font-medium text-foreground break-all">
                    {detail.value || "—"}
                </p>
            </div>
        ))}
    </div>
</div>
    </div>
)}

            </section>

            {children}
        </div>
    );
}
