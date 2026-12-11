import assert from "node:assert/strict"
import { existsSync, readdirSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { describe, it } from "node:test"
import { generateStaticParams } from "@/app/page/[...path]/page"
import { renderLlmsTxt } from "@/lib/api/docs"
import {
	CATALOG_GROUP_ORDER,
	catalogItems,
	getCatalogItem,
	getGenericToolIds,
	groupCatalogItems,
} from "@/lib/catalog"
import { tools } from "@/tools/registry"

const SRC_DIR = resolve(process.cwd(), "src")
const APP_DIR = join(SRC_DIR, "app")
const PAGES_ROOT_DIR = join(APP_DIR, "page")

function collectCustomPageRoutes(dir: string): string[] {
	const routes: string[] = []
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const fullPath = join(dir, entry.name)
		if (entry.isDirectory()) {
			if (entry.name === "[...path]") continue
			routes.push(...collectCustomPageRoutes(fullPath))
		} else if (entry.isFile() && entry.name === "page.tsx") {
			const relDir = relative(PAGES_ROOT_DIR, dir)
			if (relDir !== "") {
				routes.push(`/page/${relDir.replace(/\\/g, "/")}`)
			}
		}
	}
	return routes
}

describe("unified tool and page catalog", () => {
	it("registers 33 unique items across 7 groups with 1:1 API parity", () => {
		assert.equal(catalogItems.length, 33)
		const groups = groupCatalogItems()
		assert.equal(groups.length, CATALOG_GROUP_ORDER.length)

		const seenIds = new Set<string>()
		const seenPages = new Set<string>()
		for (const item of catalogItems) {
			assert.equal(seenIds.has(item.id), false, `Duplicate id: ${item.id}`)
			assert.equal(
				seenPages.has(item.pagePath),
				false,
				`Duplicate pagePath: ${item.pagePath}`,
			)
			seenIds.add(item.id)
			seenPages.add(item.pagePath)
			assert.equal(item.pagePath, `/page/${item.id}`)
			assert.equal(getCatalogItem(item.id), item)
			assert.ok(item.title.trim().length > 0)
			assert.ok(item.summary.trim().length > 0)
		}

		for (const tool of tools) {
			const entry = getCatalogItem(tool.id)
			assert.ok(entry, `Missing catalog entry for API tool: ${tool.id}`)
			assert.equal(entry.apiPath, `/api/${tool.id}`)
			assert.equal(entry.helpPath, `/api/${tool.id}?help`)
			assert.equal(entry.pagePath, `/page/${tool.id}`)
		}
	})

	it("matches custom page files and generic static params cleanly", () => {
		const customItems = catalogItems.filter(item => item.customPage)
		const customRoutes = new Set(customItems.map(item => item.pagePath))
		assert.deepEqual(
			customRoutes,
			new Set([
				"/page/time/convert",
				"/page/text/set",
				"/page/text/join",
				"/page/image/character",
			]),
		)

		for (const item of customItems) {
			const expectedFile = join(APP_DIR, item.pagePath.slice(1), "page.tsx")
			assert.equal(
				existsSync(expectedFile),
				true,
				`Missing custom page file: ${expectedFile}`,
			)
		}

		const discoveredCustomRoutes = new Set(
			collectCustomPageRoutes(PAGES_ROOT_DIR),
		)
		assert.deepEqual(discoveredCustomRoutes, customRoutes)

		const genericIds = getGenericToolIds()
		assert.equal(genericIds.length, 29)
		const staticParams = generateStaticParams()
		const generatedIds = staticParams.map(entry => entry.path.join("/"))
		assert.deepEqual(new Set(generatedIds), new Set(genericIds))
		for (const id of generatedIds) {
			assert.equal(
				customRoutes.has(`/page/${id}`),
				false,
				`Overlap between generic and custom routes: ${id}`,
			)
		}
	})

	it("removes deprecated pages registry and obsolete routes", () => {
		const obsoletePaths = [
			join(SRC_DIR, "lib/pages.ts"),
			join(PAGES_ROOT_DIR, "time/format-convert"),
			join(PAGES_ROOT_DIR, "text/collect"),
			join(PAGES_ROOT_DIR, "converter"),
			join(PAGES_ROOT_DIR, "codec"),
		]
		for (const obsoletePath of obsoletePaths) {
			assert.equal(
				existsSync(obsoletePath),
				false,
				`Obsolete path still exists: ${obsoletePath}`,
			)
		}
	})

	it("keeps Web UI entry linked in llms.txt", () => {
		const content = renderLlmsTxt("https://tools.example.com")
		assert.ok(content.includes("https://tools.example.com/page"))
	})
})
