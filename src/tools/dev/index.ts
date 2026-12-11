import { Buffer } from "node:buffer"
import * as z from "zod"
import {
	type AnyToolDefinition,
	defineTool,
	ToolInputError,
} from "@/tools/types"

function sortJsonKeys(value: unknown): unknown {
	if (Array.isArray(value)) {
		return value.map(sortJsonKeys)
	}
	if (value !== null && typeof value === "object") {
		const record = value as Record<string, unknown>
		const sorted: Record<string, unknown> = {}
		for (const key of Object.keys(record).sort()) {
			sorted[key] = sortJsonKeys(record[key])
		}
		return sorted
	}
	return value
}

function decodeBase64UrlJson(segment: string, label: string): unknown {
	if (!/^[A-Za-z0-9_-]+$/.test(segment)) {
		throw new ToolInputError(`Invalid Base64URL encoding in JWT ${label}`)
	}
	try {
		const text = Buffer.from(segment, "base64url").toString("utf8")
		return JSON.parse(text)
	} catch {
		throw new ToolInputError(`Invalid JSON in JWT ${label}`)
	}
}

const REGEX_META_RE = /[.*+?^${}()|[\]\\]/
const NAMED_PARAM_RE = /^\/:([A-Za-z_][A-Za-z0-9_]*)/

