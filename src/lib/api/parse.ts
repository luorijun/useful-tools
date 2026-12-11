import { Buffer, isUtf8 } from "node:buffer"
import * as z from "zod/v4"
import type { AnyToolDefinition } from "@/tools/types"

export const DEFAULT_MAX_BODY_BYTES = 1024 * 1024 // 1 MiB

export interface ApiIssue {
	field: string
	message: string
}

export class ApiError extends Error {
	readonly status: number
	readonly issues?: ApiIssue[]
	readonly hint?: string

	constructor(
		status: number,
		message: string,
		issues?: ApiIssue[],
		hint?: string,
	) {
		super(message)
		this.name = "ApiError"
		this.status = status
		this.issues = issues
		this.hint = hint
	}
}

export interface JsonSchemaProperty {
	type?: string | string[]
	description?: string
	default?: unknown
	enum?: unknown[]
	minimum?: number
	maximum?: number
	minLength?: number
	maxLength?: number
	pattern?: string
	items?: JsonSchemaProperty
	anyOf?: JsonSchemaProperty[]
}

export interface ToolInputJsonSchema {
	type: "object"
	properties: Record<string, JsonSchemaProperty>
	required?: string[]
}

const schemaCache = new WeakMap<AnyToolDefinition, ToolInputJsonSchema>()

/**
 * Memoized JSON Schema (input shape, without top-level $schema) for a tool.
 */
export function getToolInputJsonSchema(
	tool: AnyToolDefinition,
): ToolInputJsonSchema {
	let cached = schemaCache.get(tool)
	if (!cached) {
		const raw = z.toJSONSchema(tool.inputSchema, {
			io: "input",
		}) as Record<string, unknown>
		const { $schema: _ignored, ...rest } = raw
		cached = {
			type: "object",
			properties:
				(rest.properties as Record<string, JsonSchemaProperty> | undefined) ??
				{},
			...(Array.isArray(rest.required)
				? { required: rest.required as string[] }
				: {}),
		}
		schemaCache.set(tool, cached)
	}
	return cached
}

function collectAllowedTypes(
	prop: JsonSchemaProperty | undefined,
	out = new Set<string>(),
): Set<string> {
	if (!prop) return out
	if (typeof prop.type === "string") {
		out.add(prop.type)
	} else if (Array.isArray(prop.type)) {
		for (const item of prop.type) out.add(item)
	}
	if (Array.isArray(prop.anyOf)) {
		for (const branch of prop.anyOf) {
			collectAllowedTypes(branch, out)
		}
	}
	return out
}

function coerceQueryScalar(
	value: string,
	prop: JsonSchemaProperty | undefined,
): unknown {
	const allowed = collectAllowedTypes(prop)
	if (allowed.has("string")) {
		return value
	}
	if (allowed.has("boolean")) {
		const lower = value.toLowerCase()
		if (lower === "true" || lower === "1") return true
		if (lower === "false" || lower === "0") return false
		return value
	}
	if (allowed.has("integer") || allowed.has("number")) {
		if (/^-?\d+(\.\d+)?$/.test(value)) {
			return Number(value)
		}
		return value
	}
	return value
}

/**
 * Parse URLSearchParams into a raw object using schema property types for safe coercion.
 */
export function parseSearchParams(
	params: URLSearchParams,
	properties: Record<string, JsonSchemaProperty>,
	excludeKeys?: ReadonlySet<string>,
): Record<string, unknown> {
	const out: Record<string, unknown> = {}
	for (const key of new Set(params.keys())) {
		if (excludeKeys?.has(key)) continue
		const values = params.getAll(key)
		const prop = properties[key]
		const allowed = collectAllowedTypes(prop)

		if (values.length > 1) {
			out[key] = values
			continue
		}

		const value = values[0]
		if (allowed.has("array") && !allowed.has("string")) {
			out[key] = [value]
		} else {
			out[key] = coerceQueryScalar(value, prop)
		}
	}
	return out
}

function acceptedTypesHint(tool: AnyToolDefinition): string {
	return tool.primaryInput
		? "Accepted Content-Types: application/json, application/x-www-form-urlencoded, text/plain."
		: "Accepted Content-Types: application/json, application/x-www-form-urlencoded."
}

