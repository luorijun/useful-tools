import { Buffer, isUtf8 } from "node:buffer"
import type { ApiIssue } from "@/protocol/types"
import {
	getToolInputJsonSchema,
	isBooleanProp,
	isNumberProp,
	type JsonSchemaProperty,
} from "@/tools/schema"
import type { AnyToolDefinition } from "@/tools/types"

const DEFAULT_MAX_BODY_BYTES = 1024 * 1024 // 1 MiB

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

function coerceQueryScalar(
	value: string,
	prop: JsonSchemaProperty | undefined,
): unknown {
	if (!prop) return value
	if (isBooleanProp(prop)) {
		const lower = value.toLowerCase()
		if (lower === "true" || lower === "1") return true
		if (lower === "false" || lower === "0") return false
		return value
	}
	if (isNumberProp(prop)) {
		if (/^-?\d+(\.\d+)?$/.test(value)) {
			return Number(value)
		}
		return value
	}
	return value
}

function parseSearchParams(
	params: URLSearchParams,
	properties: Record<string, JsonSchemaProperty>,
): Record<string, unknown> {
	const out: Record<string, unknown> = {}
	for (const key of new Set(params.keys())) {
		const values = params.getAll(key)
		out[key] =
			values.length > 1 ? values : coerceQueryScalar(values[0], properties[key])
	}
	return out
}

function acceptedTypesHint(tool: AnyToolDefinition): string {
	return tool.primaryInput
		? "Accepted Content-Types: application/json, application/x-www-form-urlencoded, text/plain."
		: "Accepted Content-Types: application/json, application/x-www-form-urlencoded."
}

async function readUtf8Body(request: Request): Promise<string> {
	const contentLength = request.headers.get("content-length")
	if (contentLength !== null) {
		const declared = Number(contentLength)
		if (Number.isFinite(declared) && declared > DEFAULT_MAX_BODY_BYTES) {
			throw new ApiError(
				413,
				`Request body must be at most ${DEFAULT_MAX_BODY_BYTES} UTF-8 bytes`,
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
			if (totalBytes + value.byteLength > DEFAULT_MAX_BODY_BYTES) {
				await reader.cancel().catch(() => undefined)
				throw new ApiError(
					413,
					`Request body must be at most ${DEFAULT_MAX_BODY_BYTES} UTF-8 bytes`,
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

/**
 * Parse and validate GET query or POST (JSON / form / text/plain) input against the tool schema.
 */
export async function parseToolInput(
	request: Request,
	tool: AnyToolDefinition,
): Promise<Record<string, unknown>> {
	const jsonSchema = getToolInputJsonSchema(tool)
	const url = new URL(request.url)
	const queryObj = parseSearchParams(url.searchParams, jsonSchema.properties)

	let rawInput: Record<string, unknown> = queryObj

	if (request.method === "POST") {
		const rawContentType = request.headers.get("content-type") ?? ""
		const mediaType = rawContentType.split(";", 1)[0].trim().toLowerCase()

		if (mediaType === "") {
			const bodyText = await readUtf8Body(request)
			if (bodyText.length > 0) {
				throw new ApiError(
					415,
					"Missing Content-Type header",
					undefined,
					acceptedTypesHint(tool),
				)
			}
		} else if (mediaType === "application/json") {
			const bodyText = await readUtf8Body(request)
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
			const bodyText = await readUtf8Body(request)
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
			const bodyText = await readUtf8Body(request)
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
