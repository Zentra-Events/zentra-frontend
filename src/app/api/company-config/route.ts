import { NextResponse } from "next/server";
import { companyConfig } from "@/config/company-config";

export async function GET() {
    const companyCode = process.env.COMPANY_CODE;

    if (!companyCode || !(companyCode in companyConfig)) {
        return NextResponse.json(
            { message: "Invalid or missing COMPANY_CODE" },
            { status: 500 }
        );
    }

    const company = companyConfig[companyCode as keyof typeof companyConfig];

    return NextResponse.json(company);
}