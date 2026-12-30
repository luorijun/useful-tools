import { createHash } from "node:crypto"
import * as z from "zod"
import { define } from "@/app"

export default define({
	id: "hash/digest",
	group: "hash",
	title: "摘要哈希",
	summary: "Compute a cryptographic digest of UTF-8 text",
	primaryInput: "input",
	input: z.object({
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
	output: z.string().describe("Encoded cryptographic digest"),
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
})
