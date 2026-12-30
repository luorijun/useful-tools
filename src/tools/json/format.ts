import * as z from "zod"
import { define, ToolInputError } from "@/app"

function sortJsonKeys(value: unknown): unknown {
	if (Array.isArray(value)) {
		return value.map(sortJsonKeys)
	}
	if (value !== null && typeof value === "object") {
		const record = value as Record<string, unknown>
		const sorted: Record<string, unknown> = {}
		for (const key of Object.keys(record).sort()) {
			sorted[key] = sortJsonKeys(record[key])
		}
		return sorted
	}
	return value
}

export default define({
	id: "json/format",
	group: "dev",
	title: "JSON 格式化",
	summary: "Validate, format, minify, or sort keys in a JSON document",
	primaryInput: "input",
	input: z.object({
		input: z.string().describe("JSON string to format"),
		indent: z
			.number()
			.int()
			.min(0)
			.max(8)
			.default(2)
			.describe("Indentation spaces (0 minifies to single-line JSON)"),
		sortKeys: z
			.boolean()
			.default(false)
			.describe("Recursively sort object keys alphabetically"),
	}),
	output: z.string().describe("Formatted JSON document"),
	examples: [
		{
			description: "Minify JSON with sorted keys",
			params: { input: '{"b":1,"a":2}', indent: 0, sortKeys: true },
			output: '{"a":2,"b":1}',
		},
	],
	execute: ({ input, indent, sortKeys }) => {
		let parsed: unknown
		try {
			parsed = JSON.parse(input)
		} catch (err) {
			const msg = err instanceof Error ? err.message : "Invalid JSON"
			throw new ToolInputError(`Invalid JSON: ${msg}`)
		}
		const normalized = sortKeys ? sortJsonKeys(parsed) : parsed
		return indent === 0
			? JSON.stringify(normalized)
			: JSON.stringify(normalized, null, indent)
	},
})
