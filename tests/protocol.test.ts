import assert from "node:assert/strict"
import { describe, it } from "node:test"
import {
	GET as toolGet,
	OPTIONS as toolOptions,
	POST as toolPost,
} from "@/app/api/[...path]/route"
import { GET as openapiGet } from "@/app/api/openapi.json/route"
import { GET as apiCatalogGet } from "@/app/api/route"
import { GET as llmsGet } from "@/app/llms.txt/route"
import { GET as llmsFullGet } from "@/app/llms-full.txt/route"

function callTool(
	path: string,
	init?: RequestInit & { search?: string },
): Promise<Response> {
	const slug = path.split("/").filter(Boolean)
	const query = init?.search ? `?${init.search}` : ""
	const url = `http://localhost:3000/api/${path}${query}`
	const request = new Request(url, init)
	const context = { params: Promise.resolve({ path: slug }) }
	return (init?.method ?? "GET") === "POST"
		? toolPost(request, context)
		: toolGet(request, context)
}

describe("HTTP protocol adapter", () => {
	it("supports GET query parameters including empty strings, booleans, and repeated arrays", async () => {
		const emptyRes = await callTool("hash/digest", { search: "input=" })
		assert.equal(emptyRes.status, 200)
		assert.equal(
			emptyRes.headers.get("content-type"),
			"text/plain; charset=utf-8",
		)
		assert.equal(emptyRes.headers.get("cache-control"), "no-store")
		assert.match(
			emptyRes.headers.get("link") ?? "",
			/<\/api\/hash\/digest\?help>; rel="describedby"/,
		)
		assert.equal(
			await emptyRes.text(),
			"e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
		)

		const falseBoolRes = await callTool("codec/base64/encode", {
			search: "input=a&urlSafe=false&padding=0",
		})
		assert.equal(falseBoolRes.status, 200)
		assert.equal(await falseBoolRes.text(), "YQ")

		const trueBoolRes = await callTool("codec/base64/encode", {
			search: "input=>>?&urlSafe=1&padding=false",
		})
		assert.equal(trueBoolRes.status, 200)
		assert.equal(await trueBoolRes.text(), "Pj4_")

		const arrayRes = await callTool("text/set", {
			search: "a=x&a=y&b=y&b=z&op=intersection",
		})
		assert.equal(arrayRes.status, 200)
		assert.match(
			arrayRes.headers.get("content-type") ?? "",
			/^application\/json/,
		)
		assert.deepEqual(await arrayRes.json(), {
			op: "intersection",
			items: ["y"],
			count: 1,
		})
	})

	it("rejects malformed scalar query params cleanly with 400 JSON", async () => {
		const emptyInt = await callTool("hash/bcrypt", {
			search: "input=hello&rounds=",
		})
		assert.equal(emptyInt.status, 400)
		const emptyJson = (await emptyInt.json()) as {
			error: string
			issues: Array<{ field: string }>
			docs: string
		}
		assert.equal(emptyJson.issues[0].field, "rounds")
		assert.equal(emptyJson.docs, "/api/hash/bcrypt?help")

		const badInt = await callTool("hash/bcrypt", {
			search: "input=hello&rounds=abc",
		})
		assert.equal(badInt.status, 400)

		const badBool = await callTool("codec/base64/encode", {
			search: "input=hello&urlSafe=yes",
		})
		assert.equal(badBool.status, 400)
	})

	it("supports POST application/json with body overriding query", async () => {
		const res = await callTool("hash/digest", {
			method: "POST",
			search: "algo=md5&input=ignored",
			headers: { "Content-Type": "application/json; charset=utf-8" },
			body: JSON.stringify({ input: "hello", algo: "sha256" }),
		})
		assert.equal(res.status, 200)
		assert.equal(
			await res.text(),
			"2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
		)

		const badJson = await callTool("hash/digest", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: "{bad",
		})
		assert.equal(badJson.status, 400)

		const arrayJson = await callTool("hash/digest", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: "[1,2,3]",
		})
		assert.equal(arrayJson.status, 400)
	})

	it("supports POST application/x-www-form-urlencoded", async () => {
		const res = await callTool("text/join", {
			method: "POST",
			search: "separator=|",
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
			body: "input=a%0Ab&quote='&separator=,",
		})
		assert.equal(res.status, 200)
		assert.equal(await res.text(), "'a','b'")
	})

	it("supports POST text/plain and enforces byte limits and UTF-8 validation", async () => {
		const res = await callTool("hash/bcrypt", {
			method: "POST",
			search: "rounds=4",
			headers: { "Content-Type": "text/plain" },
			body: "secret-pass",
		})
		assert.equal(res.status, 200)
		const hashed = await res.text()
		assert.match(hashed, /^\$2[aby]\$04\$/)

		const tooLong = await callTool("hash/bcrypt", {
			method: "POST",
			headers: { "Content-Type": "text/plain" },
			body: "a".repeat(73),
		})
		assert.equal(tooLong.status, 400)

		const invalidUtf8 = await callTool("hash/digest", {
			method: "POST",
			headers: { "Content-Type": "text/plain" },
			body: new Uint8Array([0xff, 0xfe]),
		})
		assert.equal(invalidUtf8.status, 400)

		const noPrimary = await callTool("text/set", {
			method: "POST",
			headers: { "Content-Type": "text/plain" },
			body: "hello",
		})
		assert.equal(noPrimary.status, 415)
	})

	it("handles POST without Content-Type correctly for empty vs non-empty body", async () => {
		const emptyOk = await callTool("id/uuid", {
			method: "POST",
			search: "count=2",
		})
		assert.equal(emptyOk.status, 200)
		assert.equal((await emptyOk.text()).split("\n").length, 2)

		const emptyJsonOk = await callTool("id/uuid", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
		})
		assert.equal(emptyJsonOk.status, 200)

		const nonEmptyMissingCt = await callTool("hash/digest", {
			method: "POST",
			body: "hello",
		})
		assert.equal(nonEmptyMissingCt.status, 415)

		const unsupportedCt = await callTool("hash/digest", {
			method: "POST",
			headers: { "Content-Type": "application/xml" },
			body: "<x/>",
		})
		assert.equal(unsupportedCt.status, 415)
	})

	it("serves ?help in Markdown and JSON, and enforces 400 when required params are missing", async () => {
		const helpText = await callTool("hash/bcrypt", { search: "help" })
		assert.equal(helpText.status, 200)
		assert.equal(
			helpText.headers.get("content-type"),
			"text/plain; charset=utf-8",
		)
		const md = await helpText.text()
		assert.ok(md.includes("# /api/hash/bcrypt"))
		assert.ok(md.includes("rounds"))

		const helpJson = await callTool("hash/bcrypt", {
			search: "help",
			headers: { Accept: "application/json" },
		})
		assert.equal(helpJson.status, 200)
		const doc = (await helpJson.json()) as { id: string; primaryInput: string }
		assert.equal(doc.id, "hash/bcrypt")
		assert.equal(doc.primaryInput, "input")

		const missingRes = await callTool("hash/bcrypt")
		assert.equal(missingRes.status, 400)
		const err = (await missingRes.json()) as {
			error: string
			issues: Array<{ field: string }>
			docs: string
		}
		assert.equal(err.issues[0].field, "input")
		assert.equal(err.docs, "/api/hash/bcrypt?help")
	})

	it("returns 404 with similar tool suggestions and 204 for OPTIONS", async () => {
		const notFound = await callTool("hash/bcryp")
		assert.equal(notFound.status, 404)
		const body = (await notFound.json()) as { hint: string; docs: string }
		assert.ok(body.hint.includes("hash/bcrypt"))
		assert.equal(body.docs, "/llms.txt")

		const opts = toolOptions()
		assert.equal(opts.status, 204)
		assert.equal(opts.headers.get("access-control-allow-origin"), "*")
	})

	it("serves llms.txt, llms-full.txt, /api catalog, and /api/openapi.json", async () => {
		const llms = await llmsGet(new Request("https://tools.test/llms.txt"))
		assert.equal(llms.status, 200)
		assert.equal(llms.headers.get("content-type"), "text/plain; charset=utf-8")
		assert.ok((await llms.text()).includes("https://tools.test/api"))

		const llmsFull = await llmsFullGet(
			new Request("https://tools.test/llms-full.txt"),
		)
		assert.equal(llmsFull.status, 200)
		assert.ok((await llmsFull.text()).includes("# /api/url/to-regex"))

		const catMd = await apiCatalogGet(new Request("https://tools.test/api"))
		assert.equal(catMd.status, 200)
		assert.equal(catMd.headers.get("content-type"), "text/plain; charset=utf-8")

		const catJson = await apiCatalogGet(
			new Request("https://tools.test/api", {
				headers: { Accept: "application/json" },
			}),
		)
		assert.equal(catJson.status, 200)
		const catObj = (await catJson.json()) as { tools: unknown[] }
		assert.equal(catObj.tools.length, 32)

		const openapi = await openapiGet(
			new Request("https://tools.test/api/openapi.json"),
		)
		assert.equal(openapi.status, 200)
		const spec = (await openapi.json()) as { openapi: string }
		assert.equal(spec.openapi, "3.1.0")
	})
})
