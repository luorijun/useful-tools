import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { resolvePageRoute } from "@/page-route"
import {
	renderLlmsFullTxt,
	renderLlmsTxt,
	renderOpenApiSpec,
	renderToolHelpMarkdown,
} from "@/protocol/docs"
import { getTool, groupedTools, tools } from "@/tools/registry"
import { getToolInputJsonSchema } from "@/tools/schema"

const RESERVED_ROOT_SEGMENTS = new Set([
	"llms.txt",
	"llms-full.txt",
	"openapi.json",
	"favicon.ico",
	"__solid",
	"assets",
])

describe("tool registry integrity", () => {
	it("registers 32 tools with unique valid root paths and titles", () => {
		assert.equal(tools.length, 32)
		const seen = new Set<string>()
		for (const tool of tools) {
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
			assert.equal(seen.has(tool.id), false, `Duplicate tool id: ${tool.id}`)
			seen.add(tool.id)
			assert.equal(getTool(tool.id), tool)
			assert.ok(tool.title.trim().length > 0)
			assert.ok(tool.summary.trim().length > 0)
			assert.ok(tool.examples.length > 0)
		}

		assert.equal(groupedTools.length, 6)
		const groupedCount = groupedTools.reduce(
			(sum, g) => sum + g.items.length,
			0,
		)
		assert.equal(groupedCount, tools.length)
	})

	it("generates valid JSON Schema (including meta examples) and matches primaryInput", () => {
		for (const tool of tools) {
			const schema = getToolInputJsonSchema(tool)
			assert.equal(schema.type, "object")
			assert.equal(typeof schema.properties, "object")
			if (tool.primaryInput) {
				assert.ok(
					tool.primaryInput in schema.properties,
					`${tool.id} primaryInput "${tool.primaryInput}" not found in schema`,
				)
			}
		}

		const timeConvert = getTool("time/convert")
		assert.ok(timeConvert)
		const timeSchema = getToolInputJsonSchema(timeConvert)
		assert.ok(Array.isArray(timeSchema.properties.from.examples))
		assert.ok(Array.isArray(timeSchema.properties.to.examples))
		assert.ok(Array.isArray(timeSchema.properties.tz.examples))

		const timeNow = getTool("time/now")
		assert.ok(timeNow)
		const nowSchema = getToolInputJsonSchema(timeNow)
		assert.ok(Array.isArray(nowSchema.properties.format.examples))
		assert.ok(Array.isArray(nowSchema.properties.tz.examples))

		const textJoin = getTool("text/join")
		assert.ok(textJoin)
		const joinSchema = getToolInputJsonSchema(textJoin)
		assert.ok(Array.isArray(joinSchema.properties.separator.examples))
		assert.ok(Array.isArray(joinSchema.properties.quote.examples))
	})

	it("projects every tool schema into UI ToolFieldSpec[] for /<id>/page", () => {
		for (const tool of tools) {
			const schema = getToolInputJsonSchema(tool)
			const resolved = resolvePageRoute(`/${tool.id}/page`, "http://localhost")
			assert.ok(resolved)
			assert.equal(resolved.status, 200)
			assert.equal(resolved.data.kind, "tool")
			if (resolved.data.kind !== "tool") continue
			assert.deepEqual(
				resolved.data.meta.fields.map(field => field.name),
				Object.keys(schema.properties),
			)
		}

		const textCasePage = resolvePageRoute("/text/case/page", "http://localhost")
		assert.ok(textCasePage && textCasePage.data.kind === "tool")
		const toField = textCasePage.data.meta.fields.find(f => f.name === "to")
		assert.ok(toField)
		assert.equal(toField.kind, "enum")
		if (toField.kind === "enum") {
			assert.equal(toField.default, "camel")
		}
	})

	it("validates and executes every documented example", async () => {
		for (const tool of tools) {
			for (const example of tool.examples) {
				const parsed = tool.inputSchema.safeParse(example.params)
				assert.equal(
					parsed.success,
					true,
					`Example failed schema for ${tool.id}: ${example.description}`,
				)
				if (!parsed.success) continue
				const result = await tool.execute(
					parsed.data as Record<string, unknown>,
				)
				if (tool.outputType === "text") {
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
	const origin = "https://tools.example.com"

	it("includes every tool in llms.txt and llms-full.txt without /api prefix", () => {
		const index = renderLlmsTxt(origin)
		const full = renderLlmsFullTxt(origin)
		assert.ok(index.includes(`${origin}/llms-full.txt`))
		assert.ok(index.includes(`${origin}/openapi.json`))
		assert.equal(index.includes("/api/"), false)
		assert.equal(index.includes("?help"), false)
		assert.ok(index.includes("/hash/bcrypt/help"))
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
			const helpMd = renderToolHelpMarkdown(tool, origin)
			assert.ok(helpMd.includes(`# /${tool.id}`))
			assert.ok(helpMd.includes(`${origin}/${tool.id}/page`))
		}
	})

	it("generates complete OpenAPI 3.1.0 schema at root paths", () => {
		const spec = renderOpenApiSpec(origin) as {
			openapi: string
			servers: Array<{ url: string }>
			paths: Record<
				string,
				{
					get: {
						responses: Record<string, { content: Record<string, unknown> }>
					}
					post: {
						requestBody: { content: Record<string, unknown> }
						responses: Record<string, { content: Record<string, unknown> }>
					}
				}
			>
			components: { schemas: Record<string, unknown> }
		}

		assert.equal(spec.openapi, "3.1.0")
		assert.deepEqual(spec.servers, [{ url: origin }])
		assert.ok("ApiError" in spec.components.schemas)

		for (const tool of tools) {
			const pathItem = spec.paths[`/${tool.id}`]
			assert.ok(pathItem, `Missing OpenAPI path for ${tool.id}`)
			assert.ok(pathItem.get)
			assert.ok(pathItem.post)

			const expectedMime =
				tool.outputType === "text" ? "text/plain" : "application/json"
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
	})
})
