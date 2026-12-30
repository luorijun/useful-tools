import { Buffer, isUtf8 } from "node:buffer"
import * as z from "zod"
import {
	type AnyToolDefinition,
	defineTool,
	ToolInputError,
} from "@/tools/types"

const HTML_ENCODE_MAP: Record<string, string> = {
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	'"': "&quot;",
	"'": "&#39;",
}

const HTML_NAMED_DECODE_MAP: Record<string, string> = {
	amp: "&",
	lt: "<",
	gt: ">",
	quot: '"',
	apos: "'",
	nbsp: "\u00a0",
}

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
const BASE58_ALPHABET =
	"123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
const BASE62_ALPHABET =
	"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
const VALID_BASE32_PAD_COUNTS = new Set([1, 3, 4, 6])
const BASE_N_MAX_BYTES = 512
const BASE_N_MAX_DECODE_CHARS = 1024

const baseNEncodeInputSchema = z
	.string()
	.refine(
		value => Buffer.byteLength(value, "utf8") <= BASE_N_MAX_BYTES,
		`Must be at most ${BASE_N_MAX_BYTES} UTF-8 bytes`,
	)

const baseNDecodeInputSchema = z
	.string()
	.max(
		BASE_N_MAX_DECODE_CHARS,
		`Must be at most ${BASE_N_MAX_DECODE_CHARS} characters`,
	)

function encodeBaseN(bytes: Buffer, alphabet: string): string {
	if (bytes.length === 0) return ""
	const base = alphabet.length
	let leadingZeros = 0
	while (leadingZeros < bytes.length && bytes[leadingZeros] === 0) {
		leadingZeros++
	}
	if (leadingZeros === bytes.length) {
		return alphabet[0].repeat(leadingZeros)
	}
	const size =
		Math.ceil(
			(bytes.length - leadingZeros) * (Math.log(256) / Math.log(base)),
		) + 1
	const digits = new Uint8Array(size)
	let len = 1
	for (let i = leadingZeros; i < bytes.length; i++) {
		let carry = bytes[i]
		for (let j = 0; j < len; j++) {
			carry += digits[j] << 8
			digits[j] = carry % base
			carry = (carry / base) | 0
		}
		while (carry > 0) {
			digits[len++] = carry % base
			carry = (carry / base) | 0
		}
	}
	let out = alphabet[0].repeat(leadingZeros)
	for (let i = len - 1; i >= 0; i--) {
		out += alphabet[digits[i]]
	}
	return out
}

function decodeBaseN(input: string, alphabet: string, label: string): Buffer {
	const clean = input.replace(/\s+/g, "")
	if (clean.length === 0) return Buffer.alloc(0)
	const base = alphabet.length
	let leadingZeros = 0
	while (leadingZeros < clean.length && clean[leadingZeros] === alphabet[0]) {
		leadingZeros++
	}
	const bytes: number[] = []
	for (let i = leadingZeros; i < clean.length; i++) {
		const ch = clean[i]
		let carry = alphabet.indexOf(ch)
		if (carry < 0) {
			throw new ToolInputError(`Invalid ${label} character: "${ch}"`)
		}
		for (let j = 0; j < bytes.length; j++) {
			carry += bytes[j] * base
			bytes[j] = carry & 0xff
			carry >>= 8
		}
		while (carry > 0) {
			bytes.push(carry & 0xff)
			carry >>= 8
		}
	}
	const out = Buffer.alloc(leadingZeros + bytes.length)
	for (let i = 0; i < bytes.length; i++) {
		out[leadingZeros + i] = bytes[bytes.length - 1 - i]
	}
	return out
}

function decodeCodePoint(codePoint: number, raw: string): string {
	if (
		!Number.isInteger(codePoint) ||
		codePoint < 0 ||
		codePoint > 0x10ffff ||
		(codePoint >= 0xd800 && codePoint <= 0xdfff)
	) {
		return raw
	}
	return String.fromCodePoint(codePoint)
}

