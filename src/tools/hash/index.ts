import { createHash, createHmac } from "node:crypto"
import * as z from "zod"
import { type AnyToolDefinition, defineTool } from "@/tools/types"

export const hashTools: AnyToolDefinition[] = [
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
