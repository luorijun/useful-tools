import { Buffer } from "node:buffer"
import * as z from "zod"
import { define } from "@/app"

export default define({
	id: "codec/hex/encode",
	group: "codec",
	title: "Hex 编码",
	summary: "Encode UTF-8 text into hexadecimal bytes",
	primaryInput: "input",
	input: z.object({
		input: z.string().describe("UTF-8 text to encode"),
		upper: z
			.boolean()
			.default(false)
			.describe("Use uppercase hex digits (A-F)"),
	}),
	output: z.string().describe("Hexadecimal byte string"),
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
})
