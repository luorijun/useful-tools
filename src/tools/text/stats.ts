import { Buffer } from "node:buffer"
import * as z from "zod"
import { define } from "@/app"

export default define({
	id: "text/stats",
	group: "text",
	title: "文本统计",
	summary: "Count characters, UTF-16 code units, UTF-8 bytes, lines, and words",
	primaryInput: "input",
	input: z.object({
		input: z.string().describe("UTF-8 text to measure"),
	}),
	output: z.object({
		chars: z.number().int().describe("Unicode code points"),
		codeUnits: z.number().int().describe("UTF-16 code units"),
		bytes: z.number().int().describe("UTF-8 byte length"),
		lines: z.number().int().describe("Line count"),
		words: z.number().int().describe("Whitespace-delimited word count"),
	}),
	examples: [
		{
			description: "Measure text statistics including emoji code points",
			params: { input: "hello 👋\nworld" },
			output: {
				chars: 13,
				codeUnits: 14,
				bytes: 16,
				lines: 2,
				words: 3,
			},
		},
	],
	execute: ({ input }) => ({
		chars: Array.from(input).length,
		codeUnits: input.length,
		bytes: Buffer.byteLength(input, "utf8"),
		lines: input.length === 0 ? 0 : input.split(/\r?\n/).length,
		words: input.trim() === "" ? 0 : input.trim().split(/\s+/).length,
	}),
})
