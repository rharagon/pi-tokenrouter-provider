import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ProviderModelConfig } from "@earendil-works/pi-coding-agent";
import type { ThinkingLevelMap } from "@earendil-works/pi-ai";
import { tokenRouterApiBaseUrl, tokenRouterUserAgent } from "./token-router.js";

const MODEL_FETCH_TIMEOUT_MS = 8_000;
const MODEL_CACHE_VERSION = 1;

interface OpenAIModel {
	id: string;
	object: "model";
	created: number;
	owned_by: string;
}

interface OpenAIModelsResponse {
	object: "list";
	data: OpenAIModel[];
}

interface ModelCacheEnvelope {
	version: 1;
	baseUrl: string;
	fetchedAt: string;
	data: OpenAIModelsResponse;
}

export function tokenRouterProviderDir(): string {
	return path.join(getAgentDir(), "tokenrouter-provider");
}

function cachePath(): string {
	return path.join(tokenRouterProviderDir(), "models.json");
}

async function fetchJson(url: string, options: { headers?: Record<string, string>; signal?: AbortSignal; timeoutMs: number; apiKey?: string }): Promise<unknown> {
	const controller = new AbortController();
	let timedOut = false;
	let callerAborted = false;
	const timeout = setTimeout(() => {
		timedOut = true;
		controller.abort();
	}, options.timeoutMs);
	const abortFromCaller = () => {
		callerAborted = true;
		controller.abort();
	};
	if (options.signal?.aborted) {
		callerAborted = true;
		controller.abort();
	} else {
		options.signal?.addEventListener("abort", abortFromCaller, { once: true });
	}

	const headers: Record<string, string> = {
		"User-Agent": tokenRouterUserAgent(),
		...options.headers,
	};
	if (options.apiKey) {
		headers["Authorization"] = `Bearer ${options.apiKey}`;
	}

	try {
		const response = await fetch(url, {
			method: "GET",
			headers,
			signal: controller.signal,
		});
		const body = await response.text();
		if (!response.ok) {
			throw new Error(`${url} returned HTTP ${response.status}: ${body.slice(0, 200)}`);
		}
		if (!body.trim()) {
			throw new Error(`${url} returned HTTP ${response.status} with an empty body`);
		}
		try {
			return JSON.parse(body);
		} catch (err) {
			throw new Error(`${url} returned invalid JSON: ${body.slice(0, 200)}`, { cause: err });
		}
	} catch (err) {
		if (timedOut) {
			throw new Error(`${url} timed out after ${options.timeoutMs}ms`, { cause: err });
		}
		if (callerAborted) {
			throw new Error(`${url} request was aborted`, { cause: err });
		}
		throw err;
	} finally {
		clearTimeout(timeout);
		options.signal?.removeEventListener("abort", abortFromCaller);
	}
}

function buildReasoningLevelMap(): ThinkingLevelMap {
	return {
		minimal: null,
		low: "low",
		medium: "medium",
		high: "high",
		xhigh: null,
	};
}

function guessModelCapabilities(id: string): { reasoning: boolean; contextWindow: number; maxTokens: number; image: boolean } {
	const lower = id.toLowerCase();
	const isVision = /(vision|gpt-4o|claude-3|gemini-2\.5|glm-5|qwen2\.5-vl|yi-vision|pixtral)/i.test(lower);
	const isReasoning = /(o1|o3|claude|reasoning|thinking|deepseek-r|gemini-2\.5|glm-5)/i.test(lower);
	if (/o1-mini|o3-mini|claude-3-haiku|gpt-4o-mini/.test(lower)) {
		return { reasoning: isReasoning, contextWindow: 128000, maxTokens: 16384, image: isVision };
	}
	if (/o1|o3|claude-3-5|claude-4|gpt-4o|gpt-5|gemini-2\.5/.test(lower)) {
		return { reasoning: isReasoning, contextWindow: 200000, maxTokens: 32768, image: isVision };
	}
	return { reasoning: isReasoning, contextWindow: 128000, maxTokens: 4096, image: isVision };
}

function toProviderModel(model: OpenAIModel): ProviderModelConfig {
	const { reasoning, contextWindow, maxTokens, image } = guessModelCapabilities(model.id);
	return {
		id: model.id,
		name: model.id,
		reasoning,
		thinkingLevelMap: reasoning ? buildReasoningLevelMap() : undefined,
		input: image ? ["text", "image"] : ["text"],
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		contextWindow,
		maxTokens,
		compat: {
			supportsStore: false,
			supportsReasoningEffort: reasoning,
			maxTokensField: reasoning ? "max_completion_tokens" : "max_tokens",
		},
	};
}

export function defaultModels(): ProviderModelConfig[] {
	const ids = [
		"gpt-4o",
		"gpt-4o-mini",
		"o3-mini",
		"o1",
		"claude-sonnet-4-20250514",
		"claude-3-7-sonnet-20250219",
		"gemini-2.5-pro-preview-05-06",
		"deepseek-chat",
		"deepseek-reasoner",
	];
	return ids.map((id) => toProviderModel({ id, object: "model", created: 0, owned_by: "tokenrouter" }));
}

function readCache(): OpenAIModelsResponse | undefined {
	if (!existsSync(cachePath())) return undefined;
	try {
		const envelope = JSON.parse(readFileSync(cachePath(), "utf-8")) as ModelCacheEnvelope;
		if (envelope.version !== MODEL_CACHE_VERSION) return undefined;
		if (envelope.baseUrl !== tokenRouterApiBaseUrl()) return undefined;
		return envelope.data;
	} catch (err) {
		console.error(`Failed to read TokenRouter model cache: ${String(err)}`);
		return undefined;
	}
}

function writeCache(payload: OpenAIModelsResponse): void {
	mkdirSync(tokenRouterProviderDir(), { recursive: true });
	const envelope: ModelCacheEnvelope = {
		version: MODEL_CACHE_VERSION,
		baseUrl: tokenRouterApiBaseUrl(),
		fetchedAt: new Date().toISOString(),
		data: payload,
	};
	writeFileSync(cachePath(), `${JSON.stringify(envelope, null, 2)}\n`, "utf-8");
}

export async function loadModels(apiKey?: string): Promise<ProviderModelConfig[]> {
	try {
		if (!apiKey) {
			throw new Error("No TokenRouter API key available; cannot fetch model catalog");
		}
		const payload = (await fetchJson(`${tokenRouterApiBaseUrl()}/models`, {
			apiKey,
			timeoutMs: MODEL_FETCH_TIMEOUT_MS,
		})) as OpenAIModelsResponse;
		if (!Array.isArray(payload.data)) {
			throw new Error("TokenRouter /v1/models did not return a model list");
		}
		const models = payload.data.map(toProviderModel);
		if (models.length === 0) {
			throw new Error("TokenRouter /v1/models returned an empty model list");
		}
		writeCache(payload);
		return models;
	} catch (err) {
		const cached = readCache();
		if (cached) {
			console.error(`Failed to fetch TokenRouter models, using cached list: ${String(err)}`);
			return cached.data.map(toProviderModel);
		}
		console.error(`Failed to fetch TokenRouter models and no cache available: ${String(err)}`);
		return defaultModels();
	}
}
