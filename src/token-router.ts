export const PROVIDER_NAME = "tokenrouter";
export const PROVIDER_DISPLAY_NAME = "TokenRouter";
export const DEFAULT_TOKENROUTER_URL = "https://api.tokenrouter.com";
export const TOKENROUTER_API_KEY = "$TOKENROUTER_API_KEY";

export function tokenRouterBaseUrl(): string {
	const raw = process.env.TOKENROUTER_URL?.trim() || DEFAULT_TOKENROUTER_URL;
	return raw.replace(/\/+$/, "");
}

export function tokenRouterApiBaseUrl(): string {
	return `${tokenRouterBaseUrl()}/v1`;
}

export function tokenRouterUserAgent(): string {
	return `pi-tokenrouter-provider/0.1.0`;
}

export function tokenRouterJsonHeaders(headers: Record<string, string> = {}): Record<string, string> {
	return {
		"Content-Type": "application/json",
		"User-Agent": tokenRouterUserAgent(),
		...headers,
	};
}
