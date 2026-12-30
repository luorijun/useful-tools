import { Buffer, isUtf8 } from "node:buffer"
import * as z from "zod"
import { ToolInputError } from "@/app"

export const BASE_N_MAX_BYTES = 512
export const BASE_N_MAX_DECODE_CHARS = 1024

export const baseNEncodeInputSchema = z
	.string()
	.refine(
		value => Buffer.byteLength(value, "utf8") <= BASE_N_MAX_BYTES,
		`Must be at most ${BASE_N_MAX_BYTES} UTF-8 bytes`,
	)

export const baseNDecodeInputSchema = z
	.string()
	.max(
		BASE_N_MAX_DECODE_CHARS,
		`Must be at most ${BASE_N_MAX_DECODE_CHARS} characters`,
	)

export function decodeUtf8(buf: Buffer): string {
	if (!isUtf8(buf)) {
		throw new ToolInputError("Decoded bytes are not valid UTF-8")
	}
	return buf.toString("utf8")
}

export function encodeBaseN(bytes: Buffer, alphabet: string): string {
	if (bytes.length === 0) return ""
	const base = alphabet.length
	let leadingZeros = 0
	while (leadingZeros < bytes.length && bytes[leadingZeros] === 0) {
		leadingZeros++
	}
	if (leadingZeros === bytes.length) {
		return alphabet[0].repeat(leadingZeros)
	}
	const size =
		Math.ceil(
			(bytes.length - leadingZeros) * (Math.log(256) / Math.log(base)),
		) + 1
	const digits = new Uint8Array(size)
	let len = 1
	for (let i = leadingZeros; i < bytes.length; i++) {
		let carry = bytes[i]
		for (let j = 0; j < len; j++) {
			carry += digits[j] << 8
			digits[j] = carry % base
			carry = (carry / base) | 0
		}
		while (carry > 0) {
			digits[len++] = carry % base
			carry = (carry / base) | 0
		}
	}
	let out = alphabet[0].repeat(leadingZeros)
	for (let i = len - 1; i >= 0; i--) {
		out += alphabet[digits[i]]
	}
	return out
}

export function decodeBaseN(
	input: string,
	alphabet: string,
	label: string,
): Buffer {
	const clean = input.replace(/\s+/g, "")
	if (clean.length === 0) return Buffer.alloc(0)
	const base = alphabet.length
	let leadingZeros = 0
	while (leadingZeros < clean.length && clean[leadingZeros] === alphabet[0]) {
		leadingZeros++
	}
	const bytes: number[] = []
	for (let i = leadingZeros; i < clean.length; i++) {
		const ch = clean[i]
		let carry = alphabet.indexOf(ch)
		if (carry < 0) {
			throw new ToolInputError(`Invalid ${label} character: "${ch}"`)
		}
		for (let j = 0; j < bytes.length; j++) {
			carry += bytes[j] * base
			bytes[j] = carry & 0xff
			carry >>= 8
		}
		while (carry > 0) {
			bytes.push(carry & 0xff)
			carry >>= 8
		}
	}
	const out = Buffer.alloc(leadingZeros + bytes.length)
	for (let i = 0; i < bytes.length; i++) {
		out[leadingZeros + i] = bytes[bytes.length - 1 - i]
	}
	return out
}
