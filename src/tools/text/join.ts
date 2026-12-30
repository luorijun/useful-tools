import * as z from "zod"
import { define } from "@/app"
import { linesSchema, splitLines } from "@/tools/_shared"

export default define({
	id: "text/join",
	group: "text",
	title: "文本合并",
	summary: "Wrap and join multiple lines with a separator and quotes",
	primaryInput: "input",
	input: z.object({
		input: linesSchema.describe(
			"Input lines (newline-separated string or array of strings)",
		),
		separator: z
			.string()
			.default(",")
			.describe("Separator inserted between items")
			.meta({ examples: [",", ", ", "\n", " | ", ";"] }),
		quote: z
			.string()
			.default("")
			.describe("Wrapper string prepended and appended to each item")
			.meta({ examples: ["", "'", '"', "`"] }),
		trim: z
			.boolean()
			.default(true)
			.describe("Trim whitespace around each item"),
		skipEmpty: z
			.boolean()
			.default(true)
			.describe("Ignore empty items after trimming"),
	}),
	output: z.string().describe("Wrapped and joined text"),
	examples: [
		{
			description: "Join lines into single-quoted SQL list values",
			params: { input: "alice\nbob", separator: ",", quote: "'" },
			output: "'alice','bob'",
		},
	],
	execute: ({ input, separator, quote, trim, skipEmpty }) =>
		splitLines(input, { trim, skipEmpty })
			.map(item => `${quote}${item}${quote}`)
			.join(separator),
})
