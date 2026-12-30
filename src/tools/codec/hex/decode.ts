import { Buffer } from "node:buffer"
import * as z from "zod"
import { define, ToolInputError } from "@/app"
import { decodeUtf8 } from "@/tools/codec/_shared"

export default define({
	id: "codec/hex/decode",
	group: "codec",
	title: "Hex 解码",
	summary: "Decode hexadecimal bytes into UTF-8 text",
	primaryInput: "input",
	input: z.object({
		input: z.string().describe("Hexadecimal string (whitespace ignored)"),
	}),
	output: z.string().describe("Decoded UTF-8 text"),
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
		return decodeUtf8(Buffer.from(cleaned, "hex"))
	},
})
