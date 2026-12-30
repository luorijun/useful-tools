import * as z from "zod"
import { define } from "@/app"

const REGEX_META_RE = /[.*+?^${}()|[\]\\]/
const NAMED_PARAM_RE = /^\/:([A-Za-z_][A-Za-z0-9_]*)/

export default define({
	id: "url/to-regex",
	group: "dev",
	title: "URL 转正则",
	summary:
		"Convert a URL or path pattern with * / ** / :param placeholders into a RegExp",
	primaryInput: "input",
	input: z.object({
		input: z
			.string()
			.min(1)
			.describe(
				"URL or route pattern supporting **, *, and /:param placeholders",
			),
		anchor: z
			.boolean()
			.default(true)
			.describe("Wrap output pattern with ^ and $ anchors"),
	}),
	output: z.string().describe("Generated regular expression source"),
	examples: [
		{
			description: "Convert a route pattern with port and named parameter",
			params: {
				input: "https://example.com:8080/users/:id/files/*",
				anchor: true,
			},
			output: "^https://example\\.com:8080/users/(?<id>[^/]+)/files/[^/]*$",
		},
	],
	execute: ({ input, anchor }) => {
		let out = ""
		let i = 0
		while (i < input.length) {
			if (input.startsWith("**", i)) {
				out += ".*"
				i += 2
				continue
			}
			if (input[i] === "*") {
				out += "[^/]*"
				i += 1
				continue
			}
			const paramMatch = NAMED_PARAM_RE.exec(input.slice(i))
			if (paramMatch) {
				out += `/(?<${paramMatch[1]}>[^/]+)`
				i += paramMatch[0].length
				continue
			}
			const ch = input[i]
			out += REGEX_META_RE.test(ch) ? `\\${ch}` : ch
			i += 1
		}
		return anchor ? `^${out}$` : out
	},
})
