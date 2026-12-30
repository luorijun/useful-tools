import assert from "node:assert/strict"
import { describe, it } from "node:test"
import * as z from "zod"
import app from "@/main"
import { version as pkgVersion } from "../package.json"

const ORIGIN = "https://tools.example.com"

const RESERVED_ROOT_SEGMENTS = new Set([
	"llms.txt",
	"llms-full.txt",
	"openapi.json",
	"favicon.ico",
	"assets",
])

function fetchDocs(path: string): Promise<Response> {
	return Promise.resolve(app.fetch(new Request(`${ORIGIN}${path}`)))
}

describe("tool registry integrity", () => {
	const tools = app.tools

	it("registers 29 tools sorted alphabetically with valid IDs, groups, and primaryInput", () => {
		assert.equal(tools.length, 29)
		const sortedIds = [...tools]
			.map(t => t.id)
			.sort((a, b) => a.localeCompare(b))
		assert.deepEqual(
			tools.map(t => t.id),
			sortedIds,
		)

		const groups = [...new Set(tools.map(t => t.group))].sort((a, b) =>
			a.localeCompare(b),
		)
		assert.deepEqual(groups, ["codec", "dev", "hash", "id", "text", "time"])

		const seenTools = new Set<string>()
		for (const tool of tools) {
			assert.ok(tool.group.trim().length > 0)
			assert.match(tool.id, /^[a-z0-9-]+(\/[a-z0-9-]+)*$/)
			assert.notEqual(tool.id, "page")
			assert.notEqual(tool.id, "help")
			assert.equal(
				tool.id.endsWith("/page"),
				false,
				`Tool id must not end with /page: ${tool.id}`,
			)
			assert.equal(
				tool.id.endsWith("/help"),
				false,
				`Tool id must not end with /help: ${tool.id}`,
			)
			const firstSegment = tool.id.split("/")[0]
			assert.equal(
				RESERVED_ROOT_SEGMENTS.has(firstSegment),
				false,
				`Tool id collides with reserved root path: ${tool.id}`,
			)
			assert.equal(
				seenTools.has(tool.id),
				false,
				`Duplicate tool id: ${tool.id}`,
			)
			seenTools.add(tool.id)
			assert.ok(tool.title.trim().length > 0)
			assert.ok(tool.summary.trim().length > 0)
			assert.ok(tool.examples.length > 0)
			if (tool.primaryInput) {
				assert.ok(
					tool.primaryInput in tool.input.shape,
					`${tool.id} primaryInput "${tool.primaryInput}" not found in schema`,
				)
			}
		}
	})

	it("validates every documented example input and output against tool Zod schemas", async () => {
		for (const tool of tools) {
			for (const example of tool.examples) {
				const parsedInput = tool.input.safeParse(example.params)
				assert.equal(
					parsedInput.success,
					true,
					`Example failed input schema for ${tool.id}: ${example.description}`,
				)
				if (!parsedInput.success) continue
				const result = await tool.execute(
					parsedInput.data as Record<string, unknown>,
				)
				const parsedOutput = tool.output.safeParse(result)
				assert.equal(
					parsedOutput.success,
					true,
					`Execution failed output schema for ${tool.id}: ${example.description}`,
				)
				if (tool.output instanceof z.ZodString) {
					assert.equal(typeof result, "string")
				}
				if (example.output !== undefined) {
					assert.deepEqual(
						result,
						example.output,
						`Example output mismatch for ${tool.id}: ${example.description}`,
					)
				}
			}
		}
	})
})

