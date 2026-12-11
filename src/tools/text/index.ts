import { Buffer } from "node:buffer"
import * as z from "zod"
import {
	type AnyToolDefinition,
	defineTool,
	linesSchema,
	splitLines,
} from "@/tools/types"

type TextCaseTarget =
	| "camel"
	| "pascal"
	| "snake"
	| "kebab"
	| "constant"
	| "upper"
	| "lower"

function extractWords(line: string): string[] {
	return line
		.replace(/([a-z0-9])([A-Z])/g, "$1 $2")
		.replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
		.split(/[^a-zA-Z0-9]+/)
		.filter(Boolean)
}

function capitalize(word: string): string {
	const lower = word.toLowerCase()
	return lower.length === 0 ? "" : lower[0].toUpperCase() + lower.slice(1)
}

function convertLineCase(line: string, target: TextCaseTarget): string {
	if (target === "upper") return line.toUpperCase()
	if (target === "lower") return line.toLowerCase()

	const words = extractWords(line)
	if (words.length === 0) return ""

	switch (target) {
		case "camel":
			return words
				.map((word, index) =>
					index === 0 ? word.toLowerCase() : capitalize(word),
				)
				.join("")
		case "pascal":
			return words.map(capitalize).join("")
		case "snake":
			return words.map(word => word.toLowerCase()).join("_")
		case "kebab":
			return words.map(word => word.toLowerCase()).join("-")
		case "constant":
			return words.map(word => word.toUpperCase()).join("_")
	}
}

export const textTools: AnyToolDefinition[] = [
	defineTool({
		id: "text/set",
		group: "text",
		title: "集合运算",
		summary:
			"Compute union, intersection, and set differences on two item lists",
		notes: [
			"Pass multiline strings or JSON string arrays for parameters a and b.",
		],
		outputType: "json",
		inputSchema: z.object({
			a: linesSchema.describe(
				"First list (newline-separated string or array of strings)",
			),
			b: linesSchema.describe(
				"Second list (newline-separated string or array of strings)",
			),
			op: z
				.enum(["all", "union", "intersection", "diff", "onlyA", "onlyB"])
				.default("all")
				.describe("Set operation to return"),
			trim: z
				.boolean()
				.default(true)
				.describe("Trim whitespace around each item"),
			skipEmpty: z
				.boolean()
				.default(true)
				.describe("Ignore empty items after trimming"),
		}),
		examples: [
			{
				description: "Compute all set operations for two lists",
				params: { a: "a\nb\nc", b: "b\nc\nd", op: "all" },
				output: {
					union: ["a", "b", "c", "d"],
					intersection: ["b", "c"],
					diff: ["a", "d"],
					onlyA: ["a"],
					onlyB: ["d"],
					counts: {
						a: 3,
						b: 3,
						union: 4,
						intersection: 2,
						diff: 2,
						onlyA: 1,
						onlyB: 1,
					},
				},
			},
		],
		execute: ({ a, b, op, trim, skipEmpty }) => {
			const setA = new Set(splitLines(a, { trim, skipEmpty }))
			const setB = new Set(splitLines(b, { trim, skipEmpty }))
			const union = [...new Set([...setA, ...setB])]
			const intersection: string[] = []
			const onlyA: string[] = []
			const onlyB: string[] = []

			for (const item of union) {
				if (!setB.has(item)) {
					onlyA.push(item)
				} else if (!setA.has(item)) {
					onlyB.push(item)
				} else {
					intersection.push(item)
				}
			}
			const diff = [...onlyA, ...onlyB]

			if (op === "all") {
				return {
					union,
					intersection,
					diff,
					onlyA,
					onlyB,
					counts: {
						a: setA.size,
						b: setB.size,
						union: union.length,
						intersection: intersection.length,
						diff: diff.length,
						onlyA: onlyA.length,
						onlyB: onlyB.length,
					},
				}
			}

			const selected: Record<Exclude<typeof op, "all">, string[]> = {
				union,
				intersection,
				diff,
				onlyA,
				onlyB,
			}
			const items = selected[op]
			return { op, items, count: items.length }
		},
	}),

	defineTool({
		id: "text/join",
		group: "text",
		title: "文本合并",
		summary: "Wrap and join multiple lines with a separator and quotes",
		primaryInput: "input",
		outputType: "text",
		inputSchema: z.object({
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
	}),

	defineTool({
		id: "text/case",
		group: "text",
		title: "命名风格转换",
		summary: "Convert text between common identifier naming styles",
		primaryInput: "input",
		outputType: "text",
		inputSchema: z.object({
			input: z.string().describe("Text or newline-separated identifiers"),
			to: z
				.enum([
					"camel",
					"pascal",
					"snake",
					"kebab",
					"constant",
					"upper",
					"lower",
				])
				.describe("Target case style"),
		}),
		examples: [
			{
				description: "Convert identifier to snake_case",
				params: { input: "XMLHttpRequest", to: "snake" },
				output: "xml_http_request",
			},
		],
		execute: ({ input, to }) =>
			input
				.split(/\r?\n/)
				.map(line => convertLineCase(line, to))
				.join("\n"),
	}),

	defineTool({
		id: "text/stats",
		group: "text",
		title: "文本统计",
		summary:
			"Count characters, UTF-16 code units, UTF-8 bytes, lines, and words",
		primaryInput: "input",
		outputType: "json",
		inputSchema: z.object({
			input: z.string().describe("UTF-8 text to measure"),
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
	}),
]
