import { Buffer } from "node:buffer"
import { createHash, createHmac } from "node:crypto"
import { compare, hash } from "bcrypt"
import * as z from "zod"
import { type AnyToolDefinition, defineTool } from "@/tools/types"

const BCRYPT_MAX_BYTES = 72

const bcryptInputSchema = z
	.string()
	.refine(
		value => Buffer.byteLength(value, "utf8") <= BCRYPT_MAX_BYTES,
		`Must be at most ${BCRYPT_MAX_BYTES} UTF-8 bytes`,
	)

export const hashTools: AnyToolDefinition[] = [
	defineTool({
		id: "hash/bcrypt",
		group: "hash",
		title: "Bcrypt 哈希",
		summary: "Generate a bcrypt password hash",
		notes: [
			`Input is limited to ${BCRYPT_MAX_BYTES} UTF-8 bytes (bcrypt truncation limit).`,
			"Prefer POST (application/json or text/plain) for passwords so they are not logged in URLs.",
		],
		primaryInput: "input",
		outputType: "text",
		inputSchema: z.object({
			input: bcryptInputSchema.describe(
				`Plain text to hash (max ${BCRYPT_MAX_BYTES} UTF-8 bytes)`,
			),
			rounds: z
				.number()
				.int()
				.min(4)
				.max(12)
				.default(10)
				.describe("Bcrypt cost factor (4-12)"),
		}),
		examples: [
			{
				description: "Hash a string with cost factor 4",
				params: { input: "hello", rounds: 4 },
			},
		],
		execute: async ({ input, rounds }) => hash(input, rounds),
	}),

	defineTool({
		id: "hash/bcrypt/verify",
		group: "hash",
		title: "Bcrypt 校验",
		summary: "Verify plain text against a bcrypt hash",
		notes: [
			`Input is limited to ${BCRYPT_MAX_BYTES} UTF-8 bytes.`,
			"Prefer POST with application/json so neither plaintext nor hash appears in URLs.",
		],
		primaryInput: "input",
		outputType: "json",
		inputSchema: z.object({
			input: bcryptInputSchema.describe(
				`Plain text candidate (max ${BCRYPT_MAX_BYTES} UTF-8 bytes)`,
			),
			hash: z.string().min(1).describe("Bcrypt hash string to verify against"),
		}),
		examples: [
			{
				description: "Verify a matching password and hash",
				params: {
					input: "hello",
					hash: "$2b$04$SKRXefbycS2dfjfQLYkO7e.jNvydGqwCYap28MxGsniUGS1Os9D16",
				},
				output: { valid: true },
			},
		],
		execute: async ({ input, hash: expectedHash }) => ({
			valid: await compare(input, expectedHash),
		}),
	}),

	defineTool({
		id: "hash/digest",
		group: "hash",
		title: "摘要哈希",
		summary: "Compute a cryptographic digest of UTF-8 text",
		primaryInput: "input",
		outputType: "text",
		inputSchema: z.object({
			input: z.string().describe("UTF-8 text to digest"),
			algo: z
				.enum(["sha256", "md5", "sha1", "sha384", "sha512"])
				.default("sha256")
				.describe("Hash algorithm"),
			encoding: z
				.enum(["hex", "base64"])
				.default("hex")
				.describe("Output encoding"),
		}),
		examples: [
			{
				description: "Compute SHA-256 hex digest",
				params: { input: "hello", algo: "sha256", encoding: "hex" },
				output:
					"2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
			},
		],
		execute: ({ input, algo, encoding }) =>
			createHash(algo).update(input, "utf8").digest(encoding),
	}),

	defineTool({
		id: "hash/hmac",
		group: "hash",
		title: "HMAC 签名",
		summary: "Compute an HMAC signature for UTF-8 text",
		notes: [
			"Prefer POST with application/json so secret keys do not appear in query strings.",
		],
		primaryInput: "input",
		outputType: "text",
		inputSchema: z.object({
			input: z.string().describe("Message payload to sign"),
			key: z.string().describe("Secret HMAC key"),
			algo: z
				.enum(["sha256", "sha1", "sha384", "sha512", "md5"])
				.default("sha256")
				.describe("Hash algorithm"),
			encoding: z
				.enum(["hex", "base64"])
				.default("hex")
				.describe("Output encoding"),
		}),
		examples: [
			{
				description: "Compute HMAC-SHA256 in hex",
				params: {
					input: "hello",
					key: "secret",
					algo: "sha256",
					encoding: "hex",
				},
				output:
					"88aab3ede8d3adf94d26ab90d3bafd4a2083070c3bcce9c014ee04a443847c0b",
			},
		],
		execute: ({ input, key, algo, encoding }) =>
			createHmac(algo, key).update(input, "utf8").digest(encoding),
	}),
]
