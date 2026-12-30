import * as z from "zod"
import { define, ToolInputError } from "@/app"

export default define({
	id: "codec/url/encode",
	group: "codec",
	title: "URL 编码",
	summary: "Percent-encode a URL or URI component",
	primaryInput: "input",
	input: z.object({
		input: z.string().describe("Text or URL to encode"),
		mode: z
			.enum(["component", "uri"])
			.default("component")
			.describe("component uses encodeURIComponent; uri uses encodeURI"),
	}),
	output: z.string().describe("Percent-encoded string"),
	examples: [
		{
			description: "Encode a query parameter value",
			params: { input: "Hello World&a=1", mode: "component" },
			output: "Hello%20World%26a%3D1",
		},
	],
	execute: ({ input, mode }) => {
		try {
			return mode === "uri" ? encodeURI(input) : encodeURIComponent(input)
		} catch {
			throw new ToolInputError("Input contains invalid Unicode surrogates")
		}
	},
})
