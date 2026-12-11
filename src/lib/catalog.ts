import { tools } from "@/tools/registry"
import type { ToolGroup } from "@/tools/types"

export type CatalogGroupId = ToolGroup | "image"

export const CATALOG_GROUP_ORDER: readonly CatalogGroupId[] = [
	"hash",
	"codec",
	"id",
	"time",
	"text",
	"dev",
	"image",
]

export const CATALOG_GROUP_LABELS: Record<CatalogGroupId, string> = {
	hash: "哈希与签名",
	codec: "编码转换",
	id: "标识与随机",
	time: "时间",
	text: "文本处理",
	dev: "开发工具",
	image: "图像",
}

export const CUSTOM_API_PAGE_IDS: ReadonlySet<string> = new Set([
	"time/convert",
	"text/set",
	"text/join",
])

const TOOL_TITLES: Record<string, string> = {
	"hash/bcrypt": "Bcrypt 哈希",
	"hash/bcrypt/verify": "Bcrypt 校验",
	"hash/digest": "摘要哈希",
	"hash/hmac": "HMAC 签名",
	"codec/base64/encode": "Base64 编码",
	"codec/base64/decode": "Base64 解码",
	"codec/base32/encode": "Base32 编码",
	"codec/base32/decode": "Base32 解码",
	"codec/base58/encode": "Base58 编码",
	"codec/base58/decode": "Base58 解码",
	"codec/base62/encode": "Base62 编码",
	"codec/base62/decode": "Base62 解码",
	"codec/url/encode": "URL 编码",
	"codec/url/decode": "URL 解码",
	"codec/html/encode": "HTML 编码",
	"codec/html/decode": "HTML 解码",
	"codec/hex/encode": "Hex 编码",
	"codec/hex/decode": "Hex 解码",
	"id/uuid": "UUID 生成",
	"id/random": "随机字符串",
	"time/now": "当前时间",
	"time/convert": "时间格式转换",
	"time/diff": "时间差计算",
	"text/set": "集合运算",
	"text/join": "文本合并",
	"text/case": "命名风格转换",
	"text/stats": "文本统计",
	"json/format": "JSON 格式化",
	"jwt/decode": "JWT 解析",
	"url/parse": "URL 解析",
	"url/to-regex": "URL 转正则",
	"regex/match": "正则匹配",
}

export interface CatalogItem {
	id: string
	group: CatalogGroupId
	title: string
	summary: string
	pagePath: string
	apiPath: string | null
	helpPath: string | null
	outputType: "text" | "json" | null
	primaryInput: string | null
	customPage: boolean
}

export interface CatalogGroup {
	group: CatalogGroupId
	label: string
	items: CatalogItem[]
}

const BROWSER_ONLY_ITEMS: readonly CatalogItem[] = [
	{
		id: "image/character",
		group: "image",
		title: "字符转图像",
		summary: "将字符或 Emoji 渲染并导出为 PNG 图像",
		pagePath: "/page/image/character",
		apiPath: null,
		helpPath: null,
		outputType: null,
		primaryInput: null,
		customPage: true,
	},
]

export const catalogItems: readonly CatalogItem[] = [
	...tools.map(tool => ({
		id: tool.id,
		group: tool.group,
		title: TOOL_TITLES[tool.id] ?? tool.id,
		summary: tool.summary,
		pagePath: `/page/${tool.id}`,
		apiPath: `/api/${tool.id}`,
		helpPath: `/api/${tool.id}?help`,
		outputType: tool.outputType,
		primaryInput: tool.primaryInput ?? null,
		customPage: CUSTOM_API_PAGE_IDS.has(tool.id),
	})),
	...BROWSER_ONLY_ITEMS,
]

const catalogMap = new Map<string, CatalogItem>(
	catalogItems.map(item => [item.id, item]),
)

export function getCatalogItem(id: string): CatalogItem | undefined {
	return catalogMap.get(id)
}

export function groupCatalogItems(): CatalogGroup[] {
	const buckets = new Map<CatalogGroupId, CatalogItem[]>()
	for (const group of CATALOG_GROUP_ORDER) {
		buckets.set(group, [])
	}
	for (const item of catalogItems) {
		buckets.get(item.group)?.push(item)
	}
	return CATALOG_GROUP_ORDER.map(group => ({
		group,
		label: CATALOG_GROUP_LABELS[group],
		items: buckets.get(group) ?? [],
	})).filter(entry => entry.items.length > 0)
}

export function getGenericToolIds(): string[] {
	return tools
		.filter(tool => !CUSTOM_API_PAGE_IDS.has(tool.id))
		.map(tool => tool.id)
}
