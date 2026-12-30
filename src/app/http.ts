import type { Context } from "hono"
import type { ContentfulStatusCode } from "hono/utils/http-status"
import {
	getInputJsonSchema,
	isBooleanProp,
	isNumberProp,
	isTextOutput,
	type JsonSchemaProperty,
	type ToolDefinition,
	ToolInputError,
} from "./define"

interface ApiIssue {
	field: string
	message: string
}

class HttpError extends Error {
	readonly status: ContentfulStatusCode
	readonly issues?: ApiIssue[]
	readonly hint?: string

	constructor(
		status: ContentfulStatusCode,
		message: string,
		issues?: ApiIssue[],
		hint?: string,
	) {
		super(message)
		this.name = "HttpError"
		this.status = status
		this.issues = issues
		this.hint = hint
	}
}

const utf8Decoder = new TextDecoder("utf-8", { fatal: true })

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

function acceptedTypesHint(tool: ToolDefinition): string {
	return tool.primaryInput
		? "Accepted Content-Types: application/json, application/x-www-form-urlencoded, text/plain."
		: "Accepted Content-Types: application/json, application/x-www-form-urlencoded."
}

async function readUtf8Body(c: Context): Promise<string> {
	const bytes = await c.req.arrayBuffer()
	if (bytes.byteLength === 0) return ""
	try {
		return utf8Decoder.decode(bytes)
	} catch {
		throw new HttpError(400, "Request body must be valid UTF-8")
	}
}

async function parseToolInput(
	c: Context,
	tool: ToolDefinition,
): Promise<Record<string, unknown>> {
	const jsonSchema = getInputJsonSchema(tool)
	const queryObj = parseSearchParams(
		new URL(c.req.url).searchParams,
		jsonSchema.properties,
	)

	let rawInput: Record<string, unknown> = queryObj

	if (c.req.method === "POST") {
		const rawContentType = c.req.header("content-type") ?? ""
		const mediaType = rawContentType.split(";", 1)[0].trim().toLowerCase()

		if (mediaType === "") {
			const bodyText = await readUtf8Body(c)
			if (bodyText.length > 0) {
				throw new HttpError(
					415,
					"Missing Content-Type header",
					undefined,
					acceptedTypesHint(tool),
				)
			}
		} else if (mediaType === "application/json") {
			const bodyText = await readUtf8Body(c)
			if (bodyText.length > 0) {
				let parsedJson: unknown
				try {
					parsedJson = JSON.parse(bodyText)
				} catch {
					throw new HttpError(400, "Request body must be valid JSON")
				}
				if (
					parsedJson === null ||
					typeof parsedJson !== "object" ||
					Array.isArray(parsedJson)
				) {
					throw new HttpError(400, "JSON request body must be an object")
				}
				rawInput = {
					...queryObj,
					...(parsedJson as Record<string, unknown>),
				}
			}
		} else if (mediaType === "application/x-www-form-urlencoded") {
			const bodyText = await readUtf8Body(c)
			const formObj = parseSearchParams(
				new URLSearchParams(bodyText),
				jsonSchema.properties,
			)
			rawInput = { ...queryObj, ...formObj }
		} else if (mediaType === "text/plain") {
			if (!tool.primaryInput) {
				throw new HttpError(
					415,
					`Tool "${tool.id}" requires structured parameters and does not accept text/plain`,
					undefined,
					acceptedTypesHint(tool),
				)
			}
			const bodyText = await readUtf8Body(c)
			rawInput = { ...queryObj, [tool.primaryInput]: bodyText }
		} else {
			throw new HttpError(
				415,
				`Unsupported Content-Type: ${mediaType}`,
				undefined,
				acceptedTypesHint(tool),
			)
		}
	}

	const parsed = tool.input.safeParse(rawInput)
	if (!parsed.success) {
		const issues: ApiIssue[] = parsed.error.issues.map(issue => ({
			field: issue.path.length > 0 ? issue.path.join(".") : "_root",
			message: issue.message,
		}))
		throw new HttpError(
			400,
			"Invalid parameters",
			issues,
			"Send parameters via query string (GET) or JSON/form/text body (POST).",
		)
	}

	return parsed.data as Record<string, unknown>
}

/**
 * Parse input, invoke the tool handler, and serialize HTTP response/errors via Hono Context.
 */
export async function executeTool(
	c: Context,
	tool: ToolDefinition,
): Promise<Response> {
	const docs = `/${tool.id}/help`
	const page = `/${tool.id}/page`

	try {
		const input = await parseToolInput(c, tool)
		const output = await tool.execute(input)
		const headers = {
			"Cache-Control": "no-store",
			Link: `<${docs}>; rel="describedby", <${page}>; rel="alternate"; type="text/html", </llms.txt>; rel="index"`,
		}

		return isTextOutput(tool)
			? c.text(String(output), 200, headers)
			: c.json(output, 200, headers)
	} catch (err) {
		if (err instanceof HttpError) {
			return c.json(
				{
					error: err.message,
					...(err.issues ? { issues: err.issues } : {}),
					...(err.hint ? { hint: err.hint } : {}),
					docs,
					page,
				},
				err.status,
				{ "Cache-Control": "no-store" },
			)
		}
		if (err instanceof ToolInputError) {
			return c.json(
				{
					error: err.message,
					...(err.hint ? { hint: err.hint } : {}),
					docs,
					page,
				},
				400,
				{ "Cache-Control": "no-store" },
			)
		}
		console.error(`Tool "${tool.id}" execution failed:`, err)
		return c.json(
			{
				error: "Internal server error",
				docs,
				page,
			},
			500,
			{ "Cache-Control": "no-store" },
		)
	}
}
