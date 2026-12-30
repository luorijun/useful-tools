import { createHmac } from "node:crypto"
import * as z from "zod"
import { define } from "@/app"

export default define({
	id: "hash/hmac",
	group: "hash",
	title: "HMAC 签名",
	summary: "Compute an HMAC signature for UTF-8 text",
	notes: [
		"Prefer POST with application/json so secret keys do not appear in query strings.",
	],
	primaryInput: "input",
	input: z.object({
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
	output: z.string().describe("Encoded HMAC signature"),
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
})
