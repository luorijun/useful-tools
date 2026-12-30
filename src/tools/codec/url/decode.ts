import * as z from "zod"
import { define, ToolInputError } from "@/app"

export default define({
	id: "codec/url/decode",
	group: "codec",
	title: "URL 解码",
	summary: "Decode a percent-encoded URL or URI component",
	primaryInput: "input",
	input: z.object({
		input: z.string().describe("Percent-encoded string"),
		mode: z
			.enum(["component", "uri"])
			.default("component")
			.describe("component uses decodeURIComponent; uri uses decodeURI"),
	}),
	output: z.string().describe("Decoded string"),
	examples: [
		{
			description: "Decode a query parameter value",
			params: { input: "Hello%20World%26a%3D1", mode: "component" },
			output: "Hello World&a=1",
		},
	],
	execute: ({ input, mode }) => {
		try {
			return mode === "uri" ? decodeURI(input) : decodeURIComponent(input)
		} catch {
			throw new ToolInputError("Invalid URL-encoded input")
		}
	},
})
