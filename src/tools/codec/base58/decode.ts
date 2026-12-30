import * as z from "zod"
import { define } from "@/app"
import {
	BASE_N_MAX_DECODE_CHARS,
	baseNDecodeInputSchema,
	decodeBaseN,
	decodeUtf8,
} from "@/tools/codec/_shared"

const BASE58_ALPHABET =
	"123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"

export default define({
	id: "codec/base58/decode",
	group: "codec",
	title: "Base58 解码",
	summary: "Decode Bitcoin Base58 into UTF-8 text",
	notes: [`Input is limited to ${BASE_N_MAX_DECODE_CHARS} characters.`],
	primaryInput: "input",
	input: z.object({
		input: baseNDecodeInputSchema.describe(
			`Base58 string (max ${BASE_N_MAX_DECODE_CHARS} characters)`,
		),
	}),
	output: z.string().describe("Decoded UTF-8 text"),
	examples: [
		{
			description: "Decode a Base58 string",
			params: { input: "JxF12TrwUP45BMd" },
			output: "Hello World",
		},
	],
	execute: ({ input }) =>
		decodeUtf8(decodeBaseN(input, BASE58_ALPHABET, "Base58")),
})