async function readUtf8Body(
	request: Request,
	maxBytes: number,
	overflowStatus: number,
): Promise<string> {
	const contentLength = request.headers.get("content-length")
	if (contentLength !== null) {
		const declared = Number(contentLength)
		if (Number.isFinite(declared) && declared > maxBytes) {
			throw new ApiError(
				overflowStatus,
				`Request body must be at most ${maxBytes} UTF-8 bytes`,
			)
		}
	}

	if (!request.body) {
		return ""
	}

	const reader = request.body.getReader()
	const chunks: Uint8Array[] = []
	let totalBytes = 0
	try {
		for (;;) {
			const { done, value } = await reader.read()
			if (done) break
			if (totalBytes + value.byteLength > maxBytes) {
				await reader.cancel().catch(() => undefined)
				throw new ApiError(
					overflowStatus,
					`Request body must be at most ${maxBytes} UTF-8 bytes`,
				)
			}
			chunks.push(value)
			totalBytes += value.byteLength
		}
	} finally {
		reader.releaseLock()
	}

	const buffer = Buffer.concat(chunks, totalBytes)
	if (!isUtf8(buffer)) {
		throw new ApiError(400, "Request body must be valid UTF-8")
	}
	return buffer.toString("utf8")
}

const HELP_PARAM = new Set(["help"])

/**
 * Parse and validate GET query or POST (JSON / form / text/plain) input against the tool schema.
 */
export async function parseToolInput(
	request: Request,
	tool: AnyToolDefinition,
): Promise<Record<string, unknown>> {
	const jsonSchema = getToolInputJsonSchema(tool)
	const url = new URL(request.url)
	const queryObj = parseSearchParams(
		url.searchParams,
		jsonSchema.properties,
		HELP_PARAM,
	)

	let rawInput: Record<string, unknown> = queryObj

	if (request.method === "POST") {
		const rawContentType = request.headers.get("content-type") ?? ""
		const mediaType = rawContentType.split(";", 1)[0].trim().toLowerCase()

		if (mediaType === "") {
			const bodyText = await readUtf8Body(request, DEFAULT_MAX_BODY_BYTES, 413)
			if (bodyText.length > 0) {
				throw new ApiError(
					415,
					"Missing Content-Type header",
					undefined,
					acceptedTypesHint(tool),
				)
			}
		} else if (mediaType === "application/json") {
			const bodyText = await readUtf8Body(request, DEFAULT_MAX_BODY_BYTES, 413)
			if (bodyText.length > 0) {
				let parsedJson: unknown
				try {
					parsedJson = JSON.parse(bodyText)
				} catch {
					throw new ApiError(400, "Request body must be valid JSON")
				}
				if (
					parsedJson === null ||
					typeof parsedJson !== "object" ||
					Array.isArray(parsedJson)
				) {
					throw new ApiError(400, "JSON request body must be an object")
				}
				rawInput = {
					...queryObj,
					...(parsedJson as Record<string, unknown>),
				}
			}
		} else if (mediaType === "application/x-www-form-urlencoded") {
			const bodyText = await readUtf8Body(request, DEFAULT_MAX_BODY_BYTES, 413)
			const formObj = parseSearchParams(
				new URLSearchParams(bodyText),
				jsonSchema.properties,
			)
			rawInput = { ...queryObj, ...formObj }
		} else if (mediaType === "text/plain") {
			if (!tool.primaryInput) {
				throw new ApiError(
					415,
					`Tool "${tool.id}" requires structured parameters and does not accept text/plain`,
					undefined,
					acceptedTypesHint(tool),
				)
			}
			const maxBytes = tool.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES
			const overflowStatus = tool.maxBodyBytes !== undefined ? 400 : 413
			const bodyText = await readUtf8Body(request, maxBytes, overflowStatus)
			rawInput = { ...queryObj, [tool.primaryInput]: bodyText }
		} else {
			throw new ApiError(
				415,
				`Unsupported Content-Type: ${mediaType}`,
				undefined,
				acceptedTypesHint(tool),
			)
		}
	}

	const parsed = tool.inputSchema.safeParse(rawInput)
	if (!parsed.success) {
		const issues: ApiIssue[] = parsed.error.issues.map(issue => ({
			field: issue.path.length > 0 ? issue.path.join(".") : "_root",
			message: issue.message,
		}))
		throw new ApiError(
			400,
			"Invalid parameters",
			issues,
			"Send parameters via query string (GET) or JSON/form/text body (POST).",
		)
	}

	return parsed.data as Record<string, unknown>
}
