export const tenantToCompanyCode = {
    ARUN: "BEGOOD",
    SUJITH: "EXCITO",
    DEFAULT: "DEFAULT",
} as const;

export type TenantCode = keyof typeof tenantToCompanyCode;

export const companyConfig = {
    BEGOOD: {
        companyName: "BE GOOD",
        logo: "/BeGoodLogo.jpg",
        address: "98/1380, Manvila Kulathur, Thiruvananthapuram, Kerala 695583",
        phone: "8590108979 / 9745404433",
        pan: "AAWFB7764N",
        gstin: "32AAWFB7764N1ZM",
        bankName: "Axis Bank",
        bankAccountNumber: "920020067000851",
        bankIfscCode: "UTIB0000802",
        stateCode: "32",
        seal: "/BeGoodSeal.png",
        signature: "/BeGoodSignature.png",
    },

    EXCITO: {
        companyName: "Excito Events",
        logo: "/excito-logo.png",
        address:
            "EVRA 387, Eswara Vilasam Road, Vazhuthacaud, Thycaud, Trivandrum-695014, Kerala, India",
        phone: "0471 4011101",
        website: "www.excito.in",
        pan: "AAFFE3741D",
        gstin: "32AAFFE3741D1Z0",
        bankName: "Indian Overseas Bank",
        bankAccountNumber: "268402000000039",
        bankIfscCode: "IOBA0002684",
        branch: "Sasthamangalam",
        stateCode: "32",
        seal: "/ExcitoSeal.png",
        signature: "/ExcitoSignature.png",
    },

    DEFAULT: {
        companyName: "Zentra",
        logo: "/logo.svg",
        address: "Zentra Address",
        phone: "+91 1234567890",
        pan: "GBN12345A",
        gstin: "32GBN12345A1Z0",
        bankName: "Test Bank Name",
        bankAccountNumber: "1234567890",
        bankIfscCode: "TBN1234567",
        stateCode: "32",
        seal: "",
        signature: "",
    },
} as const;

export type CompanyCode = keyof typeof companyConfig;

export function getCompanyCodeFromTenant(tenantCode: TenantCode): CompanyCode {
    return tenantToCompanyCode[tenantCode];
}

export function getCompanyConfig(companyCode: CompanyCode) {
    return companyConfig[companyCode];
}
