import { Buffer } from "node:buffer"
import * as z from "zod"
import { define, ToolInputError } from "@/app"
import { decodeUtf8 } from "@/tools/codec/_shared"

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
const VALID_BASE32_PAD_COUNTS = new Set([1, 3, 4, 6])

export default define({
	id: "codec/base32/decode",
	group: "codec",
	title: "Base32 解码",
	summary: "Decode RFC 4648 Base32 into UTF-8 text",
	primaryInput: "input",
	input: z.object({
		input: z.string().describe("Base32 string (case-insensitive)"),
	}),
	output: z.string().describe("Decoded UTF-8 text"),
	examples: [
		{
			description: "Decode a Base32 string",
			params: { input: "JBSWY3DP" },
			output: "Hello",
		},
	],
	execute: ({ input }) => {
		const compact = input.replace(/\s+/g, "").toUpperCase()
		if (compact.length === 0) return ""
		if (!/^[A-Z2-7]+=*$/.test(compact)) {
			throw new ToolInputError("Invalid Base32 input")
		}
		const eqIdx = compact.indexOf("=")
		if (eqIdx !== -1) {
			const padCount = compact.length - eqIdx
			if (compact.length % 8 !== 0 || !VALID_BASE32_PAD_COUNTS.has(padCount)) {
				throw new ToolInputError("Invalid Base32 padding")
			}
		}
		const body = eqIdx === -1 ? compact : compact.slice(0, eqIdx)
		const bodyRem = body.length % 8
		if (bodyRem === 1 || bodyRem === 3 || bodyRem === 6) {
			throw new ToolInputError("Invalid Base32 input")
		}
		let bits = 0
		let value = 0
		const bytes: number[] = []
		for (let i = 0; i < body.length; i++) {
			value = (value << 5) | BASE32_ALPHABET.indexOf(body[i])
			bits += 5
			if (bits >= 8) {
				bits -= 8
				bytes.push((value >>> bits) & 0xff)
			}
		}
		return decodeUtf8(Buffer.from(bytes))
	},
})
