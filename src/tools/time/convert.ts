import * as z from "zod"
import { define, ToolInputError } from "@/app"
import { linesSchema, splitLines } from "@/tools/_shared"
import { formatInTimeZone, parseInputDate } from "@/tools/time/_shared"

export default define({
	id: "time/convert",
	group: "time",
	title: "时间格式转换",
	summary: "Convert one or more timestamps/date strings between formats",
	primaryInput: "input",
	input: z.object({
		input: linesSchema.describe(
			"One or more timestamps/date strings (newline-separated or array)",
		),
		from: z
			.string()
			.default("auto")
			.describe(
				"Input format: auto, unix, unix_ms, or date-fns pattern (e.g. yyyy-MM-dd HH:mm:ss)",
			)
			.meta({
				examples: [
					"auto",
					"unix",
					"unix_ms",
					"yyyy-MM-dd HH:mm:ss",
					"yyyy/MM/dd HH:mm:ss",
				],
			}),
		to: z
			.string()
			.default("iso")
			.describe("Output format: iso, unix, unix_ms, or date-fns pattern")
			.meta({
				examples: [
					"iso",
					"unix",
					"unix_ms",
					"yyyy-MM-dd HH:mm:ss",
					"yyyy/MM/dd HH:mm:ss",
				],
			}),
		tz: z
			.string()
			.default("UTC")
			.describe("IANA time zone for parsing naive inputs and formatting")
			.meta({
				examples: [
					"UTC",
					"Asia/Shanghai",
					"America/New_York",
					"Europe/London",
					"Asia/Tokyo",
				],
			}),
	}),
	output: z.string().describe("Newline-separated converted timestamps"),
	examples: [
		{
			description: "Convert Unix timestamp to Asia/Shanghai datetime",
			params: {
				input: "1700000000",
				from: "unix",
				to: "yyyy-MM-dd HH:mm:ss",
				tz: "Asia/Shanghai",
			},
			output: "2023-11-15 06:13:20",
		},
	],
	execute: ({ input, from, to, tz }) => {
		const lines = splitLines(input, { trim: true, skipEmpty: true })
		if (lines.length === 0) {
			throw new ToolInputError("Input must contain at least one timestamp")
		}
		return lines
			.map(line => formatInTimeZone(parseInputDate(line, from, tz), to, tz))
			.join("\n")
	},
})
