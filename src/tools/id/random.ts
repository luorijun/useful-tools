import { randomInt } from "node:crypto"
import * as z from "zod"
import { define } from "@/app"

const CHARSETS = {
	alnum: "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz",
	hex: "0123456789abcdef",
	base64url: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_",
	digits: "0123456789",
	ascii:
		"!\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~",
} as const

export default define({
	id: "id/random",
	group: "id",
	title: "随机字符串",
	summary: "Generate cryptographically random strings",
	input: z.object({
		length: z
			.number()
			.int()
			.min(1)
			.max(256)
			.default(16)
			.describe("Length of each string (1-256)"),
		charset: z
			.enum(["alnum", "hex", "base64url", "digits", "ascii"])
			.default("alnum")
			.describe("Character set"),
		count: z
			.number()
			.int()
			.min(1)
			.max(100)
			.default(1)
			.describe("Number of strings to generate (1-100)"),
	}),
	output: z.string().describe("Newline-separated random strings"),
	examples: [
		{
			description: "Generate a 24-character alphanumeric token",
			params: { length: 24, charset: "alnum", count: 1 },
		},
	],
	execute: ({ length, charset, count }) => {
		const alphabet = CHARSETS[charset]
		const items: string[] = []
		for (let i = 0; i < count; i++) {
			let out = ""
			for (let j = 0; j < length; j++) {
				out += alphabet[randomInt(0, alphabet.length)]
			}
			items.push(out)
		}
		return items.join("\n")
	},
})
