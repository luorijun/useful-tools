import { Buffer } from "node:buffer"
import * as z from "zod"
import { define } from "@/app"
import {
	BASE_N_MAX_BYTES,
	baseNEncodeInputSchema,
	encodeBaseN,
} from "@/tools/codec/_shared"

const BASE58_ALPHABET =
	"123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"

export default define({
	id: "codec/base58/encode",
	group: "codec",
	title: "Base58 编码",
	summary: "Encode UTF-8 text to Bitcoin Base58",
	notes: [`Input is limited to ${BASE_N_MAX_BYTES} UTF-8 bytes.`],
	primaryInput: "input",
	input: z.object({
		input: baseNEncodeInputSchema.describe(
			`UTF-8 text to encode (max ${BASE_N_MAX_BYTES} UTF-8 bytes)`,
		),
	}),
	output: z.string().describe("Base58 encoded string"),
	examples: [
		{
			description: "Encode text to Base58",
			params: { input: "Hello World" },
			output: "JxF12TrwUP45BMd",
		},
	],
	execute: ({ input }) =>
		encodeBaseN(Buffer.from(input, "utf8"), BASE58_ALPHABET),
})
