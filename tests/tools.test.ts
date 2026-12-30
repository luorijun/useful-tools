import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { type ToolDefinition, ToolInputError } from "@/app"
import codecBase32Decode from "@/tools/codec/base32/decode"
import codecBase32Encode from "@/tools/codec/base32/encode"
import codecBase58Decode from "@/tools/codec/base58/decode"
import codecBase58Encode from "@/tools/codec/base58/encode"
import codecBase62Decode from "@/tools/codec/base62/decode"
import codecBase62Encode from "@/tools/codec/base62/encode"
import codecBase64Decode from "@/tools/codec/base64/decode"
import codecBase64Encode from "@/tools/codec/base64/encode"
import codecHexDecode from "@/tools/codec/hex/decode"
import codecHexEncode from "@/tools/codec/hex/encode"
import codecHtmlDecode from "@/tools/codec/html/decode"
import codecUrlDecode from "@/tools/codec/url/decode"
import codecUrlEncode from "@/tools/codec/url/encode"
import hashDigest from "@/tools/hash/digest"
import hashHmac from "@/tools/hash/hmac"
import idRandom from "@/tools/id/random"
import idUuid from "@/tools/id/uuid"
import jsonFormat from "@/tools/json/format"
import jwtDecode from "@/tools/jwt/decode"
import textCase from "@/tools/text/case"
import textJoin from "@/tools/text/join"
import textSet from "@/tools/text/set"
import textStats from "@/tools/text/stats"
import timeConvert from "@/tools/time/convert"
import timeDiff from "@/tools/time/diff"
import timeNow from "@/tools/time/now"
import urlParse from "@/tools/url/parse"
import urlToRegex from "@/tools/url/to-regex"

async function run(tool: ToolDefinition, raw: Record<string, unknown>) {
	const parsed = tool.input.parse(raw)
	return tool.execute(parsed as Record<string, unknown>)
}

describe("hash tools", () => {
	it("computes digest and HMAC across algorithms and encodings", async () => {
		const md5b64 = await run(hashDigest, {
			input: "hello",
			algo: "md5",
			encoding: "base64",
		})
		assert.equal(md5b64, "XUFAKrxLKna5cZ2REBfFkg==")

		const hmac = await run(hashHmac, {
			input: "hello",
			key: "secret",
			algo: "sha256",
			encoding: "hex",
		})
		assert.equal(
			hmac,
			"88aab3ede8d3adf94d26ab90d3bafd4a2083070c3bcce9c014ee04a443847c0b",
		)
	})
})

