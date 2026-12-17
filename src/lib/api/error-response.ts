/**
 * Shared utility for extracting meaningful error messages from backend
 * API responses.
 *
 * The backend returns validation/business-logic errors as JSON bodies with
 * an `error` field (e.g. { "error": "userId is required" }) via
 * `GlobalExceptionHandler`. Some controller-built error responses (404,
 * 400 blank id, invalid receipt file, 413) have empty bodies. Network
 * failures and unexpected formats are handled with sensible fallbacks.
 */

export async function extractErrorMessage(res: Response): Promise<string> {
    try {
        const body = (await res.json()) as Record<string, unknown>;
        if (body && typeof body === "object") {
            if (typeof body.error === "string" && body.error) {
                return body.error;
            }
            if (typeof body.message === "string" && body.message) {
                return body.message;
            }
        }
    } catch {
        // Not a JSON body; fall through to status-based fallback.
    }

    switch (res.status) {
        case 400:
            return "Invalid request. Please check your input and try again.";
        case 404:
            return "The requested resource was not found.";
        case 413:
            return "File too large. Please upload a smaller file.";
        case 500:
            return "Server error. Please try again later.";
        default:
            return `Request failed with status ${res.status}.`;
    }
}
