import { Buffer } from "node:buffer"
import * as z from "zod"
import { define, ToolInputError } from "@/app"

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

export default define({
	id: "jwt/decode",
	group: "dev",
	title: "JWT 解析",
	summary: "Decode JWT header, payload, and expiration without verification",
	notes: [
		"Does NOT verify cryptographic signatures; never trust claims without verifying the signature.",
		"Prefer POST so bearer tokens do not appear in server/proxy URL logs.",
	],
	primaryInput: "input",
	input: z.object({
		input: z
			.string()
			.describe("JWT token (optional 'Bearer ' prefix is stripped)"),
	}),
	output: z.object({
		header: z.unknown().describe("Decoded JWT header"),
		payload: z.unknown().describe("Decoded JWT payload"),
		signature: z.string().describe("Raw Base64URL signature segment"),
		expired: z
			.boolean()
			.nullable()
			.describe("Whether exp claim is in the past"),
		expiresAt: z.string().nullable().describe("ISO-8601 expiration timestamp"),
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
})
