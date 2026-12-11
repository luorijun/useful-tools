import { notFound } from "next/navigation"
import {
	ToolWorkbench,
	type ToolWorkbenchMeta,
} from "@/components/ToolWorkbench"
import { getToolInputJsonSchema } from "@/lib/api/parse"
import {
	CUSTOM_API_PAGE_IDS,
	getCatalogItem,
	getGenericToolIds,
} from "@/lib/catalog"
import { getTool } from "@/tools/registry"

export function generateStaticParams() {
	return getGenericToolIds().map(id => ({ path: id.split("/") }))
}

function findSibling(id: string): ToolWorkbenchMeta["sibling"] | undefined {
	if (id.endsWith("/encode")) {
		const target = `${id.slice(0, -"/encode".length)}/decode`
		if (getTool(target)) return { label: "切换解码", href: `/page/${target}` }
	} else if (id.endsWith("/decode")) {
		const target = `${id.slice(0, -"/decode".length)}/encode`
		if (getTool(target)) return { label: "切换编码", href: `/page/${target}` }
	} else if (id === "hash/bcrypt") {
		return { label: "切换校验", href: "/page/hash/bcrypt/verify" }
	} else if (id === "hash/bcrypt/verify") {
		return { label: "切换生成", href: "/page/hash/bcrypt" }
	}
	return undefined
}

export default async function GenericToolPage(context: {
	params: Promise<{ path: string[] }>
}) {
	const { path } = await context.params
	const id = path.join("/")
	const tool = getTool(id)

	if (!tool || CUSTOM_API_PAGE_IDS.has(id)) {
		notFound()
	}

	const catalogItem = getCatalogItem(id)
	const meta: ToolWorkbenchMeta = {
		id: tool.id,
		title: catalogItem?.title ?? tool.id,
		summary: tool.summary,
		notes: tool.notes,
		outputType: tool.outputType,
		primaryInput: tool.primaryInput,
		maxBodyBytes: tool.maxBodyBytes,
		schema: getToolInputJsonSchema(tool),
		examples: tool.examples,
		sibling: findSibling(tool.id),
	}

	return <ToolWorkbench meta={meta} />
}
