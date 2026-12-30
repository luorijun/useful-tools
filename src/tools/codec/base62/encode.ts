import { Buffer } from "node:buffer"
import * as z from "zod"
import { define } from "@/app"
import {
	BASE_N_MAX_BYTES,
	baseNEncodeInputSchema,
	encodeBaseN,
} from "@/tools/codec/_shared"

const BASE62_ALPHABET =
	"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

export default define({
	id: "codec/base62/encode",
	group: "codec",
	title: "Base62 编码",
	summary: "Encode UTF-8 text to Base62 (0-9A-Za-z)",
	notes: [`Input is limited to ${BASE_N_MAX_BYTES} UTF-8 bytes.`],
	primaryInput: "input",
	input: z.object({
		input: baseNEncodeInputSchema.describe(
			`UTF-8 text to encode (max ${BASE_N_MAX_BYTES} UTF-8 bytes)`,
		),
	}),
	output: z.string().describe("Base62 encoded string"),
	examples: [
		{
			description: "Encode text to Base62",
			params: { input: "Hello World" },
			output: "73XpUgyMwkGr29M",
		},
	],
	execute: ({ input }) =>
		encodeBaseN(Buffer.from(input, "utf8"), BASE62_ALPHABET),
})
