import { Hono } from "hono"
import { bodyLimit } from "hono/body-limit"
import { cors } from "hono/cors"
import {
	define,
	findSimilarToolIds,
	groupTools,
	type ToolDefinition,
	type ToolGroupSection,
	ToolInputError,
} from "./define"
import {
	renderLlmsFullTxt,
	renderLlmsTxt,
	renderOpenApiSpec,
	renderToolHelpMarkdown,
} from "./docs"
import { executeTool } from "./http"
import { renderHomePage } from "./pages/HomePage"
import { renderNotFoundPage } from "./pages/NotFoundPage"
import { renderToolPage } from "./pages/ToolPage"

export { define, type ToolDefinition, ToolInputError }

const MAX_BODY_BYTES = 1024 * 1024 // 1 MiB

export interface ToolsApp {
	readonly tools: readonly ToolDefinition[]
	register(tool: ToolDefinition): void
	fetch: Hono["fetch"]
}

/**
 * Create the self-contained tools web application backed by Hono.
 */
export function createApp(): ToolsApp {
	const hono = new Hono()
	const registered: ToolDefinition[] = []
	let sorted: readonly ToolDefinition[] | undefined
	let grouped: readonly ToolGroupSection[] | undefined

	const getTools = (): readonly ToolDefinition[] => {
		if (!sorted) {
			sorted = [...registered].sort((a, b) => a.id.localeCompare(b.id))
		}
		return sorted
	}

	const getGroups = (): readonly ToolGroupSection[] => {
		if (!grouped) {
			grouped = groupTools(getTools())
		}
		return grouped
	}

	hono.use(
		"*",
		cors({
			origin: "*",
			allowMethods: ["GET", "POST", "OPTIONS"],
			allowHeaders: ["Content-Type", "Accept"],
		}),
	)

	hono.get("/", c =>
		c.html(renderHomePage(getGroups(), new URL(c.req.url).origin)),
	)
	hono.get("/llms.txt", c =>
		c.text(renderLlmsTxt(getTools(), new URL(c.req.url).origin)),
	)
	hono.get("/llms-full.txt", c =>
		c.text(renderLlmsFullTxt(getTools(), new URL(c.req.url).origin)),
	)
	hono.get("/openapi.json", c =>
		c.json(renderOpenApiSpec(getTools(), new URL(c.req.url).origin)),
	)

	hono.notFound(c => {
		const { pathname } = new URL(c.req.url)
		const isRead = c.req.method === "GET" || c.req.method === "HEAD"
		if (
			isRead &&
			pathname.endsWith("/page") &&
			pathname.length > "/page".length
		) {
			const id = pathname.slice(1, -"/page".length)
			return c.html(
				renderNotFoundPage(pathname, findSimilarToolIds(getTools(), id)),
				404,
			)
		}

		const id = pathname.slice(1).replace(/\/(page|help)$/, "")
		const similar = id ? findSimilarToolIds(getTools(), id) : []
		return c.json(
			{
				error: id ? `Unknown tool: ${id}` : "Not found",
				hint:
					similar.length > 0
						? `Did you mean: ${similar.join(", ")}?`
						: "See /llms.txt or / for available tools.",
				docs: "/llms.txt",
			},
			404,
			{ "Cache-Control": "no-store" },
		)
	})

	function register(tool: ToolDefinition): void {
		registered.push(tool)
		sorted = undefined
		grouped = undefined

		const limitBody = bodyLimit({
			maxSize: MAX_BODY_BYTES,
			onError: c =>
				c.json(
					{
						error: `Request body must be at most ${MAX_BODY_BYTES} UTF-8 bytes`,
						docs: `/${tool.id}/help`,
						page: `/${tool.id}/page`,
					},
					413,
					{ "Cache-Control": "no-store" },
				),
		})

		hono.get(`/${tool.id}/page`, c =>
			c.html(renderToolPage(getGroups(), tool, new URL(c.req.url).origin)),
		)
		hono.get(`/${tool.id}/help`, c =>
			c.text(renderToolHelpMarkdown(tool, new URL(c.req.url).origin)),
		)
		hono.on(["GET", "POST"], `/${tool.id}`, limitBody, c =>
			executeTool(c, tool),
		)
	}

	return {
		get tools() {
			return getTools()
		},
		register,
		fetch: hono.fetch.bind(hono),
	}
}