export const devTools: AnyToolDefinition[] = [
	defineTool({
		id: "json/format",
		group: "dev",
		title: "JSON 格式化",
		summary: "Validate, format, minify, or sort keys in a JSON document",
		primaryInput: "input",
		outputType: "text",
		inputSchema: z.object({
			input: z.string().describe("JSON string to format"),
			indent: z
				.number()
				.int()
				.min(0)
				.max(8)
				.default(2)
				.describe("Indentation spaces (0 minifies to single-line JSON)"),
			sortKeys: z
				.boolean()
				.default(false)
				.describe("Recursively sort object keys alphabetically"),
		}),
		examples: [
			{
				description: "Minify JSON with sorted keys",
				params: { input: '{"b":1,"a":2}', indent: 0, sortKeys: true },
				output: '{"a":2,"b":1}',
			},
		],
		execute: ({ input, indent, sortKeys }) => {
			let parsed: unknown
			try {
				parsed = JSON.parse(input)
			} catch (err) {
				const msg = err instanceof Error ? err.message : "Invalid JSON"
				throw new ToolInputError(`Invalid JSON: ${msg}`)
			}
			const normalized = sortKeys ? sortJsonKeys(parsed) : parsed
			return indent === 0
				? JSON.stringify(normalized)
				: JSON.stringify(normalized, null, indent)
		},
	}),

	defineTool({
		id: "jwt/decode",
		group: "dev",
		title: "JWT 解析",
		summary: "Decode JWT header, payload, and expiration without verification",
		notes: [
			"Does NOT verify cryptographic signatures; never trust claims without verifying the signature.",
			"Prefer POST so bearer tokens do not appear in server/proxy URL logs.",
		],
		primaryInput: "input",
		outputType: "json",
		inputSchema: z.object({
			input: z
				.string()
				.describe("JWT token (optional 'Bearer ' prefix is stripped)"),
		}),
		examples: [
			{
				description: "Decode an HS256 JWT token",
				params: {
					input:
						"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature",
				},
				output: {
					header: { alg: "HS256", typ: "JWT" },
					payload: { sub: "1234567890" },
					signature: "signature",
					expired: null,
					expiresAt: null,
				},
			},
		],
		execute: ({ input }) => {
			const token = input.trim().replace(/^Bearer\s+/i, "")
			const segments = token.split(".")
			if (segments.length !== 3) {
				throw new ToolInputError("JWT must consist of 3 dot-separated segments")
			}
			const [rawHeader, rawPayload, signature] = segments
			const header = decodeBase64UrlJson(rawHeader, "header")
			const payload = decodeBase64UrlJson(rawPayload, "payload")

			let expired: boolean | null = null
			let expiresAt: string | null = null
			if (
				payload !== null &&
				typeof payload === "object" &&
				!Array.isArray(payload) &&
				"exp" in payload
			) {
				const exp = (payload as Record<string, unknown>).exp
				if (typeof exp === "number" && Number.isFinite(exp)) {
					const expMs = exp * 1000
					expired = Date.now() >= expMs
					expiresAt = new Date(expMs).toISOString()
				}
			}

			return { header, payload, signature, expired, expiresAt }
		},
	}),

	defineTool({
		id: "url/parse",
		group: "dev",
		title: "URL 解析",
		summary: "Parse a URL into components and structured query parameters",
		primaryInput: "input",
		outputType: "json",
		inputSchema: z.object({
			input: z.string().describe("Absolute URL string to parse"),
		}),
		examples: [
			{
				description: "Parse a URL with repeated query parameters",
				params: { input: "https://example.com:8443/v1/items?tag=a&tag=b#top" },
			},
		],
		execute: ({ input }) => {
			let parsed: URL
			try {
				parsed = new URL(input)
			} catch {
				throw new ToolInputError("Invalid URL")
			}

			const grouped = new Map<string, string[]>()
			for (const [key, value] of parsed.searchParams.entries()) {
				const list = grouped.get(key)
				if (list) list.push(value)
				else grouped.set(key, [value])
			}
			const queryEntries: Array<[string, string | string[]]> = []
			for (const [key, values] of grouped.entries()) {
				queryEntries.push([key, values.length === 1 ? values[0] : values])
			}

			return {
				href: parsed.href,
				origin: parsed.origin,
				protocol: parsed.protocol,
				username: parsed.username,
				password: parsed.password,
				host: parsed.host,
				hostname: parsed.hostname,
				port: parsed.port,
				pathname: parsed.pathname,
				search: parsed.search,
				query: Object.fromEntries(queryEntries),
				hash: parsed.hash,
			}
		},
	}),

	defineTool({
		id: "url/to-regex",
		group: "dev",
		title: "URL 转正则",
		summary:
			"Convert a URL or path pattern with * / ** / :param placeholders into a RegExp",
		primaryInput: "input",
		outputType: "text",
		inputSchema: z.object({
			input: z
				.string()
				.min(1)
				.describe(
					"URL or route pattern supporting **, *, and /:param placeholders",
				),
			anchor: z
				.boolean()
				.default(true)
				.describe("Wrap output pattern with ^ and $ anchors"),
		}),
		examples: [
			{
				description: "Convert a route pattern with port and named parameter",
				params: {
					input: "https://example.com:8080/users/:id/files/*",
					anchor: true,
				},
				output: "^https://example\\.com:8080/users/(?<id>[^/]+)/files/[^/]*$",
			},
		],
		execute: ({ input, anchor }) => {
			let out = ""
			let i = 0
			while (i < input.length) {
				if (input.startsWith("**", i)) {
					out += ".*"
					i += 2
					continue
				}
				if (input[i] === "*") {
					out += "[^/]*"
					i += 1
					continue
				}
				const paramMatch = NAMED_PARAM_RE.exec(input.slice(i))
				if (paramMatch) {
					out += `/(?<${paramMatch[1]}>[^/]+)`
					i += paramMatch[0].length
					continue
				}
				const ch = input[i]
				out += REGEX_META_RE.test(ch) ? `\\${ch}` : ch
				i += 1
			}
			return anchor ? `^${out}$` : out
		},
	}),

	defineTool({
		id: "regex/match",
		group: "dev",
		title: "正则匹配",
		summary: "Run a regular expression against text and extract capture groups",
		primaryInput: "input",
		outputType: "json",
		inputSchema: z.object({
			input: z.string().describe("Target text to match against"),
			pattern: z.string().describe("Regular expression pattern"),
			flags: z.string().default("g").describe("RegExp flags (e.g. g, i, m, s)"),
		}),
		examples: [
			{
				description: "Extract key-value pairs with named groups",
				params: {
					input: "a=1 b=2",
					pattern: "(?<key>[a-z]+)=(?<val>\\d+)",
					flags: "g",
				},
			},
		],
		execute: ({ input, pattern, flags }) => {
			let re: RegExp
			try {
				re = new RegExp(pattern, flags)
			} catch (err) {
				const msg =
					err instanceof Error ? err.message : "Invalid regular expression"
				throw new ToolInputError(msg)
			}

			const rawMatches: RegExpExecArray[] = []
			if (re.global) {
				for (const m of input.matchAll(re)) {
					rawMatches.push(m)
				}
			} else {
				const m = re.exec(input)
				if (m) rawMatches.push(m)
			}

			const matches = rawMatches.map(m => ({
				match: m[0],
				index: m.index ?? 0,
				groups: m.slice(1).map(g => g ?? null),
				namedGroups: m.groups ? { ...m.groups } : null,
			}))

			return {
				matched: matches.length > 0,
				count: matches.length,
				matches,
			}
		},
	}),
]
