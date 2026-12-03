export type ClientType = "CORPORATE" | "PERSONAL" | "OTHER";

export interface ClientFormData {
    name: string;
    email: string;
    phone: string;
    address: string;
    poc: string;
    gst: string;
    pan: string;
    gstCertificate: string;
    clientType: ClientType;
    state: string;
    stateCode: string;
    isSez: boolean;
     customerType?: string;
}

export interface Client extends ClientFormData {
    id: string;
}
