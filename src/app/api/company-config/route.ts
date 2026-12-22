import { NextResponse, type NextRequest } from "next/server";
import { companyConfig, tenantToCompanyCode, type CompanyCode, type TenantCode } from "@/config/company-config";

export async function GET(request: NextRequest) {
    const tenantHeader = request.headers.get("x-tenant-id");

    const companyCode: CompanyCode =
        tenantHeader && tenantHeader in tenantToCompanyCode
            ? (tenantToCompanyCode[tenantHeader as TenantCode] as CompanyCode)
            : "DEFAULT";

    const company = companyConfig[companyCode];

    return NextResponse.json(company);
}
