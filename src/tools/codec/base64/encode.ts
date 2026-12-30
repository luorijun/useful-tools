import { Buffer } from "node:buffer"
import * as z from "zod"
import { define } from "@/app"

export default define({
	id: "codec/base64/encode",
	group: "codec",
	title: "Base64 编码",
	summary: "Encode UTF-8 text to Base64 or Base64URL",
	primaryInput: "input",
	input: z.object({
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
	output: z.string().describe("Base64 or Base64URL string"),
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
})
