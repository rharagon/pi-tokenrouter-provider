import type { OAuthCredentials, OAuthLoginCallbacks } from "@earendil-works/pi-ai";

export async function loginTokenRouter(callbacks: OAuthLoginCallbacks): Promise<OAuthCredentials> {
	const apiKey = await callbacks.onPrompt({
		message: "Enter your TokenRouter API key (starts with sk-):",
	});
	if (!apiKey?.trim()) {
		throw new Error("TokenRouter API key is required");
	}
	const trimmed = apiKey.trim();
	if (!trimmed.startsWith("sk-")) {
		throw new Error("TokenRouter API key should start with sk-");
	}
	return {
		refresh: trimmed,
		access: trimmed,
		expires: Number.MAX_SAFE_INTEGER,
	};
}

export async function refreshTokenRouterToken(credentials: OAuthCredentials): Promise<OAuthCredentials> {
	// TokenRouter API keys do not expire; keep the same credential.
	return credentials;
}
