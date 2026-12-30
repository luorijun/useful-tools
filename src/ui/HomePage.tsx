import { createMemo, createSignal, For, Show } from "solid-js"
import { filterToolGroups, type ToolGroupSummary } from "@/ui/page-data"

export function HomePage(props: {
	groups: ToolGroupSummary[]
	origin: string
}) {
	const [query, setQuery] = createSignal("")

	const totalCount = props.groups.reduce((sum, g) => sum + g.items.length, 0)

	const filteredGroups = createMemo(() =>
		filterToolGroups(props.groups, query()),
	)

	return (
		<div class="min-h-screen bg-background text-foreground">
			<header class="border-b">
				<div class="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
					<span class="text-xl font-bold tracking-tight">USEFUL TOOLS</span>
					<nav class="flex items-center gap-5 text-sm">
						<a href="/llms.txt" class="hover:text-primary transition-colors">
							llms.txt
						</a>
						<a
							href="/llms-full.txt"
							class="hover:text-primary transition-colors"
						>
							llms-full.txt
						</a>
						<a
							href="/openapi.json"
							class="hover:text-primary transition-colors"
						>
							OpenAPI
						</a>
					</nav>
				</div>
			</header>

			<main class="max-w-5xl mx-auto px-6 py-10 space-y-12">
				{/* 整体定位与发现入口 */}
				<section class="space-y-6">
					<div class="space-y-3">
						<h1 class="text-3xl font-bold tracking-tight">
							面向程序调用与日常使用的无状态工具集
						</h1>
						<p class="text-muted-foreground max-w-3xl leading-relaxed">
							每个工具以 /&#123;id&#125; 作为主接口，同时支持 GET 与 POST
							调用；在路径后追加 /help 可查看文档，追加 /page
							即可进入对应的交互页面。
						</p>
					</div>

					<div class="flex flex-wrap items-center gap-2 text-sm">
						<a
							href="/llms.txt"
							class="border border-primary bg-primary text-primary-foreground px-3 py-1.5 hover:opacity-90 transition-opacity"
						>
							/llms.txt
						</a>
						<a
							href="/llms-full.txt"
							class="border px-3 py-1.5 hover:border-primary hover:text-primary transition-colors"
						>
							/llms-full.txt
						</a>
						<a
							href="/openapi.json"
							class="border px-3 py-1.5 hover:border-primary hover:text-primary transition-colors"
						>
							/openapi.json
						</a>
						<span class="text-xs text-muted-foreground ml-1">
							共 {totalCount} 项工具
						</span>
					</div>
				</section>

				{/* API 调用约定速览 */}
				<section class="space-y-4">
					<h2 class="text-xl font-semibold">调用约定</h2>

					<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
						<div class="border p-3 space-y-1">
							<code class="font-semibold">GET ?param=...</code>
							<p class="text-muted-foreground">
								直接通过 URL 查询参数快速调试与人工获取结果
							</p>
						</div>
						<div class="border p-3 space-y-1">
							<code class="font-semibold">POST JSON / Form</code>
							<p class="text-muted-foreground">
								支持 application/json 与表单编码，请求体优先覆盖查询参数
							</p>
						</div>
						<div class="border p-3 space-y-1">
							<code class="font-semibold">POST text/plain</code>
							<p class="text-muted-foreground">
								支持主输入的接口可直接发送原始 UTF-8 文本正文，选项走查询参数
							</p>
						</div>
						<div class="border p-3 space-y-1">
							<code class="font-semibold">文档与页面 (/help · /page)</code>
							<p class="text-muted-foreground">
								200 返回纯文本或 JSON，4xx/5xx 统一返回 JSON，后接 /help
								查看文档或 /page 打开交互页
							</p>
						</div>
					</div>

					<pre class="border bg-muted/30 p-4 text-xs overflow-x-auto leading-relaxed">
						<code>{`# 1. GET 快速调用
curl -sS "${props.origin}/hash/digest?input=hello&algo=sha256"

# 2. POST JSON（推荐用于敏感内容或多行参数）
curl -sS -X POST "${props.origin}/hash/hmac" \\
  -H "Content-Type: application/json" \\
  -d '{"input":"hello","key":"secret","algo":"sha256"}'

# 3. POST text/plain（管道输入，选项通过查询参数传递）
printf %s "hello" | curl -sS -X POST "${props.origin}/hash/digest?algo=sha256" \\
  -H "Content-Type: text/plain" --data-binary @-

# 4. 查看单接口文档，或访问 /hash/digest/page 使用交互界面
curl -sS "${props.origin}/hash/digest/help"`}</code>
					</pre>
				</section>

				{/* 统一工具目录 */}
				<section class="space-y-4">
					<div class="flex flex-wrap items-center justify-between gap-4">
						<h2 class="text-xl font-semibold">工具目录</h2>
						<input
							type="search"
							value={query()}
							onInput={e => setQuery(e.currentTarget.value)}
							placeholder="筛选工具名称、路径或说明"
							class="w-full sm:w-64 border bg-background px-3 py-1.5 text-sm outline-none focus:border-primary"
						/>
					</div>

					<Show
						when={filteredGroups().length > 0}
						fallback={
							<p class="border p-6 text-sm text-muted-foreground">
								没有匹配的工具
							</p>
						}
					>
						<div class="space-y-6">
							<For each={filteredGroups()}>
								{group => (
									<div class="space-y-2">
										<h3 class="text-sm font-medium text-muted-foreground">
											{group.label} ({group.group})
										</h3>
										<div class="border divide-y">
											<For each={group.items}>
												{item => (
													<div class="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-sm">
														<div class="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0">
															<span class="font-medium">{item.title}</span>
															<code class="text-xs text-muted-foreground">
																/{item.id}
															</code>
															<span class="text-muted-foreground">
																{item.summary}
															</span>
														</div>
														<div class="flex items-center gap-2 text-xs shrink-0">
															<span class="border px-1.5 py-0.5 bg-muted/50">
																{item.outputType}
															</span>
															<Show when={item.acceptsPlainText}>
																<span class="border px-1.5 py-0.5 bg-muted/50">
																	text/plain
																</span>
															</Show>
															<a
																href={`/${item.id}/page`}
																class="border px-2 py-0.5 hover:border-primary hover:text-primary transition-colors"
															>
																打开页面
															</a>
															<a
																href={`/${item.id}/help`}
																class="border px-2 py-0.5 hover:border-primary hover:text-primary transition-colors"
															>
																API 文档
															</a>
														</div>
													</div>
												)}
											</For>
										</div>
									</div>
								)}
							</For>
						</div>
					</Show>
				</section>
			</main>
		</div>
	)
}
