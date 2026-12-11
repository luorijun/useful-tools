import type { JSX } from "@solidjs/web"
import { createMemo, createSignal, For, Show } from "solid-js"
import { filterToolGroups, type ToolGroupSummary } from "@/ui/page-data"

export function WorkbenchShell(props: {
	title: string
	activeId: string
	groups: ToolGroupSummary[]
	children: JSX.Element
}) {
	const [query, setQuery] = createSignal("")

	const filteredGroups = createMemo(() =>
		filterToolGroups(props.groups, query()),
	)

	return (
		<div class="w-screen h-screen flex bg-background text-foreground">
			<nav class="flex-none basis-64 border-r flex flex-col justify-between">
				<header class="flex-none basis-16 border-b flex items-center justify-center px-4">
					<a
						href="/"
						class="text-2xl font-bold tracking-tight hover:text-primary transition-colors"
					>
						USEFUL TOOLS
					</a>
				</header>

				<div class="flex-none p-3 pb-2 border-b space-y-2">
					<a
						href="/"
						class="flex-none h-9 px-2 text-sm flex items-center hover:bg-primary/10 transition-colors"
					>
						首页引导
					</a>
					<input
						type="search"
						value={query()}
						onInput={e => setQuery(e.currentTarget.value)}
						placeholder="筛选工具"
						class="w-full border bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary"
					/>
				</div>

				<div class="flex-auto overflow-auto flex flex-col p-3 gap-2">
					<Show
						when={filteredGroups().length > 0}
						fallback={
							<p class="px-2 py-4 text-xs text-muted-foreground">
								没有匹配的工具
							</p>
						}
					>
						<For each={filteredGroups()}>
							{group => (
								<div class="flex flex-col gap-0.5">
									<h4 class="px-2 pt-2 pb-0.5 text-foreground/60 text-xs font-medium">
										{group.label}
									</h4>
									<For each={group.items}>
										{item => (
											<a
												href={`/${item.id}/page`}
												class={{
													"flex-none h-9 px-2 text-sm flex items-center justify-between hover:bg-primary/10 transition-colors": true,
													"bg-primary/15 text-primary font-medium":
														props.activeId === item.id,
												}}
											>
												<span class="truncate">{item.title}</span>
											</a>
										)}
									</For>
								</div>
							)}
						</For>
					</Show>
				</div>

				<footer class="flex-none border-t p-3 flex flex-col gap-1 text-xs text-muted-foreground">
					<span class="px-2 pb-1 font-medium text-foreground/70">
						接口与文档
					</span>
					<a
						href="/llms.txt"
						class="px-2 py-1 hover:bg-primary/10 hover:text-foreground transition-colors"
					>
						LLM 索引 (/llms.txt)
					</a>
					<a
						href="/llms-full.txt"
						class="px-2 py-1 hover:bg-primary/10 hover:text-foreground transition-colors"
					>
						完整参考 (/llms-full.txt)
					</a>
					<a
						href="/openapi.json"
						class="px-2 py-1 hover:bg-primary/10 hover:text-foreground transition-colors"
					>
						OpenAPI 3.1 (/openapi.json)
					</a>
				</footer>
			</nav>

			<div class="flex-auto min-w-0 flex flex-col">
				<header class="flex-none basis-16 border-b flex px-6 items-center justify-between">
					<h2 class="text-xl font-medium">{props.title}</h2>
					<a
						href={`/${props.activeId}/help`}
						target="_blank"
						rel="noreferrer"
						class="text-xs border px-2.5 py-1 hover:border-primary hover:text-primary transition-colors"
					>
						/help
					</a>
				</header>
				<main class="flex-auto overflow-auto px-6 py-6 space-y-6">
					{props.children}
				</main>
			</div>
		</div>
	)
}
