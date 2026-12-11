import assert from "node:assert/strict"
import { describe, it } from "node:test"
import type { StartRequestEvent } from "@solidjs/vite-plugin"
import { createResponseStub } from "@solidjs/web"
import { middleware } from "@/middleware"
import type { PageData } from "@/ui/page-data"

async function dispatch(
	path: string,
	init?: RequestInit & { search?: string },
): Promise<{
	response: Response
	event: StartRequestEvent
	ssrCalled: boolean
}> {
	const query = init?.search ? `?${init.search}` : ""
	const url = `http://localhost:5173${path}${query}`
	const request = new Request(url, init)
	const event = {
		request,
		locals: {},
		response: createResponseStub(),
	} as StartRequestEvent

	let ssrCalled = false
	const response = await middleware(event, async () => {
		ssrCalled = true
		const headers = new Headers(event.response.headers)
		headers.set("Content-Type", "text/html; charset=utf-8")
		return new Response("<html>ssr</html>", {
			status: event.response.status ?? 200,
			headers,
		})
	})

	return { response, event, ssrCalled }
}

describe("HTTP protocol and middleware dispatch", () => {
	it("supports GET query parameters including empty strings, booleans, and repeated arrays", async () => {
		const { response: emptyRes, ssrCalled } = await dispatch("/hash/digest", {
			search: "input=",
		})
		assert.equal(ssrCalled, false)
		assert.equal(emptyRes.status, 200)
		assert.equal(
			emptyRes.headers.get("content-type"),
			"text/plain; charset=utf-8",
		)
		assert.equal(emptyRes.headers.get("cache-control"), "no-store")
		const link = emptyRes.headers.get("link") ?? ""
		assert.match(link, /<\/hash\/digest\/help>; rel="describedby"/)
		assert.match(
			link,
			/<\/hash\/digest\/page>; rel="alternate"; type="text\/html"/,
		)
		assert.match(link, /<\/llms\.txt>; rel="index"/)
		assert.equal(
			await emptyRes.text(),
			"e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
		)

		const { response: falseBoolRes } = await dispatch("/codec/base64/encode", {
			search: "input=a&urlSafe=false&padding=0",
		})
		assert.equal(falseBoolRes.status, 200)
		assert.equal(await falseBoolRes.text(), "YQ")

		const { response: trueBoolRes } = await dispatch("/codec/base64/encode", {
			search: "input=>>?&urlSafe=1&padding=false",
		})
		assert.equal(trueBoolRes.status, 200)
		assert.equal(await trueBoolRes.text(), "Pj4_")

		const { response: arrayRes } = await dispatch("/text/set", {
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
		const { response: emptyInt } = await dispatch("/hash/bcrypt", {
			search: "input=hello&rounds=",
		})
		assert.equal(emptyInt.status, 400)
		const emptyJson = (await emptyInt.json()) as {
			error: string
			issues: Array<{ field: string }>
			docs: string
			page: string
		}
		assert.equal(emptyJson.issues[0].field, "rounds")
		assert.equal(emptyJson.docs, "/hash/bcrypt/help")
		assert.equal(emptyJson.page, "/hash/bcrypt/page")

		const { response: badInt } = await dispatch("/hash/bcrypt", {
			search: "input=hello&rounds=abc",
		})
		assert.equal(badInt.status, 400)

		const { response: badBool } = await dispatch("/codec/base64/encode", {
			search: "input=hello&urlSafe=yes",
		})
		assert.equal(badBool.status, 400)
	})

	it("supports POST application/json with body overriding query", async () => {
		const { response: res } = await dispatch("/hash/digest", {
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

		const { response: badJson } = await dispatch("/hash/digest", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: "{bad",
		})
		assert.equal(badJson.status, 400)

		const { response: arrayJson } = await dispatch("/hash/digest", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: "[1,2,3]",
		})
		assert.equal(arrayJson.status, 400)
	})

	it("supports POST application/x-www-form-urlencoded", async () => {
		const { response } = await dispatch("/text/join", {
			method: "POST",
			search: "separator=|",
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
			body: "input=a%0Ab&quote='&separator=,",
		})
		assert.equal(response.status, 200)
		assert.equal(await response.text(), "'a','b'")
	})

	it("supports POST text/plain and enforces byte limits and UTF-8 validation", async () => {
		const { response: res } = await dispatch("/hash/bcrypt", {
			method: "POST",
			search: "rounds=4",
			headers: { "Content-Type": "text/plain" },
			body: "secret-pass",
		})
		assert.equal(res.status, 200)
		assert.match(await res.text(), /^\$2[aby]\$04\$/)

		const { response: tooLong } = await dispatch("/hash/bcrypt", {
			method: "POST",
			headers: { "Content-Type": "text/plain" },
			body: "a".repeat(73),
		})
		assert.equal(tooLong.status, 400)
		const tooLongJson = (await tooLong.json()) as {
			issues: Array<{ field: string }>
		}
		assert.equal(tooLongJson.issues[0].field, "input")

		const { response: invalidUtf8 } = await dispatch("/hash/digest", {
			method: "POST",
			headers: { "Content-Type": "text/plain" },
			body: new Uint8Array([0xff, 0xfe]),
		})
		assert.equal(invalidUtf8.status, 400)

		const { response: noPrimary } = await dispatch("/text/set", {
			method: "POST",
			headers: { "Content-Type": "text/plain" },
			body: "hello",
		})
		assert.equal(noPrimary.status, 415)
	})

	it("handles POST without Content-Type, unsupported methods, and OPTIONS", async () => {
		const { response: emptyOk } = await dispatch("/id/uuid", {
			method: "POST",
			search: "count=2",
		})
		assert.equal(emptyOk.status, 200)
		assert.equal((await emptyOk.text()).split("\n").length, 2)

		const { response: emptyJsonOk } = await dispatch("/id/uuid", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
		})
		assert.equal(emptyJsonOk.status, 200)

		const { response: nonEmptyMissingCt } = await dispatch("/hash/digest", {
			method: "POST",
			body: "hello",
		})
		assert.equal(nonEmptyMissingCt.status, 415)

		const { response: unsupportedCt } = await dispatch("/hash/digest", {
			method: "POST",
			headers: { "Content-Type": "application/xml" },
			body: "<x/>",
		})
		assert.equal(unsupportedCt.status, 415)

		const { response: methodNotAllowed } = await dispatch("/hash/digest", {
			method: "DELETE",
		})
		assert.equal(methodNotAllowed.status, 405)
		assert.equal(methodNotAllowed.headers.get("allow"), "GET, POST, OPTIONS")

		const { response: opts } = await dispatch("/hash/digest", {
			method: "OPTIONS",
		})
		assert.equal(opts.status, 204)
		assert.equal(opts.headers.get("access-control-allow-origin"), "*")
	})

	it("serves /<id>/help as Markdown and enforces 400 when required params are missing", async () => {
		const { response: helpText, ssrCalled } = await dispatch(
			"/hash/bcrypt/help",
			{
				headers: { Accept: "application/json" },
			},
		)
		assert.equal(ssrCalled, false)
		assert.equal(helpText.status, 200)
		assert.equal(
			helpText.headers.get("content-type"),
			"text/plain; charset=utf-8",
		)
		assert.equal(helpText.headers.get("cache-control"), null)
		const md = await helpText.text()
		assert.ok(md.includes("# /hash/bcrypt"))
		assert.ok(md.includes("rounds"))

		const { response: postHelp } = await dispatch("/hash/bcrypt/help", {
			method: "POST",
		})
		assert.equal(postHelp.status, 405)
		assert.equal(postHelp.headers.get("allow"), "GET, HEAD, OPTIONS")
		assert.equal(
			((await postHelp.json()) as { docs: string }).docs,
			"/hash/bcrypt/help",
		)

		const { response: unknownHelp } = await dispatch("/hash/bcryp/help")
		assert.equal(unknownHelp.status, 404)
		assert.ok(
			((await unknownHelp.json()) as { hint: string }).hint.includes(
				"hash/bcrypt",
			),
		)

		const { response: queryHelpRes } = await dispatch("/hash/bcrypt", {
			search: "help",
		})
		assert.equal(queryHelpRes.status, 400)
		const err = (await queryHelpRes.json()) as {
			issues: Array<{ field: string }>
			docs: string
			page: string
		}
		assert.equal(err.issues[0].field, "input")
		assert.equal(err.docs, "/hash/bcrypt/help")
		assert.equal(err.page, "/hash/bcrypt/page")
	})

	it("serves discovery documents at root paths", async () => {
		const { response: llms } = await dispatch("/llms.txt")
		assert.equal(llms.status, 200)
		assert.equal(llms.headers.get("content-type"), "text/plain; charset=utf-8")
		assert.equal(llms.headers.get("cache-control"), null)
		assert.ok((await llms.text()).includes("http://localhost:5173"))

		const { response: llmsFull } = await dispatch("/llms-full.txt")
		assert.equal(llmsFull.status, 200)
		assert.equal(llmsFull.headers.get("cache-control"), null)
		assert.ok((await llmsFull.text()).includes("# /url/to-regex"))

		const { response: openapi } = await dispatch("/openapi.json")
		assert.equal(openapi.status, 200)
		assert.equal(openapi.headers.get("cache-control"), null)
		const spec = (await openapi.json()) as {
			openapi: string
			paths: Record<string, unknown>
		}
		assert.equal(spec.openapi, "3.1.0")
		assert.ok("/text/set" in spec.paths)

		for (const docPath of ["/llms.txt", "/openapi.json"]) {
			const postDoc = await dispatch(docPath, { method: "POST" })
			assert.equal(postDoc.ssrCalled, false)
			assert.equal(postDoc.response.status, 405)
			assert.equal(postDoc.response.headers.get("allow"), "GET, HEAD, OPTIONS")
		}
	})

	it("dispatches /, /<id>/page, unknown /page, and unknown API paths appropriately", async () => {
		const home = await dispatch("/")
		assert.equal(home.ssrCalled, true)
		assert.equal(home.response.status, 200)
		assert.equal(home.response.headers.get("cache-control"), null)
		const homeData = home.event.locals.pageData as Extract<
			PageData,
			{ kind: "home" }
		>
		assert.equal(homeData.kind, "home")
		assert.equal(homeData.title, "Useful Tools")
		assert.equal(homeData.origin, "http://localhost:5173")
		assert.equal(homeData.groups.length, 6)
		assert.equal(
			homeData.groups.reduce((sum, g) => sum + g.items.length, 0),
			32,
		)

		const toolPage = await dispatch("/text/set/page")
		assert.equal(toolPage.ssrCalled, true)
		assert.equal(toolPage.response.status, 200)
		assert.equal(toolPage.response.headers.get("cache-control"), null)
		const toolData = toolPage.event.locals.pageData as Extract<
			PageData,
			{ kind: "tool" }
		>
		assert.equal(toolData.kind, "tool")
		assert.equal(toolData.title, "集合运算 - Useful Tools")
		assert.equal(toolData.origin, "http://localhost:5173")
		assert.equal(toolData.meta.id, "text/set")
		assert.ok(toolData.meta.fields.length > 0)
		assert.ok(toolData.meta.examples.length > 0)

		const notFoundPage = await dispatch("/hash/bcryp/page")
		assert.equal(notFoundPage.ssrCalled, true)
		assert.equal(notFoundPage.response.status, 404)
		assert.equal(notFoundPage.response.headers.get("cache-control"), null)
		const nfData = notFoundPage.event.locals.pageData as Extract<
			PageData,
			{ kind: "not-found" }
		>
		assert.equal(nfData.kind, "not-found")
		assert.equal(nfData.title, "页面未找到 - Useful Tools")
		assert.ok(nfData.similar.includes("hash/bcrypt"))

		const notFoundApi = await dispatch("/hash/bcryp")
		assert.equal(notFoundApi.ssrCalled, false)
		assert.equal(notFoundApi.response.status, 404)
		const body = (await notFoundApi.response.json()) as {
			hint: string
			docs: string
		}
		assert.ok(body.hint.includes("hash/bcrypt"))
		assert.equal(body.docs, "/llms.txt")

		const unknownSolid = await dispatch("/__solid/unknown")
		assert.equal(unknownSolid.ssrCalled, false)
		assert.equal(unknownSolid.response.status, 404)
	})
})
