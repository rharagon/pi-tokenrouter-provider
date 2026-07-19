import { readStoredCredential, type ExtensionAPI, type ExtensionContext } from "@earendil-works/pi-coding-agent";
import { loadModels } from "./models.js";
import { loginTokenRouter, refreshTokenRouterToken } from "./login.js";
import {
	PROVIDER_NAME,
	PROVIDER_DISPLAY_NAME,
	TOKENROUTER_API_KEY,
	tokenRouterApiBaseUrl,
	tokenRouterUserAgent,
} from "./token-router.js";

function resolveApiKey(): string | undefined {
	const envKey = process.env.TOKENROUTER_API_KEY?.trim();
	if (envKey) return envKey;
	try {
		const stored = readStoredCredential("tokenrouter");
		if (stored && "key" in stored && typeof stored.key === "string" && stored.key.trim().startsWith("sk-")) {
			return stored.key.trim();
		}
	} catch {
		// auth.json not accessible; fall back to env-only behaviour
	}
	return undefined;
}

export default async function (pi: ExtensionAPI) {
	const initialApiKey = resolveApiKey();
	const models = await loadModels(initialApiKey);

	pi.registerProvider(PROVIDER_NAME, {
		name: PROVIDER_DISPLAY_NAME,
		baseUrl: tokenRouterApiBaseUrl(),
		apiKey: TOKENROUTER_API_KEY,
		api: "openai-completions",
		headers: {
			"User-Agent": tokenRouterUserAgent(),
		},
		models,
		oauth: {
			name: PROVIDER_DISPLAY_NAME,
			login: loginTokenRouter,
			refreshToken: refreshTokenRouterToken,
			getApiKey: (credentials) => credentials.access,
		},
	});

	pi.registerCommand("tokenrouter-refresh", {
		description: "Refresh the TokenRouter model list",
		handler: async (_args: string, ctx: ExtensionContext) => {
			if (!ctx.hasUI) {
				console.log("TokenRouter refresh requires the interactive UI.");
				return;
			}
			const apiKey = resolveApiKey();
			if (!apiKey) {
				ctx.ui.notify("No TOKENROUTER_API_KEY found in env or auth.json. Run /login tokenrouter first.", "error");
				return;
			}
			ctx.ui.notify("Refreshing TokenRouter model list...", "info");
			try {
				const refreshed = await loadModels(apiKey);
				pi.registerProvider(PROVIDER_NAME, {
					name: PROVIDER_DISPLAY_NAME,
					baseUrl: tokenRouterApiBaseUrl(),
					apiKey: TOKENROUTER_API_KEY,
					api: "openai-completions",
					headers: {
						"User-Agent": tokenRouterUserAgent(),
					},
					models: refreshed,
				});
				ctx.ui.notify(`TokenRouter model list refreshed: ${refreshed.length} models`, "info");
			} catch (err) {
				ctx.ui.notify(`Failed to refresh TokenRouter models: ${String(err)}`, "error");
			}
		},
	});
}
