import * as z from "zod"
import { define } from "@/app"
import {
	BASE_N_MAX_DECODE_CHARS,
	baseNDecodeInputSchema,
	decodeBaseN,
	decodeUtf8,
} from "@/tools/codec/_shared"

const BASE62_ALPHABET =
	"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

export default define({
	id: "codec/base62/decode",
	group: "codec",
	title: "Base62 解码",
	summary: "Decode Base62 (0-9A-Za-z) into UTF-8 text",
	notes: [`Input is limited to ${BASE_N_MAX_DECODE_CHARS} characters.`],
	primaryInput: "input",
	input: z.object({
		input: baseNDecodeInputSchema.describe(
			`Base62 string (max ${BASE_N_MAX_DECODE_CHARS} characters)`,
		),
	}),
	output: z.string().describe("Decoded UTF-8 text"),
	examples: [
		{
			description: "Decode a Base62 string",
			params: { input: "73XpUgyMwkGr29M" },
			output: "Hello World",
		},
	],
	execute: ({ input }) =>
		decodeUtf8(decodeBaseN(input, BASE62_ALPHABET, "Base62")),
})
