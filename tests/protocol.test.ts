import assert from "node:assert/strict"
import { describe, it } from "node:test"
import app from "@/main"

function dispatch(
	path: string,
	init?: RequestInit & { search?: string },
): Promise<Response> {
	const query = init?.search ? `?${init.search}` : ""
	const url = `http://localhost:5173${path}${query}`
	return Promise.resolve(app.fetch(new Request(url, init)))
}

describe("HTTP protocol and page routing", () => {
	it("supports GET query parameters including empty strings, booleans, and repeated arrays", async () => {
		const emptyRes = await dispatch("/hash/digest", { search: "input=" })
		assert.equal(emptyRes.status, 200)
		assert.match(
			emptyRes.headers.get("content-type") ?? "",
			/^text\/plain; charset=utf-8$/i,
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

		const falseBoolRes = await dispatch("/codec/base64/encode", {
			search: "input=a&urlSafe=false&padding=0",
		})
		assert.equal(falseBoolRes.status, 200)
		assert.equal(await falseBoolRes.text(), "YQ")

		const trueBoolRes = await dispatch("/codec/base64/encode", {
			search: "input=>>?&urlSafe=1&padding=false",
		})
		assert.equal(trueBoolRes.status, 200)
		assert.equal(await trueBoolRes.text(), "Pj4_")

		const arrayRes = await dispatch("/text/set", {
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
		const emptyInt = await dispatch("/id/uuid", { search: "count=" })
		assert.equal(emptyInt.status, 400)
		const emptyJson = (await emptyInt.json()) as {
			error: string
			issues: Array<{ field: string }>
			docs: string
			page: string
		}
		assert.equal(emptyJson.issues[0].field, "count")
		assert.equal(emptyJson.docs, "/id/uuid/help")
		assert.equal(emptyJson.page, "/id/uuid/page")

		const badInt = await dispatch("/id/uuid", { search: "count=abc" })
		assert.equal(badInt.status, 400)

		const badBool = await dispatch("/codec/base64/encode", {
			search: "input=hello&urlSafe=yes",
		})
		assert.equal(badBool.status, 400)
	})

	it("supports POST application/json with body overriding query", async () => {
		const res = await dispatch("/hash/digest", {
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

		const badJson = await dispatch("/hash/digest", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: "{bad",
		})
		assert.equal(badJson.status, 400)

		const arrayJson = await dispatch("/hash/digest", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: "[1,2,3]",
		})
		assert.equal(arrayJson.status, 400)
	})

	it("supports POST application/x-www-form-urlencoded", async () => {
		const response = await dispatch("/text/join", {
			method: "POST",
			search: "separator=|",
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
			body: "input=a%0Ab&quote='&separator=,",
		})
		assert.equal(response.status, 200)
		assert.equal(await response.text(), "'a','b'")
	})

	it("supports POST text/plain and enforces byte limits and UTF-8 validation", async () => {
		const res = await dispatch("/hash/digest", {
			method: "POST",
			search: "algo=md5",
			headers: { "Content-Type": "text/plain" },
			body: "hello",
		})
		assert.equal(res.status, 200)
		assert.equal(await res.text(), "5d41402abc4b2a76b9719d911017c592")

		const tooLong = await dispatch("/codec/base58/encode", {
			method: "POST",
			headers: { "Content-Type": "text/plain" },
			body: "a".repeat(513),
		})
		assert.equal(tooLong.status, 400)
		const tooLongJson = (await tooLong.json()) as {
			issues: Array<{ field: string }>
		}
		assert.equal(tooLongJson.issues[0].field, "input")

		const over1MiB = await dispatch("/hash/digest", {
			method: "POST",
			headers: { "Content-Type": "text/plain" },
			body: "a".repeat(1024 * 1024 + 1),
		})
		assert.equal(over1MiB.status, 413)
		assert.equal(over1MiB.headers.get("cache-control"), "no-store")
		const over1MiBJson = (await over1MiB.json()) as {
			error: string
			docs: string
			page: string
		}
		assert.equal(over1MiBJson.docs, "/hash/digest/help")
		assert.equal(over1MiBJson.page, "/hash/digest/page")

		const invalidUtf8 = await dispatch("/hash/digest", {
			method: "POST",
			headers: { "Content-Type": "text/plain" },
			body: new Uint8Array([0xff, 0xfe]),
		})
		assert.equal(invalidUtf8.status, 400)

		const noPrimary = await dispatch("/text/set", {
			method: "POST",
			headers: { "Content-Type": "text/plain" },
			body: "hello",
		})
		assert.equal(noPrimary.status, 415)
	})

	it("handles POST without Content-Type, unmatched methods, and OPTIONS", async () => {
		const emptyOk = await dispatch("/id/uuid", {
			method: "POST",
			search: "count=2",
		})
		assert.equal(emptyOk.status, 200)
		assert.equal((await emptyOk.text()).split("\n").length, 2)

		const emptyJsonOk = await dispatch("/id/uuid", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
		})
		assert.equal(emptyJsonOk.status, 200)

		const nonEmptyMissingCt = await dispatch("/hash/digest", {
			method: "POST",
			body: "hello",
		})
		assert.equal(nonEmptyMissingCt.status, 415)

		const unsupportedCt = await dispatch("/hash/digest", {
			method: "POST",
			headers: { "Content-Type": "application/xml" },
			body: "<x/>",
		})
		assert.equal(unsupportedCt.status, 415)

		const unmatchedMethod = await dispatch("/hash/digest", {
			method: "DELETE",
		})
		assert.equal(unmatchedMethod.status, 404)
		assert.equal(unmatchedMethod.headers.get("cache-control"), "no-store")
		const unmatchedJson = (await unmatchedMethod.json()) as {
			docs: string
		}
		assert.equal(unmatchedJson.docs, "/llms.txt")

		for (const optPath of ["/", "/hash/digest"]) {
			const opts = await dispatch(optPath, { method: "OPTIONS" })
			assert.equal(opts.status, 204)
			assert.equal(opts.headers.get("access-control-allow-origin"), "*")
		}
	})

	it("serves /<id>/help as Markdown and enforces 400 when required params are missing", async () => {
		const helpText = await dispatch("/hash/hmac/help", {
			headers: { Accept: "application/json" },
		})
		assert.equal(helpText.status, 200)
		assert.match(
			helpText.headers.get("content-type") ?? "",
			/^text\/plain; charset=utf-8$/i,
		)
		assert.equal(helpText.headers.get("cache-control"), null)
		const md = await helpText.text()
		assert.ok(md.includes("# /hash/hmac"))
		assert.ok(md.includes("algo"))
		assert.ok(md.includes("## Output"))

		const postHelp = await dispatch("/hash/hmac/help", { method: "POST" })
		assert.equal(postHelp.status, 404)
		assert.equal(postHelp.headers.get("cache-control"), "no-store")

		const unknownHelp = await dispatch("/hash/diges/help")
		assert.equal(unknownHelp.status, 404)
		assert.ok(
			((await unknownHelp.json()) as { hint: string }).hint.includes(
				"hash/digest",
			),
		)

		const queryHelpRes = await dispatch("/hash/digest", { search: "help" })
		assert.equal(queryHelpRes.status, 400)
		const err = (await queryHelpRes.json()) as {
			issues: Array<{ field: string }>
			docs: string
			page: string
		}
		assert.equal(err.issues[0].field, "input")
		assert.equal(err.docs, "/hash/digest/help")
		assert.equal(err.page, "/hash/digest/page")
	})

	it("serves discovery documents at root paths", async () => {
		const llms = await dispatch("/llms.txt")
		assert.equal(llms.status, 200)
		assert.match(
			llms.headers.get("content-type") ?? "",
			/^text\/plain; charset=utf-8$/i,
		)
		assert.equal(llms.headers.get("cache-control"), null)
		assert.ok((await llms.text()).includes("http://localhost:5173"))

		const llmsFull = await dispatch("/llms-full.txt")
		assert.equal(llmsFull.status, 200)
		assert.equal(llmsFull.headers.get("cache-control"), null)
		assert.ok((await llmsFull.text()).includes("# /url/to-regex"))

		const openapi = await dispatch("/openapi.json")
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
			assert.equal(postDoc.status, 404)
			assert.equal(postDoc.headers.get("cache-control"), "no-store")
		}
	})

	it("renders HTML pages for /, /<id>/page, HEAD, and 404 /<unknown>/page", async () => {
		const home = await dispatch("/")
		assert.equal(home.status, 200)
		assert.match(
			home.headers.get("content-type") ?? "",
			/^text\/html; charset=utf-8$/i,
		)
		assert.equal(home.headers.get("cache-control"), null)
		const homeHtml = await home.text()
		assert.ok(homeHtml.includes("<title>Useful Tools</title>"))
		assert.ok(homeHtml.includes('rel="stylesheet"'))
		assert.ok(homeHtml.includes('<script type="module"'))

		const openapi = await dispatch("/openapi.json")
		const spec = (await openapi.json()) as { paths: Record<string, unknown> }
		const toolPaths = Object.keys(spec.paths)
		assert.equal(toolPaths.length, 29)
		for (const path of toolPaths) {
			assert.ok(
				homeHtml.includes(`href="${path}/page"`),
				`Missing link on home page for ${path}`,
			)
		}

		for (const headPath of ["/", "/hash/digest/page"]) {
			const headRes = await dispatch(headPath, { method: "HEAD" })
			assert.equal(headRes.status, 200)
			assert.match(
				headRes.headers.get("content-type") ?? "",
				/^text\/html; charset=utf-8$/i,
			)
			assert.equal(await headRes.text(), "")
		}

		const toolPage = await dispatch("/text/set/page")
		assert.equal(toolPage.status, 200)
		assert.match(
			toolPage.headers.get("content-type") ?? "",
			/^text\/html; charset=utf-8$/i,
		)
		assert.equal(toolPage.headers.get("cache-control"), null)
		const toolHtml = await toolPage.text()
		assert.ok(toolHtml.includes("<title>集合运算 - Useful Tools</title>"))
		assert.ok(toolHtml.includes('action="/text/set"'))
		assert.ok(toolHtml.includes("data-tool-form"))
		assert.ok(toolHtml.includes("data-example="))
		assert.ok(toolHtml.includes("data-get-link"))
		assert.ok(toolHtml.includes("data-curl-code"))

		const joinPage = await dispatch("/text/join/page")
		assert.equal(joinPage.status, 200)
		const joinHtml = await joinPage.text()
		assert.ok(joinHtml.includes('data-preset-for="separator"'))
		assert.ok(joinHtml.includes('<textarea id="field-input" name="input"'))

		const notFoundPage = await dispatch("/hash/diges/page")
		assert.equal(notFoundPage.status, 404)
		assert.match(
			notFoundPage.headers.get("content-type") ?? "",
			/^text\/html; charset=utf-8$/i,
		)
		assert.equal(notFoundPage.headers.get("cache-control"), null)
		const nfHtml = await notFoundPage.text()
		assert.ok(nfHtml.includes("<title>页面未找到 - Useful Tools</title>"))
		assert.ok(nfHtml.includes('href="/hash/digest/page"'))
		assert.equal(nfHtml.includes("<script"), false)

		for (const postPath of ["/", "/text/set/page", "/hash/diges/page"]) {
			const res = await dispatch(postPath, { method: "POST" })
			assert.equal(res.status, 404)
			assert.equal(res.headers.get("cache-control"), "no-store")
		}

		const postUnknownPage = await dispatch("/hash/diges/page", {
			method: "POST",
		})
		assert.ok(
			((await postUnknownPage.json()) as { hint: string }).hint.includes(
				"hash/digest",
			),
		)

		const notFoundApi = await dispatch("/hash/diges")
		assert.equal(notFoundApi.status, 404)
		const body = (await notFoundApi.json()) as {
			hint: string
			docs: string
		}
		assert.ok(body.hint.includes("hash/digest"))
		assert.equal(body.docs, "/llms.txt")

		const unknownAsset = await dispatch("/assets/unknown")
		assert.equal(unknownAsset.status, 404)
	})
})