describe("generated documentation", () => {
	const tools = app.tools

	it("includes every tool in llms.txt, llms-full.txt, and /help with output schema sections", async () => {
		const [indexRes, fullRes] = await Promise.all([
			fetchDocs("/llms.txt"),
			fetchDocs("/llms-full.txt"),
		])
		assert.equal(indexRes.status, 200)
		assert.equal(fullRes.status, 200)

		const index = await indexRes.text()
		const full = await fullRes.text()
		assert.ok(index.includes(`${ORIGIN}/llms-full.txt`))
		assert.ok(index.includes(`${ORIGIN}/openapi.json`))
		assert.equal(index.includes("/api/"), false)
		assert.equal(index.includes("?help"), false)
		assert.ok(index.includes("/hash/digest/help"))
		assert.equal(full.includes("/api/"), false)

		for (const tool of tools) {
			assert.ok(
				index.includes(`/${tool.id}`),
				`Missing in llms.txt: ${tool.id}`,
			)
			assert.ok(
				index.includes(`/${tool.id}/page`),
				`Missing page link in llms.txt: ${tool.id}`,
			)
			assert.ok(
				full.includes(`# /${tool.id}`),
				`Missing in llms-full.txt: ${tool.id}`,
			)
			const helpRes = await fetchDocs(`/${tool.id}/help`)
			assert.equal(helpRes.status, 200)
			const helpMd = await helpRes.text()
			assert.ok(helpMd.includes(`# /${tool.id}`))
			assert.ok(helpMd.includes(`${ORIGIN}/${tool.id}/page`))
			assert.ok(helpMd.includes("## Output"))
		}

		const statsHelpRes = await fetchDocs("/text/stats/help")
		const statsHelp = await statsHelpRes.text()
		assert.ok(statsHelp.includes("| `chars` |"))
		assert.ok(statsHelp.includes("| `bytes` |"))
	})

	it("generates complete OpenAPI 3.1.0 spec with typed output schemas and field examples", async () => {
		const res = await fetchDocs("/openapi.json")
		assert.equal(res.status, 200)
		const spec = (await res.json()) as {
			openapi: string
			info: { version: string }
			servers: Array<{ url: string }>
			tags: Array<{ name: string; description: string }>
			paths: Record<
				string,
				{
					get: {
						parameters: Array<{
							name: string
							schema: { examples?: unknown[] }
						}>
						responses: Record<
							string,
							{ content: Record<string, { schema: Record<string, unknown> }> }
						>
					}
					post: {
						requestBody: { content: Record<string, unknown> }
						responses: Record<
							string,
							{ content: Record<string, { schema: Record<string, unknown> }> }
						>
					}
				}
			>
			components: { schemas: Record<string, unknown> }
		}

		assert.equal(spec.openapi, "3.1.0")
		assert.equal(spec.info.version, pkgVersion)
		assert.deepEqual(spec.servers, [{ url: ORIGIN }])
		assert.deepEqual(
			spec.tags.map(t => t.name),
			["codec", "dev", "hash", "id", "text", "time"],
		)
		assert.ok("ApiError" in spec.components.schemas)

		for (const tool of tools) {
			const pathItem = spec.paths[`/${tool.id}`]
			assert.ok(pathItem, `Missing OpenAPI path for ${tool.id}`)
			assert.ok(pathItem.get)
			assert.ok(pathItem.post)

			const expectedMime =
				tool.output instanceof z.ZodString ? "text/plain" : "application/json"
			assert.ok(expectedMime in pathItem.get.responses["200"].content)
			assert.ok(expectedMime in pathItem.post.responses["200"].content)
			assert.ok("application/json" in pathItem.post.requestBody.content)
			assert.ok(
				"application/x-www-form-urlencoded" in
					pathItem.post.requestBody.content,
			)
			if (tool.primaryInput) {
				assert.ok("text/plain" in pathItem.post.requestBody.content)
			} else {
				assert.equal("text/plain" in pathItem.post.requestBody.content, false)
			}
		}

		const paramExamples = (path: string, name: string) =>
			spec.paths[path].get.parameters.find(p => p.name === name)?.schema
				.examples
		assert.ok(Array.isArray(paramExamples("/time/convert", "from")))
		assert.ok(Array.isArray(paramExamples("/time/convert", "to")))
		assert.ok(Array.isArray(paramExamples("/time/convert", "tz")))
		assert.ok(Array.isArray(paramExamples("/time/now", "format")))
		assert.ok(Array.isArray(paramExamples("/time/now", "tz")))
		assert.ok(Array.isArray(paramExamples("/text/join", "separator")))
		assert.ok(Array.isArray(paramExamples("/text/join", "quote")))

		const statsSchema =
			spec.paths["/text/stats"].get.responses["200"].content["application/json"]
				.schema
		assert.equal(statsSchema.type, "object")
		const statsProps = statsSchema.properties as Record<string, unknown>
		assert.ok("chars" in statsProps)
		assert.ok("bytes" in statsProps)

		const diffSchema =
			spec.paths["/time/diff"].get.responses["200"].content["application/json"]
				.schema
		const diffProps = diffSchema.properties as Record<string, unknown>
		assert.ok("breakdown" in diffProps)

		const jwtSchema =
			spec.paths["/jwt/decode"].get.responses["200"].content["application/json"]
				.schema
		const jwtProps = jwtSchema.properties as Record<string, unknown>
		assert.ok("expired" in jwtProps)
	})
})
