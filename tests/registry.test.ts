import assert from "node:assert/strict"
import { describe, it } from "node:test"
import {
	renderApiCatalogJson,
	renderApiCatalogMarkdown,
	renderLlmsFullTxt,
	renderLlmsTxt,
	renderOpenApiSpec,
	renderToolHelpJson,
	renderToolHelpMarkdown,
} from "@/lib/api/docs"
import { getToolInputJsonSchema } from "@/lib/api/parse"
import { getTool, tools } from "@/tools/registry"

describe("tool registry integrity", () => {
	it("registers 32 tools with unique valid IDs", () => {
		assert.equal(tools.length, 32)
		const seen = new Set<string>()
		for (const tool of tools) {
			assert.match(tool.id, /^[a-z0-9-]+(\/[a-z0-9-]+)*$/)
			assert.equal(seen.has(tool.id), false, `Duplicate tool id: ${tool.id}`)
			seen.add(tool.id)
			assert.equal(getTool(tool.id), tool)
			assert.ok(tool.summary.trim().length > 0)
			assert.ok(tool.examples.length > 0)
		}
	})

	it("generates valid JSON Schema and matches primaryInput for every tool", () => {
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

	it("includes every tool in llms.txt and llms-full.txt", () => {
		const index = renderLlmsTxt(origin)
		const full = renderLlmsFullTxt(origin)
		assert.ok(index.includes(`${origin}/llms-full.txt`))
		assert.ok(index.includes(`${origin}/api/openapi.json`))
		for (const tool of tools) {
			assert.ok(
				index.includes(`/api/${tool.id}`),
				`Missing in llms.txt: ${tool.id}`,
			)
			assert.ok(
				full.includes(`# /api/${tool.id}`),
				`Missing in llms-full.txt: ${tool.id}`,
			)
			const helpMd = renderToolHelpMarkdown(tool, origin)
			assert.ok(helpMd.includes(`# /api/${tool.id}`))
			const helpJson = renderToolHelpJson(tool, origin)
			assert.equal(helpJson.id, tool.id)
		}
	})

	it("generates complete catalog and OpenAPI 3.1.0 schema", () => {
		const mdCatalog = renderApiCatalogMarkdown(origin)
		const jsonCatalog = renderApiCatalogJson(origin) as {
			tools: Array<{ id: string }>
		}
		assert.ok(mdCatalog.includes("Useful Tools API"))
		assert.equal(jsonCatalog.tools.length, tools.length)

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
			const pathItem = spec.paths[`/api/${tool.id}`]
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
