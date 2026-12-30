// Centralized API endpoint definitions for Zentra

export const API_ENDPOINTS = {
    enquiries: {
        list: "/api/enquiries",
        detail: (id: string | number) => `/api/enquiries/${id}`,
        clientSummary: "/api/enquiries/client-enquiry-summary",
        clone: "/api/enquiries/clone",
        notes: (id: string | number) => `/api/enquiries/${id}/notes`,
    },
    events: {
        list: "/api/events",
        // Event detail now queried via /by-eventid?eventID=<id>
        detail: (id: string | number) => `/api/events/by-eventid?eventID=${id}`,
        update: (id: string | number) => `/api/events/${id}`,
        versions: (eventID: string | number) => `/api/events/versions?eventID=${eventID}`,
        updateStatus: (eventID: string | number, versionID: string | number, status: string) =>
            `/api/events/updateStatus?eventID=${eventID}&versionID=${versionID}&status=${status}`,
        mergeEstimate: "/api/events/merge-estimate",
        sendInvoice: "/api/events/send-invoice",
        clone: "/api/events/clone",
    },
    clients: {
        list: "/api/clients",
        detail: (id: string | number) => `/api/clients/${id}`,
        get: (id: string | number) => `/api/clients/get?id=${id}`,
    },
    checklists: {
        list: "/api/checklists",
        detail: (id: string | number) => `/api/checklists/${id}`,
    },
    inventory: {
        list: "/api/inventory",
        detail: (id: string | number) => `/api/inventory/${id}`,
        checkUsage: (id: string | number) => `/api/inventory/check-usage/${id}`,
        dropdown: "/api/inventory",
    },
    vendors: {
        list: "/api/vendors",
    },
    estimates: {
        list: "/api/estimates",
        detail: (id: string | number) => `/api/estimates/${id}`,
        byEnquiry: (id: string | number) => `/api/estimates/by-enquiry/${id}`,
        netTotal: (eventId: string | number) => `/api/estimates/net-total?eventID=${eventId}`,
        delete: (id: string | number) =>
            `/api/estimates/${encodeURIComponent(String(id))}`,
    },
    auth: {
        login: "/api/login",
        forgotPassword: "/api/forgot-password",
    },
    notifications: {
        list: "/api/notifications",
        sendEmail: "/api/notifications/send-email",
    },
    users: "/api/users",
    dashboard: {
        summary: "/api/dashboard/summary",
        calendarEvents: "/api/dashboard/calendar-events",
        upcomingEvents: "/api/dashboard/upcoming-events",
        recentClients: "/api/dashboard/recent-clients",
        recentEstimates: "/api/dashboard/recent-estimates",
        recentEnquiries: "/api/dashboard/recent-enquiries",
    },
    bills: {
        list: "/api/bills",
        detail: (id: string | number) => `/api/bills/${id}`,
        // The backend exposes client and vendor bills on separate collections
        // (`/api/client-bills` and `/api/vendor-bills`).
        client: {
            list: "/api/client-bills",
            detail: (id: string | number) => `/api/client-bills/${id}`,
            // Bills of a single event, filtered on the backend by `eventID`.
            event: (eventID: string | number) =>
                `/api/client-bills/event?eventID=${encodeURIComponent(String(eventID))}`,
        },
        vendor: {
            list: "/api/vendor-bills",
            detail: (id: string | number) => `/api/vendor-bills/${id}`,
            // Upload / view / delete the vendor bill document (invoice file).
            document: (id: string | number) =>
                `/api/vendor-bills/document?id=${encodeURIComponent(String(id))}`,
            // Bills of a single event, filtered on the backend by `eventID`.
            event: (eventID: string | number) =>
                `/api/vendor-bills/event?eventID=${encodeURIComponent(String(eventID))}`,
        },
   
    },

     proformaInvoices: {
            list: "/api/perfoma-invoices",
            create: "/api/perfoma-invoices",
            detail: (id: string | number) =>
                 `/api/perfoma-invoices/${encodeURIComponent(String(id))}`,
            update: (id: string | number) =>
            `/api/perfoma-invoices/${encodeURIComponent(String(id))}`,
        delete: (id: string | number) =>
            `/api/perfoma-invoices/${encodeURIComponent(String(id))}`,
        byEvent: (eventID: string | number) =>
            `/api/perfoma-invoices/event/${encodeURIComponent(String(eventID))}`,
        byStatus: (status: string) =>
            `/api/perfoma-invoices/status/${encodeURIComponent(status)}`,
        byClient: (name: string) =>
            `/api/perfoma-invoices/client?name=${encodeURIComponent(name)}`,
        byInvoiceNumber: (invoiceNumber: string) =>
            `/api/perfoma-invoices/invoice/${encodeURIComponent(invoiceNumber)}`,
        byEstimate: (estimateNo: string) =>
            `/api/perfoma-invoices/estimate/${encodeURIComponent(estimateNo)}`,
    },

    expenses: {
        list: "/api/expenses",
        byEvent: (eventID: string | number) =>
            `/api/expenses/event?eventID=${encodeURIComponent(String(eventID))}`,
        total: (eventID: string | number, poc: string | number) =>
            `/api/expenses/total?eventID=${encodeURIComponent(String(eventID))}&poc=${encodeURIComponent(String(poc))}`,
        detail: (id: string | number) => `/api/expenses/by-id?id=${encodeURIComponent(String(id))}`,
        update: (id: string | number) => `/api/expenses?id=${encodeURIComponent(String(id))}`,
        delete: (id: string | number) => `/api/expenses?id=${encodeURIComponent(String(id))}`,
        receipt: (id: string | number) =>
            `/api/expenses/receipt?id=${encodeURIComponent(String(id))}`,
    },
    fundAllocations: {
        list: (eventID: string | number) =>
            `/api/fund-allocations?eventId=${encodeURIComponent(String(eventID))}`,
        userList: (userID: string | number) =>
            `/api/fund-allocations?userId=${encodeURIComponent(String(userID))}`,
        byId: (id: string | number) =>
            `/api/fund-allocations/by-id?id=${encodeURIComponent(String(id))}`,
        create: "/api/fund-allocations",
        update: (id: string | number) =>
            `/api/fund-allocations?id=${encodeURIComponent(String(id))}`,
        delete: (id: string | number) =>
            `/api/fund-allocations/${encodeURIComponent(String(id))}`,
        userSummary: "/api/fund-allocations/user-summary",
        eventSummary: "/api/fund-allocations/event-summary",
        transactions: "/api/fund-allocations/transactions",
        transfer: "/api/fund-allocations/fund-transfer",
        salary: "/api/fund-allocations/salary",
        return: "/api/fund-allocations/return",
    },
    transactions: "/api/transactions",
    reports: {
        summary: "/api/reports/summary",
    },
    notificationsList: {
        list: "/api/notifications",
        markRead: (id: string | number) => `/api/notifications/${id}/read`,
        markAllRead: "/api/notifications/read-all",
    },
};
