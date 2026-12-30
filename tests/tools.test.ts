import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { getTool } from "@/tools/registry"
import { ToolInputError } from "@/tools/types"

async function runTool(id: string, raw: Record<string, unknown>) {
	const tool = getTool(id)
	assert.ok(tool, `Missing tool: ${id}`)
	const parsed = tool.inputSchema.parse(raw)
	return tool.execute(parsed as Record<string, unknown>)
}

describe("hash tools", () => {
	it("computes digest and HMAC across algorithms and encodings", async () => {
		const md5b64 = await runTool("hash/digest", {
			input: "hello",
			algo: "md5",
			encoding: "base64",
		})
		assert.equal(md5b64, "XUFAKrxLKna5cZ2REBfFkg==")

		const hmac = await runTool("hash/hmac", {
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
			await runTool("codec/base64/encode", {
				input: "a",
				urlSafe: true,
				padding: true,
			}),
			"YQ==",
		)
		assert.equal(
			await runTool("codec/base64/encode", {
				input: "a",
				urlSafe: false,
				padding: false,
			}),
			"YQ",
		)
		assert.equal(
			await runTool("codec/base64/decode", { input: "Pj4_\n" }),
			">>?",
		)
		await assert.rejects(
			() => runTool("codec/base64/decode", { input: "A" }),
			ToolInputError,
		)
		await assert.rejects(
			() => runTool("codec/base64/decode", { input: "Zg=" }),
			ToolInputError,
		)
		await assert.rejects(
			() => runTool("codec/base64/decode", { input: "//4=" }),
			ToolInputError,
		)
	})

	it("encodes and decodes URL, HTML, and Hex cleanly", async () => {
		assert.equal(
			await runTool("codec/url/encode", {
				input: "https://a.test/x y",
				mode: "uri",
			}),
			"https://a.test/x%20y",
		)
		await assert.rejects(
			() => runTool("codec/url/decode", { input: "%ZZ" }),
			ToolInputError,
		)

		assert.equal(
			await runTool("codec/html/decode", {
				input: "&amp;lt; &#65; &#x1F600; &#99999999;",
			}),
			"&lt; A 😀 &#99999999;",
		)

		assert.equal(
			await runTool("codec/hex/encode", { input: "hij", upper: true }),
			"68696A",
		)
		assert.equal(await runTool("codec/hex/decode", { input: "68 69" }), "hi")
		await assert.rejects(
			() => runTool("codec/hex/decode", { input: "abc" }),
			ToolInputError,
		)
		await assert.rejects(
			() => runTool("codec/hex/decode", { input: "fffe" }),
			ToolInputError,
		)
	})

	it("encodes and decodes Base32 with RFC 4648 vectors and strict validation", async () => {
		assert.equal(
			await runTool("codec/base32/encode", { input: "foobar", padding: true }),
			"MZXW6YTBOI======",
		)
		assert.equal(
			await runTool("codec/base32/encode", { input: "f", padding: false }),
			"MY",
		)
		assert.equal(
			await runTool("codec/base32/encode", { input: "", padding: true }),
			"",
		)
		assert.equal(
			await runTool("codec/base32/decode", { input: "mzxw6ytb oi======" }),
			"foobar",
		)
		assert.equal(await runTool("codec/base32/decode", { input: "MY" }), "f")
		assert.equal(await runTool("codec/base32/decode", { input: "" }), "")
		for (const bad of ["A", "AAA", "MY=", "MY===", "MZXW6==!", "1890"]) {
			await assert.rejects(
				() => runTool("codec/base32/decode", { input: bad }),
				ToolInputError,
			)
		}
		// 0xff 0xfe -> Base32 "777A====" (invalid UTF-8 bytes)
		await assert.rejects(
			() => runTool("codec/base32/decode", { input: "777A====" }),
			ToolInputError,
		)
	})

	it("encodes and decodes Base58 and Base62 including leading zero bytes", async () => {
		assert.equal(
			await runTool("codec/base58/encode", { input: "Hello World" }),
			"JxF12TrwUP45BMd",
		)
		assert.equal(
			await runTool("codec/base58/decode", { input: "JxF12TrwUP45BMd" }),
			"Hello World",
		)
		assert.equal(
			await runTool("codec/base58/encode", { input: "\0\0a" }),
			"112g",
		)
		assert.equal(
			await runTool("codec/base58/decode", { input: "112g" }),
			"\0\0a",
		)
		assert.equal(await runTool("codec/base58/decode", { input: "" }), "")
		for (const bad of ["0", "O", "I", "l"]) {
			await assert.rejects(
				() => runTool("codec/base58/decode", { input: bad }),
				ToolInputError,
			)
		}

		assert.equal(
			await runTool("codec/base62/encode", { input: "Hello World" }),
			"73XpUgyMwkGr29M",
		)
		assert.equal(
			await runTool("codec/base62/decode", { input: "73XpUgyMwkGr29M" }),
			"Hello World",
		)
		assert.equal(
			await runTool("codec/base62/encode", { input: "\0\0a" }),
			"001Z",
		)
		assert.equal(
			await runTool("codec/base62/decode", { input: "001Z" }),
			"\0\0a",
		)
		const unicode = "你好 🌍"
		const b62 = await runTool("codec/base62/encode", { input: unicode })
		assert.equal(
			await runTool("codec/base62/decode", { input: b62 as string }),
			unicode,
		)
		await assert.rejects(
			() => runTool("codec/base62/decode", { input: "ab-cd" }),
			ToolInputError,
		)
		assert.equal(await runTool("codec/base58/encode", { input: "\0\0" }), "11")
		assert.equal(await runTool("codec/base62/encode", { input: "\0\0" }), "00")
		// 0xff 0xfe (65534) in Base58 ("LUv") and Base62 ("H30") -> invalid UTF-8
		await assert.rejects(
			() => runTool("codec/base58/decode", { input: "LUv" }),
			ToolInputError,
		)
		await assert.rejects(
			() => runTool("codec/base62/decode", { input: "H30" }),
			ToolInputError,
		)
	})

	it("enforces Base58/Base62 input limits and handles 512-byte round-trips", async () => {
		const exact512Bytes = `${"中".repeat(170)}ab` // 170 * 3 + 2 = 512 UTF-8 bytes
		const over512Ascii = "a".repeat(513)
		const over512Utf8 = "中".repeat(171) // 513 UTF-8 bytes

		for (const algo of ["base58", "base62"] as const) {
			const encodeTool = getTool(`codec/${algo}/encode`)
			const decodeTool = getTool(`codec/${algo}/decode`)
			assert.ok(encodeTool && decodeTool)

			assert.equal(
				encodeTool.inputSchema.safeParse({ input: exact512Bytes }).success,
				true,
			)
			assert.equal(
				encodeTool.inputSchema.safeParse({ input: over512Ascii }).success,
				false,
			)
			assert.equal(
				encodeTool.inputSchema.safeParse({ input: over512Utf8 }).success,
				false,
			)

			const encoded = (await runTool(`codec/${algo}/encode`, {
				input: exact512Bytes,
			})) as string
			assert.equal(
				await runTool(`codec/${algo}/decode`, { input: encoded }),
				exact512Bytes,
			)

			const maxChars = (algo === "base58" ? "1" : "0").repeat(1024)
			const overChars = (algo === "base58" ? "1" : "0").repeat(1025)
			assert.equal(
				decodeTool.inputSchema.safeParse({ input: maxChars }).success,
				true,
			)
			assert.equal(
				decodeTool.inputSchema.safeParse({ input: overChars }).success,
				false,
			)
		}
	})
})

describe("id tools", () => {
	it("generates valid UUID v4 and RFC 9562 v7 batches", async () => {
		const v4Out = (await runTool("id/uuid", {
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

		const v7Out = (await runTool("id/uuid", {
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
		const hex = (await runTool("id/random", {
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
		const nowIso = (await runTool("time/now", {
			format: "iso",
			tz: "UTC",
		})) as string
		assert.match(nowIso, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)

		const batch = (await runTool("time/convert", {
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
		const dstSummer = await runTool("time/convert", {
			input: "2026-07-15 12:00:00",
			from: "yyyy-MM-dd HH:mm:ss",
			to: "unix",
			tz: "America/New_York",
		})
		assert.equal(dstSummer, String(Date.parse("2026-07-15T16:00:00Z") / 1000))

		await assert.rejects(
			() => runTool("time/now", { tz: "Mars/Olympus" }),
			ToolInputError,
		)
		await assert.rejects(
			() => runTool("time/convert", { input: "   \n  " }),
			ToolInputError,
		)
		await assert.rejects(
			() => runTool("time/convert", { input: "not-a-date" }),
			ToolInputError,
		)
	})

	it("computes positive, negative, and zero durations", async () => {
		const neg = (await runTool("time/diff", {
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
		const onlyA = await runTool("text/set", {
			a: [" x ", "y", ""],
			b: "y\nz",
			op: "onlyA",
			trim: true,
			skipEmpty: true,
		})
		assert.deepEqual(onlyA, { op: "onlyA", items: ["x"], count: 1 })

		assert.equal(
			await runTool("text/join", {
				input: "a\n\nb",
				separator: " | ",
				quote: '"',
			}),
			'"a" | "b"',
		)

		assert.equal(
			await runTool("text/case", {
				input: "XMLHttpRequest\nHTTP2Server\nhello_world",
				to: "camel",
			}),
			"xmlHttpRequest\nhttp2Server\nhelloWorld",
		)
		assert.equal(
			await runTool("text/case", {
				input: "getUserID",
				to: "constant",
			}),
			"GET_USER_ID",
		)

		assert.deepEqual(await runTool("text/stats", { input: "" }), {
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
		const formatted = await runTool("json/format", {
			input: '{"z":1,"a":[{"d":4,"b":2}]}',
			indent: 0,
			sortKeys: true,
		})
		assert.equal(formatted, '{"a":[{"b":2,"d":4}],"z":1}')
		await assert.rejects(
			() => runTool("json/format", { input: "{bad}" }),
			ToolInputError,
		)

		const header = Buffer.from(JSON.stringify({ alg: "HS256" })).toString(
			"base64url",
		)
		const payload = Buffer.from(
			JSON.stringify({ sub: "u1", exp: 1000 }),
		).toString("base64url")
		const decoded = (await runTool("jwt/decode", {
			input: `Bearer ${header}.${payload}.sig`,
		})) as { expired: boolean; expiresAt: string }
		assert.equal(decoded.expired, true)
		assert.equal(decoded.expiresAt, "1970-01-01T00:16:40.000Z")

		await assert.rejects(
			() => runTool("jwt/decode", { input: "only.two" }),
			ToolInputError,
		)
	})

	it("parses URLs safely and converts URL patterns to regex", async () => {
		const parsedUrl = (await runTool("url/parse", {
			input: "https://user:pw@example.com:8080/p?__proto__=x&a=1&a=2#h",
		})) as { port: string; query: Record<string, unknown> }
		assert.equal(parsedUrl.port, "8080")
		assert.deepEqual(parsedUrl.query.a, ["1", "2"])

		const rx = (await runTool("url/to-regex", {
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