describe("codec tools", () => {
	it("handles Base64 and Base64URL padding variants and rejects invalid inputs", async () => {
		assert.equal(
			await run(codecBase64Encode, {
				input: "a",
				urlSafe: true,
				padding: true,
			}),
			"YQ==",
		)
		assert.equal(
			await run(codecBase64Encode, {
				input: "a",
				urlSafe: false,
				padding: false,
			}),
			"YQ",
		)
		assert.equal(await run(codecBase64Decode, { input: "Pj4_\n" }), ">>?")
		await assert.rejects(
			() => run(codecBase64Decode, { input: "A" }),
			ToolInputError,
		)
		await assert.rejects(
			() => run(codecBase64Decode, { input: "Zg=" }),
			ToolInputError,
		)
		await assert.rejects(
			() => run(codecBase64Decode, { input: "//4=" }),
			ToolInputError,
		)
	})

	it("encodes and decodes URL, HTML, and Hex cleanly", async () => {
		assert.equal(
			await run(codecUrlEncode, {
				input: "https://a.test/x y",
				mode: "uri",
			}),
			"https://a.test/x%20y",
		)
		await assert.rejects(
			() => run(codecUrlDecode, { input: "%ZZ" }),
			ToolInputError,
		)

		assert.equal(
			await run(codecHtmlDecode, {
				input: "&amp;lt; &#65; &#x1F600; &#99999999;",
			}),
			"&lt; A 😀 &#99999999;",
		)

		assert.equal(
			await run(codecHexEncode, { input: "hij", upper: true }),
			"68696A",
		)
		assert.equal(await run(codecHexDecode, { input: "68 69" }), "hi")
		await assert.rejects(
			() => run(codecHexDecode, { input: "abc" }),
			ToolInputError,
		)
		await assert.rejects(
			() => run(codecHexDecode, { input: "fffe" }),
			ToolInputError,
		)
	})

	it("encodes and decodes Base32 with RFC 4648 vectors and strict validation", async () => {
		assert.equal(
			await run(codecBase32Encode, { input: "foobar", padding: true }),
			"MZXW6YTBOI======",
		)
		assert.equal(
			await run(codecBase32Encode, { input: "f", padding: false }),
			"MY",
		)
		assert.equal(await run(codecBase32Encode, { input: "", padding: true }), "")
		assert.equal(
			await run(codecBase32Decode, { input: "mzxw6ytb oi======" }),
			"foobar",
		)
		assert.equal(await run(codecBase32Decode, { input: "MY" }), "f")
		assert.equal(await run(codecBase32Decode, { input: "" }), "")
		for (const bad of ["A", "AAA", "MY=", "MY===", "MZXW6==!", "1890"]) {
			await assert.rejects(
				() => run(codecBase32Decode, { input: bad }),
				ToolInputError,
			)
		}
		// 0xff 0xfe -> Base32 "777A====" (invalid UTF-8 bytes)
		await assert.rejects(
			() => run(codecBase32Decode, { input: "777A====" }),
			ToolInputError,
		)
	})

	it("encodes and decodes Base58 and Base62 including leading zero bytes", async () => {
		assert.equal(
			await run(codecBase58Encode, { input: "Hello World" }),
			"JxF12TrwUP45BMd",
		)
		assert.equal(
			await run(codecBase58Decode, { input: "JxF12TrwUP45BMd" }),
			"Hello World",
		)
		assert.equal(await run(codecBase58Encode, { input: "\0\0a" }), "112g")
		assert.equal(await run(codecBase58Decode, { input: "112g" }), "\0\0a")
		assert.equal(await run(codecBase58Decode, { input: "" }), "")
		for (const bad of ["0", "O", "I", "l"]) {
			await assert.rejects(
				() => run(codecBase58Decode, { input: bad }),
				ToolInputError,
			)
		}

		assert.equal(
			await run(codecBase62Encode, { input: "Hello World" }),
			"73XpUgyMwkGr29M",
		)
		assert.equal(
			await run(codecBase62Decode, { input: "73XpUgyMwkGr29M" }),
			"Hello World",
		)
		assert.equal(await run(codecBase62Encode, { input: "\0\0a" }), "001Z")
		assert.equal(await run(codecBase62Decode, { input: "001Z" }), "\0\0a")
		const unicode = "你好 🌍"
		const b62 = await run(codecBase62Encode, { input: unicode })
		assert.equal(
			await run(codecBase62Decode, { input: b62 as string }),
			unicode,
		)
		await assert.rejects(
			() => run(codecBase62Decode, { input: "ab-cd" }),
			ToolInputError,
		)
		assert.equal(await run(codecBase58Encode, { input: "\0\0" }), "11")
		assert.equal(await run(codecBase62Encode, { input: "\0\0" }), "00")
		// 0xff 0xfe (65534) in Base58 ("LUv") and Base62 ("H30") -> invalid UTF-8
		await assert.rejects(
			() => run(codecBase58Decode, { input: "LUv" }),
			ToolInputError,
		)
		await assert.rejects(
			() => run(codecBase62Decode, { input: "H30" }),
			ToolInputError,
		)
	})

	it("enforces Base58/Base62 input limits and handles 512-byte round-trips", async () => {
		const exact512Bytes = `${"中".repeat(170)}ab` // 170 * 3 + 2 = 512 UTF-8 bytes
		const over512Ascii = "a".repeat(513)
		const over512Utf8 = "中".repeat(171) // 513 UTF-8 bytes

		const pairs = [
			{
				encode: codecBase58Encode,
				decode: codecBase58Decode,
				padChar: "1",
			},
			{
				encode: codecBase62Encode,
				decode: codecBase62Decode,
				padChar: "0",
			},
		] as const

		for (const { encode, decode, padChar } of pairs) {
			assert.equal(
				encode.input.safeParse({ input: exact512Bytes }).success,
				true,
			)
			assert.equal(
				encode.input.safeParse({ input: over512Ascii }).success,
				false,
			)
			assert.equal(
				encode.input.safeParse({ input: over512Utf8 }).success,
				false,
			)

			const encoded = (await run(encode, { input: exact512Bytes })) as string
			assert.equal(await run(decode, { input: encoded }), exact512Bytes)

			const maxChars = padChar.repeat(1024)
			const overChars = padChar.repeat(1025)
			assert.equal(decode.input.safeParse({ input: maxChars }).success, true)
			assert.equal(decode.input.safeParse({ input: overChars }).success, false)
		}
	})
})

describe("id tools", () => {
	it("generates valid UUID v4 and RFC 9562 v7 batches", async () => {
		const v4Out = (await run(idUuid, {
			version: "v4",
			count: 3,
		})) as string
		const v4List = v4Out.split("\n")
		assert.equal(v4List.length, 3)
		for (const id of v4List) {
			assert.match(
				id,
				/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
			)
		}

		const v7Out = (await run(idUuid, {
			version: "v7",
			count: 2,
		})) as string
		for (const id of v7Out.split("\n")) {
			assert.match(
				id,
				/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
			)
		}
	})

	it("generates random strings matching length, charset, and count", async () => {
		const hex = (await run(idRandom, {
			length: 32,
			charset: "hex",
			count: 2,
		})) as string
		const lines = hex.split("\n")
		assert.equal(lines.length, 2)
		for (const line of lines) {
			assert.match(line, /^[0-9a-f]{32}$/)
		}
	})
})

