export interface CompactQrBillPayload {
    r: string;
    b: string;
    g: string | null;
    i: string;
    t: string;
    dt: string;
    pm: string;
    it: Array<[string, number, number]>;
    sub: number;
    dis: number;
    tax: number;
    tot: number;
}

export function encodeBillToZeroDbUrl(payload: CompactQrBillPayload): string {
    const jsonBytes = new TextEncoder().encode(JSON.stringify(payload));
    let binary = '';
    jsonBytes.forEach((b) => {
        binary += String.fromCharCode(b);
    });
    const base64Url = btoa(binary)
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/ebill?d=${base64Url}`;
}

export function decodeBillFromZeroDbParam(encoded: string): CompactQrBillPayload | null {
    if (!encoded) return null;
    try {
        const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
        const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
        const binary = atob(padded);
        const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
        const jsonStr = new TextDecoder().decode(bytes);
        return JSON.parse(jsonStr) as CompactQrBillPayload;
    } catch {
        return null;
    }
}

export function bytesToBase64(bytes: Uint8Array): string {
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i] ?? 0);
    }
    return btoa(binary);
}
