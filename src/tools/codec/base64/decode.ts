import { Buffer } from "node:buffer"
import * as z from "zod"
import { define, ToolInputError } from "@/app"
import { decodeUtf8 } from "@/tools/codec/_shared"

export default define({
	id: "codec/base64/decode",
	group: "codec",
	title: "Base64 解码",
	summary: "Decode Base64 or Base64URL into UTF-8 text",
	primaryInput: "input",
	input: z.object({
		input: z.string().describe("Base64 or Base64URL string"),
	}),
	output: z.string().describe("Decoded UTF-8 text"),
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
		return decodeUtf8(Buffer.from(padded, "base64"))
	},
})
