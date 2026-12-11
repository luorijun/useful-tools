import Link from "next/link"
import { catalogItems, groupCatalogItems } from "@/lib/catalog"
import { tools } from "@/tools/registry"

export default function Home() {
	const groups = groupCatalogItems()

	return (
		<div className="min-h-screen bg-background text-foreground">
			<header className="border-b">
				<div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
					<span className="text-xl font-bold tracking-tight">USEFUL TOOLS</span>
					<nav className="flex items-center gap-5 text-sm">
						<a href="/api" className="hover:text-primary transition-colors">
							API 目录
						</a>
						<a
							href="/llms.txt"
							className="hover:text-primary transition-colors"
						>
							llms.txt
						</a>
						<a
							href="/api/openapi.json"
							className="hover:text-primary transition-colors"
						>
							OpenAPI
						</a>
						<Link
							href="/page"
							className="border px-3 py-1.5 hover:border-primary hover:text-primary transition-colors"
						>
							进入 Web 工具
						</Link>
					</nav>
				</div>
			</header>

			<main className="max-w-5xl mx-auto px-6 py-10 space-y-12">
				{/* 整体定位与双入口 */}
				<section className="space-y-6">
					<div className="space-y-3">
						<h1 className="text-3xl font-bold tracking-tight">
							面向程序调用与日常使用的无状态工具集
						</h1>
						<p className="text-muted-foreground max-w-3xl leading-relaxed">
							同一套工具统一映射到 /api 与 /page。程序和 LLM 可通过一致的 GET /
							POST 协议直接调用全部工具并按需读取引导文档，人类用户也可使用同名
							/page 交互页面。
						</p>
					</div>

					<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
						<div className="border p-5 flex flex-col justify-between gap-4 bg-card">
							<div className="space-y-2">
								<div className="flex items-center justify-between">
									<h2 className="text-lg font-semibold">工具 API</h2>
									<code className="text-xs px-2 py-0.5 bg-muted">
										/api/* · {tools.length} 个接口
									</code>
								</div>
								<p className="text-sm text-muted-foreground leading-relaxed">
									所有工具同时支持 GET 查询与 POST 请求，提供 llms.txt、OpenAPI
									3.1 规范及单接口 ?help 自述文档
								</p>
							</div>
							<div className="flex flex-wrap gap-2 text-sm">
								<a
									href="/api"
									className="border border-primary bg-primary text-primary-foreground px-3 py-1.5 hover:opacity-90 transition-opacity"
								>
									浏览 /api
								</a>
								<a
									href="/llms.txt"
									className="border px-3 py-1.5 hover:border-primary hover:text-primary transition-colors"
								>
									/llms.txt
								</a>
								<a
									href="/llms-full.txt"
									className="border px-3 py-1.5 hover:border-primary hover:text-primary transition-colors"
								>
									/llms-full.txt
								</a>
								<a
									href="/api/openapi.json"
									className="border px-3 py-1.5 hover:border-primary hover:text-primary transition-colors"
								>
									/api/openapi.json
								</a>
							</div>
						</div>

						<div className="border p-5 flex flex-col justify-between gap-4 bg-card">
							<div className="space-y-2">
								<div className="flex items-center justify-between">
									<h2 className="text-lg font-semibold">Web 工具页</h2>
									<code className="text-xs px-2 py-0.5 bg-muted">
										/page/* · {catalogItems.length} 个页面
									</code>
								</div>
								<p className="text-sm text-muted-foreground leading-relaxed">
									全部接口均有对应的交互页面，另有浏览器本地图像渲染工具
								</p>
							</div>
							<div className="flex flex-wrap gap-2 text-sm">
								<Link
									href="/page"
									className="border px-3 py-1.5 hover:border-primary hover:text-primary transition-colors"
								>
									打开 /page 工作台
								</Link>
							</div>
						</div>
					</div>
				</section>

				{/* API 调用约定速览 */}
				<section className="space-y-4">
					<h2 className="text-xl font-semibold">API 调用约定</h2>

					<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
						<div className="border p-3 space-y-1">
							<code className="font-semibold">GET ?param=...</code>
							<p className="text-muted-foreground">
								直接通过 URL 查询参数快速调试与人工获取结果
							</p>
						</div>
						<div className="border p-3 space-y-1">
							<code className="font-semibold">POST JSON / Form</code>
							<p className="text-muted-foreground">
								支持 application/json 与表单编码，请求体优先覆盖查询参数
							</p>
						</div>
						<div className="border p-3 space-y-1">
							<code className="font-semibold">POST text/plain</code>
							<p className="text-muted-foreground">
								支持主输入的接口可直接发送原始 UTF-8 文本正文，选项走查询参数
							</p>
						</div>
						<div className="border p-3 space-y-1">
							<code className="font-semibold">响应与自述 (?help)</code>
							<p className="text-muted-foreground">
								200 返回纯文本或 JSON，4xx/5xx 统一返回 JSON，任意接口加 ?help
								查看说明
							</p>
						</div>
					</div>

					<pre className="border bg-muted/30 p-4 text-xs overflow-x-auto leading-relaxed">
						<code>{`# 1. GET 快速调用
curl -sS "http://localhost:3000/api/hash/digest?input=hello&algo=sha256"

# 2. POST JSON（推荐用于敏感内容或多行参数）
curl -sS -X POST "http://localhost:3000/api/hash/bcrypt" \\
  -H "Content-Type: application/json" \\
  -d '{"input":"secret","rounds":10}'

# 3. POST text/plain（管道输入，选项通过查询参数传递）
printf %s "secret" | curl -sS -X POST "http://localhost:3000/api/hash/bcrypt?rounds=10" \\
  -H "Content-Type: text/plain" --data-binary @-

# 4. 查看单接口参数文档（加 Accept: application/json 可获取 JSON Schema）
curl -sS "http://localhost:3000/api/hash/bcrypt?help"`}</code>
					</pre>
				</section>

				{/* 统一工具目录 */}
				<section className="space-y-4">
					<div className="flex items-baseline justify-between gap-4">
						<h2 className="text-xl font-semibold">统一工具目录</h2>
						<a
							href="/llms-full.txt"
							className="text-sm text-muted-foreground hover:text-primary transition-colors"
						>
							查看完整参数文档 (/llms-full.txt)
						</a>
					</div>

					<div className="space-y-6">
						{groups.map(group => (
							<div key={group.group} className="space-y-2">
								<h3 className="text-sm font-medium text-muted-foreground">
									{group.label} ({group.group})
								</h3>
								<div className="border divide-y">
									{group.items.map(item => (
										<div
											key={item.id}
											className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-sm"
										>
											<div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0">
												<span className="font-medium">{item.title}</span>
												<code className="text-xs text-muted-foreground">
													{item.id}
												</code>
												<span className="text-muted-foreground">
													{item.summary}
												</span>
											</div>
											<div className="flex items-center gap-2 text-xs shrink-0">
												<Link
													href={item.pagePath}
													className="border px-2 py-0.5 hover:border-primary hover:text-primary transition-colors"
												>
													打开页面
												</Link>
												{item.helpPath && item.outputType ? (
													<>
														<span className="border px-1.5 py-0.5 bg-muted/50">
															{item.outputType}
														</span>
														{item.primaryInput && (
															<span className="border px-1.5 py-0.5 bg-muted/50">
																text/plain
															</span>
														)}
														<a
															href={item.helpPath}
															className="border px-2 py-0.5 hover:border-primary hover:text-primary transition-colors"
														>
															API 文档
														</a>
													</>
												) : (
													<span className="border px-1.5 py-0.5 bg-muted/50 text-muted-foreground">
														仅页面
													</span>
												)}
											</div>
										</div>
									))}
								</div>
							</div>
						))}
					</div>
				</section>
			</main>
		</div>
	)
}