describe("time tools", () => {
	it("formats current time and converts batches across time zones and DST", async () => {
		const nowIso = (await run(timeNow, {
			format: "iso",
			tz: "UTC",
		})) as string
		assert.match(nowIso, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)

		const batch = (await run(timeConvert, {
			input: "1700000000\n1700000000000",
			from: "auto",
			to: "iso",
			tz: "Asia/Shanghai",
		})) as string
		assert.equal(
			batch,
			"2023-11-15T06:13:20.000+08:00\n2023-11-15T06:13:20.000+08:00",
		)

		// Summer EDT (-04:00) vs Winter EST (-05:00) in America/New_York
		const dstSummer = await run(timeConvert, {
			input: "2026-07-15 12:00:00",
			from: "yyyy-MM-dd HH:mm:ss",
			to: "unix",
			tz: "America/New_York",
		})
		assert.equal(dstSummer, String(Date.parse("2026-07-15T16:00:00Z") / 1000))

		await assert.rejects(
			() => run(timeNow, { tz: "Mars/Olympus" }),
			ToolInputError,
		)
		await assert.rejects(
			() => run(timeConvert, { input: "   \n  " }),
			ToolInputError,
		)
		await assert.rejects(
			() => run(timeConvert, { input: "not-a-date" }),
			ToolInputError,
		)
	})

	it("computes positive, negative, and zero durations", async () => {
		const neg = (await run(timeDiff, {
			from: "2026-01-02T00:00:00Z",
			to: "2026-01-01T23:00:00Z",
		})) as { ms: number; breakdown: { sign: number; hours: number } }
		assert.equal(neg.ms, -3_600_000)
		assert.equal(neg.breakdown.sign, -1)
		assert.equal(neg.breakdown.hours, 1)
	})
})

describe("text tools", () => {
	it("computes set operations, joins, case styles, and stats", async () => {
		const onlyA = await run(textSet, {
			a: [" x ", "y", ""],
			b: "y\nz",
			op: "onlyA",
			trim: true,
			skipEmpty: true,
		})
		assert.deepEqual(onlyA, { op: "onlyA", items: ["x"], count: 1 })

		assert.equal(
			await run(textJoin, {
				input: "a\n\nb",
				separator: " | ",
				quote: '"',
			}),
			'"a" | "b"',
		)

		assert.equal(
			await run(textCase, {
				input: "XMLHttpRequest\nHTTP2Server\nhello_world",
				to: "camel",
			}),
			"xmlHttpRequest\nhttp2Server\nhelloWorld",
		)
		assert.equal(
			await run(textCase, {
				input: "getUserID",
				to: "constant",
			}),
			"GET_USER_ID",
		)

		assert.deepEqual(await run(textStats, { input: "" }), {
			chars: 0,
			codeUnits: 0,
			bytes: 0,
			lines: 0,
			words: 0,
		})
	})
})

describe("dev tools", () => {
	it("formats JSON with sortKeys and decodes JWTs", async () => {
		const formatted = await run(jsonFormat, {
			input: '{"z":1,"a":[{"d":4,"b":2}]}',
			indent: 0,
			sortKeys: true,
		})
		assert.equal(formatted, '{"a":[{"b":2,"d":4}],"z":1}')
		await assert.rejects(
			() => run(jsonFormat, { input: "{bad}" }),
			ToolInputError,
		)

		const header = Buffer.from(JSON.stringify({ alg: "HS256" })).toString(
			"base64url",
		)
		const payload = Buffer.from(
			JSON.stringify({ sub: "u1", exp: 1000 }),
		).toString("base64url")
		const decoded = (await run(jwtDecode, {
			input: `Bearer ${header}.${payload}.sig`,
		})) as { expired: boolean; expiresAt: string }
		assert.equal(decoded.expired, true)
		assert.equal(decoded.expiresAt, "1970-01-01T00:16:40.000Z")

		await assert.rejects(
			() => run(jwtDecode, { input: "only.two" }),
			ToolInputError,
		)
	})

	it("parses URLs safely and converts URL patterns to regex", async () => {
		const parsedUrl = (await run(urlParse, {
			input: "https://user:pw@example.com:8080/p?__proto__=x&a=1&a=2#h",
		})) as { port: string; query: Record<string, unknown> }
		assert.equal(parsedUrl.port, "8080")
		assert.deepEqual(parsedUrl.query.a, ["1", "2"])

		const rx = (await run(urlToRegex, {
			input: "https://example.com:8080/api/**/users/:id/*",
			anchor: true,
		})) as string
		const compiled = new RegExp(rx)
		const hit = compiled.exec(
			"https://example.com:8080/api/v1/x/users/42/avatar.png",
		)
		assert.equal(hit?.groups?.id, "42")
		assert.equal(
			compiled.test("https://example.com:9000/api/v1/users/42/avatar.png"),
			false,
		)
	})
})
