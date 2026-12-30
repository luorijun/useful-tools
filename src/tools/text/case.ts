import * as z from "zod"
import { define } from "@/app"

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

export default define({
	id: "text/case",
	group: "text",
	title: "命名风格转换",
	summary: "Convert text between common identifier naming styles",
	primaryInput: "input",
	input: z.object({
		input: z.string().describe("Text or newline-separated identifiers"),
		to: z
			.enum(["camel", "pascal", "snake", "kebab", "constant", "upper", "lower"])
			.describe("Target case style"),
	}),
	output: z.string().describe("Converted text"),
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
})