export const codecTools: AnyToolDefinition[] = [
	defineTool({
		id: "codec/base64/encode",
		group: "codec",
		title: "Base64 编码",
		summary: "Encode UTF-8 text to Base64 or Base64URL",
		primaryInput: "input",
		outputType: "text",
		inputSchema: z.object({
			input: z.string().describe("UTF-8 text to encode"),
			urlSafe: z
				.boolean()
				.default(false)
				.describe("Use URL-safe alphabet (- and _ instead of + and /)"),
			padding: z
				.boolean()
				.default(true)
				.describe("Include trailing '=' padding characters"),
		}),
		examples: [
			{
				description: "Encode text to standard Base64",
				params: { input: "Hello World", urlSafe: false, padding: true },
				output: "SGVsbG8gV29ybGQ=",
			},
		],
		execute: ({ input, urlSafe, padding }) => {
			const buf = Buffer.from(input, "utf8")
			if (urlSafe) {
				const raw = buf.toString("base64url")
				if (!padding) return raw
				const rem = raw.length % 4
				return rem === 0 ? raw : raw + "=".repeat(4 - rem)
			}
			const raw = buf.toString("base64")
			return padding ? raw : raw.replace(/=+$/, "")
		},
	}),

	defineTool({
		id: "codec/base64/decode",
		group: "codec",
		title: "Base64 解码",
		summary: "Decode Base64 or Base64URL into UTF-8 text",
		primaryInput: "input",
		outputType: "text",
		inputSchema: z.object({
			input: z.string().describe("Base64 or Base64URL string"),
		}),
		examples: [
			{
				description: "Decode a Base64 string",
				params: { input: "SGVsbG8gV29ybGQ=" },
				output: "Hello World",
			},
		],
		execute: ({ input }) => {
			const compact = input
				.replace(/\s+/g, "")
				.replace(/-/g, "+")
				.replace(/_/g, "/")
			if (compact.length % 4 === 1 || !/^[A-Za-z0-9+/]*={0,2}$/.test(compact)) {
				throw new ToolInputError("Invalid Base64 input")
			}
			if (compact.includes("=") && compact.length % 4 !== 0) {
				throw new ToolInputError("Invalid Base64 padding")
			}
			const rem = compact.length % 4
			const padded = rem === 0 ? compact : compact + "=".repeat(4 - rem)
			const buf = Buffer.from(padded, "base64")
			if (!isUtf8(buf)) {
				throw new ToolInputError("Decoded bytes are not valid UTF-8")
			}
			return buf.toString("utf8")
		},
	}),

	defineTool({
		id: "codec/url/encode",
		group: "codec",
		title: "URL 编码",
		summary: "Percent-encode a URL or URI component",
		primaryInput: "input",
		outputType: "text",
		inputSchema: z.object({
			input: z.string().describe("Text or URL to encode"),
			mode: z
				.enum(["component", "uri"])
				.default("component")
				.describe("component uses encodeURIComponent; uri uses encodeURI"),
		}),
		examples: [
			{
				description: "Encode a query parameter value",
				params: { input: "Hello World&a=1", mode: "component" },
				output: "Hello%20World%26a%3D1",
			},
		],
		execute: ({ input, mode }) => {
			try {
				return mode === "uri" ? encodeURI(input) : encodeURIComponent(input)
			} catch {
				throw new ToolInputError("Input contains invalid Unicode surrogates")
			}
		},
	}),

	defineTool({
		id: "codec/url/decode",
		group: "codec",
		title: "URL 解码",
		summary: "Decode a percent-encoded URL or URI component",
		primaryInput: "input",
		outputType: "text",
		inputSchema: z.object({
			input: z.string().describe("Percent-encoded string"),
			mode: z
				.enum(["component", "uri"])
				.default("component")
				.describe("component uses decodeURIComponent; uri uses decodeURI"),
		}),
		examples: [
			{
				description: "Decode a query parameter value",
				params: { input: "Hello%20World%26a%3D1", mode: "component" },
				output: "Hello World&a=1",
			},
		],
		execute: ({ input, mode }) => {
			try {
				return mode === "uri" ? decodeURI(input) : decodeURIComponent(input)
			} catch {
				throw new ToolInputError("Invalid URL-encoded input")
			}
		},
	}),

	defineTool({
		id: "codec/html/encode",
		group: "codec",
		title: "HTML 编码",
		summary: "Escape special HTML characters into entities",
		primaryInput: "input",
		outputType: "text",
		inputSchema: z.object({
			input: z.string().describe("Raw text to escape for HTML"),
		}),
		examples: [
			{
				description: "Escape HTML tags and quotes",
				params: { input: '<script title="a">' },
				output: "&lt;script title=&quot;a&quot;&gt;",
			},
		],
		execute: ({ input }) =>
			input.replace(/[&<>"']/g, ch => HTML_ENCODE_MAP[ch]),
	}),

	defineTool({
		id: "codec/html/decode",
		group: "codec",
		title: "HTML 解码",
		summary: "Decode common HTML named and numeric entities",
		primaryInput: "input",
		outputType: "text",
		inputSchema: z.object({
			input: z.string().describe("HTML-escaped text"),
		}),
		examples: [
			{
				description: "Decode HTML entities back to characters",
				params: { input: "&lt;script&gt; &#39;hi&#39; &#x2F;" },
				output: "<script> 'hi' /",
			},
		],
		execute: ({ input }) =>
			input.replace(
				/&(amp|lt|gt|quot|apos|nbsp);|&#(\d+);|&#[xX]([0-9a-fA-F]+);/g,
				(raw: string, named?: string, dec?: string, hex?: string) => {
					if (named) return HTML_NAMED_DECODE_MAP[named] ?? raw
					if (dec) return decodeCodePoint(Number.parseInt(dec, 10), raw)
					if (hex) return decodeCodePoint(Number.parseInt(hex, 16), raw)
					return raw
				},
			),
	}),

	defineTool({
		id: "codec/hex/encode",
		group: "codec",
		title: "Hex 编码",
		summary: "Encode UTF-8 text into hexadecimal bytes",
		primaryInput: "input",
		outputType: "text",
		inputSchema: z.object({
			input: z.string().describe("UTF-8 text to encode"),
			upper: z
				.boolean()
				.default(false)
				.describe("Use uppercase hex digits (A-F)"),
		}),
		examples: [
			{
				description: "Encode text as lowercase hex",
				params: { input: "hello", upper: false },
				output: "68656c6c6f",
			},
		],
		execute: ({ input, upper }) => {
			const hex = Buffer.from(input, "utf8").toString("hex")
			return upper ? hex.toUpperCase() : hex
		},
	}),

	defineTool({
		id: "codec/hex/decode",
		group: "codec",
		title: "Hex 解码",
		summary: "Decode hexadecimal bytes into UTF-8 text",
		primaryInput: "input",
		outputType: "text",
		inputSchema: z.object({
			input: z.string().describe("Hexadecimal string (whitespace ignored)"),
		}),
		examples: [
			{
				description: "Decode hex bytes to text",
				params: { input: "68656c6c6f" },
				output: "hello",
			},
		],
		execute: ({ input }) => {
			const cleaned = input.replace(/\s+/g, "")
			if (cleaned.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(cleaned)) {
				throw new ToolInputError("Invalid hex string")
			}
			const buf = Buffer.from(cleaned, "hex")
			if (!isUtf8(buf)) {
				throw new ToolInputError("Decoded bytes are not valid UTF-8")
			}
			return buf.toString("utf8")
		},
	}),

	defineTool({
		id: "codec/base32/encode",
		group: "codec",
		title: "Base32 编码",
		summary: "Encode UTF-8 text to RFC 4648 Base32",
		primaryInput: "input",
		outputType: "text",
		inputSchema: z.object({
			input: z.string().describe("UTF-8 text to encode"),
			padding: z
				.boolean()
				.default(true)
				.describe("Include trailing '=' padding characters"),
		}),
		examples: [
			{
				description: "Encode text to Base32",
				params: { input: "Hello", padding: true },
				output: "JBSWY3DP",
			},
		],
		execute: ({ input, padding }) => {
			const buf = Buffer.from(input, "utf8")
			if (buf.length === 0) return ""
			let bits = 0
			let value = 0
			let out = ""
			for (let i = 0; i < buf.length; i++) {
				value = (value << 8) | buf[i]
				bits += 8
				while (bits >= 5) {
					bits -= 5
					out += BASE32_ALPHABET[(value >>> bits) & 0x1f]
				}
			}
			if (bits > 0) {
				out += BASE32_ALPHABET[(value << (5 - bits)) & 0x1f]
			}
			if (padding) {
				const rem = out.length % 8
				if (rem !== 0) out += "=".repeat(8 - rem)
			}
			return out
		},
	}),

	defineTool({
		id: "codec/base32/decode",
		group: "codec",
		title: "Base32 解码",
		summary: "Decode RFC 4648 Base32 into UTF-8 text",
		primaryInput: "input",
		outputType: "text",
		inputSchema: z.object({
			input: z.string().describe("Base32 string (case-insensitive)"),
		}),
		examples: [
			{
				description: "Decode a Base32 string",
				params: { input: "JBSWY3DP" },
				output: "Hello",
			},
		],
		execute: ({ input }) => {
			const compact = input.replace(/\s+/g, "").toUpperCase()
			if (compact.length === 0) return ""
			if (!/^[A-Z2-7]+=*$/.test(compact)) {
				throw new ToolInputError("Invalid Base32 input")
			}
			const eqIdx = compact.indexOf("=")
			if (eqIdx !== -1) {
				const padCount = compact.length - eqIdx
				if (
					compact.length % 8 !== 0 ||
					!VALID_BASE32_PAD_COUNTS.has(padCount)
				) {
					throw new ToolInputError("Invalid Base32 padding")
				}
			}
			const body = eqIdx === -1 ? compact : compact.slice(0, eqIdx)
			const bodyRem = body.length % 8
			if (bodyRem === 1 || bodyRem === 3 || bodyRem === 6) {
				throw new ToolInputError("Invalid Base32 input")
			}
			let bits = 0
			let value = 0
			const bytes: number[] = []
			for (let i = 0; i < body.length; i++) {
				value = (value << 5) | BASE32_ALPHABET.indexOf(body[i])
				bits += 5
				if (bits >= 8) {
					bits -= 8
					bytes.push((value >>> bits) & 0xff)
				}
			}
			const buf = Buffer.from(bytes)
			if (!isUtf8(buf)) {
				throw new ToolInputError("Decoded bytes are not valid UTF-8")
			}
			return buf.toString("utf8")
		},
	}),

	defineTool({
		id: "codec/base58/encode",
		group: "codec",
		title: "Base58 编码",
		summary: "Encode UTF-8 text to Bitcoin Base58",
		notes: [`Input is limited to ${BASE_N_MAX_BYTES} UTF-8 bytes.`],
		primaryInput: "input",
		outputType: "text",
		inputSchema: z.object({
			input: baseNEncodeInputSchema.describe(
				`UTF-8 text to encode (max ${BASE_N_MAX_BYTES} UTF-8 bytes)`,
			),
		}),
		examples: [
			{
				description: "Encode text to Base58",
				params: { input: "Hello World" },
				output: "JxF12TrwUP45BMd",
			},
		],
		execute: ({ input }) =>
			encodeBaseN(Buffer.from(input, "utf8"), BASE58_ALPHABET),
	}),

	defineTool({
		id: "codec/base58/decode",
		group: "codec",
		title: "Base58 解码",
		summary: "Decode Bitcoin Base58 into UTF-8 text",
		notes: [`Input is limited to ${BASE_N_MAX_DECODE_CHARS} characters.`],
		primaryInput: "input",
		outputType: "text",
		inputSchema: z.object({
			input: baseNDecodeInputSchema.describe(
				`Base58 string (max ${BASE_N_MAX_DECODE_CHARS} characters)`,
			),
		}),
		examples: [
			{
				description: "Decode a Base58 string",
				params: { input: "JxF12TrwUP45BMd" },
				output: "Hello World",
			},
		],
		execute: ({ input }) => {
			const buf = decodeBaseN(input, BASE58_ALPHABET, "Base58")
			if (!isUtf8(buf)) {
				throw new ToolInputError("Decoded bytes are not valid UTF-8")
			}
			return buf.toString("utf8")
		},
	}),

	defineTool({
		id: "codec/base62/encode",
		group: "codec",
		title: "Base62 编码",
		summary: "Encode UTF-8 text to Base62 (0-9A-Za-z)",
		notes: [`Input is limited to ${BASE_N_MAX_BYTES} UTF-8 bytes.`],
		primaryInput: "input",
		outputType: "text",
		inputSchema: z.object({
			input: baseNEncodeInputSchema.describe(
				`UTF-8 text to encode (max ${BASE_N_MAX_BYTES} UTF-8 bytes)`,
			),
		}),
		examples: [
			{
				description: "Encode text to Base62",
				params: { input: "Hello World" },
				output: "73XpUgyMwkGr29M",
			},
		],
		execute: ({ input }) =>
			encodeBaseN(Buffer.from(input, "utf8"), BASE62_ALPHABET),
	}),

	defineTool({
		id: "codec/base62/decode",
		group: "codec",
		title: "Base62 解码",
		summary: "Decode Base62 (0-9A-Za-z) into UTF-8 text",
		notes: [`Input is limited to ${BASE_N_MAX_DECODE_CHARS} characters.`],
		primaryInput: "input",
		outputType: "text",
		inputSchema: z.object({
			input: baseNDecodeInputSchema.describe(
				`Base62 string (max ${BASE_N_MAX_DECODE_CHARS} characters)`,
			),
		}),
		examples: [
			{
				description: "Decode a Base62 string",
				params: { input: "73XpUgyMwkGr29M" },
				output: "Hello World",
			},
		],
		execute: ({ input }) => {
			const buf = decodeBaseN(input, BASE62_ALPHABET, "Base62")
			if (!isUtf8(buf)) {
				throw new ToolInputError("Decoded bytes are not valid UTF-8")
			}
			return buf.toString("utf8")
		},
	}),
]
