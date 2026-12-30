import * as z from "zod"
import { define } from "@/app"

const HTML_NAMED_DECODE_MAP: Record<string, string> = {
	amp: "&",
	lt: "<",
	gt: ">",
	quot: '"',
	apos: "'",
	nbsp: "\u00a0",
}

function decodeCodePoint(codePoint: number, raw: string): string {
	if (
		!Number.isInteger(codePoint) ||
		codePoint < 0 ||
		codePoint > 0x10ffff ||
		(codePoint >= 0xd800 && codePoint <= 0xdfff)
	) {
		return raw
	}
	return String.fromCodePoint(codePoint)
}

export default define({
	id: "codec/html/decode",
	group: "codec",
	title: "HTML 解码",
	summary: "Decode common HTML named and numeric entities",
	primaryInput: "input",
	input: z.object({
		input: z.string().describe("HTML-escaped text"),
	}),
	output: z.string().describe("Decoded plain text"),
	examples: [
		{
			description: "Decode HTML entities back to characters",
			params: { input: "&lt;script&gt; &#39;hi&#39; &#x2F;" },
			output: "<script> 'hi' /",
		},
	],
	execute: ({ input }) =>
		input.replace(
			/&(amp|lt|gt|quot|apos|nbsp);|&#(\d+);|&#[xX]([0-9a-fA-F]+);/g,
			(raw: string, named?: string, dec?: string, hex?: string) => {
				if (named) return HTML_NAMED_DECODE_MAP[named] ?? raw
				if (dec) return decodeCodePoint(Number.parseInt(dec, 10), raw)
				if (hex) return decodeCodePoint(Number.parseInt(hex, 16), raw)
				return raw
			},
		),
})
