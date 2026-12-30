import { Buffer } from "node:buffer"
import * as z from "zod"
import { define } from "@/app"

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"

export default define({
	id: "codec/base32/encode",
	group: "codec",
	title: "Base32 编码",
	summary: "Encode UTF-8 text to RFC 4648 Base32",
	primaryInput: "input",
	input: z.object({
		input: z.string().describe("UTF-8 text to encode"),
		padding: z
			.boolean()
			.default(true)
			.describe("Include trailing '=' padding characters"),
	}),
	output: z.string().describe("RFC 4648 Base32 string"),
	examples: [
		{
			description: "Encode text to Base32",
			params: { input: "Hello", padding: true },
			output: "JBSWY3DP",
		},
	],
	execute: ({ input, padding }) => {
		const buf = Buffer.from(input, "utf8")
		if (buf.length === 0) return ""
		let bits = 0
		let value = 0
		let out = ""
		for (let i = 0; i < buf.length; i++) {
			value = (value << 8) | buf[i]
			bits += 8
			while (bits >= 5) {
				bits -= 5
				out += BASE32_ALPHABET[(value >>> bits) & 0x1f]
			}
		}
		if (bits > 0) {
			out += BASE32_ALPHABET[(value << (5 - bits)) & 0x1f]
		}
		if (padding) {
			const rem = out.length % 8
			if (rem !== 0) out += "=".repeat(8 - rem)
		}
		return out
	},
})
