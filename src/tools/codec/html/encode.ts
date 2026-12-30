import * as z from "zod"
import { define } from "@/app"

const HTML_ENCODE_MAP: Record<string, string> = {
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	'"': "&quot;",
	"'": "&#39;",
}

export default define({
	id: "codec/html/encode",
	group: "codec",
	title: "HTML 编码",
	summary: "Escape special HTML characters into entities",
	primaryInput: "input",
	input: z.object({
		input: z.string().describe("Raw text to escape for HTML"),
	}),
	output: z.string().describe("HTML-escaped text"),
	examples: [
		{
			description: "Escape HTML tags and quotes",
			params: { input: '<script title="a">' },
			output: "&lt;script title=&quot;a&quot;&gt;",
		},
	],
	execute: ({ input }) => input.replace(/[&<>"']/g, ch => HTML_ENCODE_MAP[ch]),
})
