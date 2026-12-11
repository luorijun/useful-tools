import { For, Show } from "solid-js"

export function NotFoundPage(props: { path: string; similar: string[] }) {
	return (
		<div class="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
			<div class="max-w-md w-full border p-6 space-y-4 bg-card">
				<div class="space-y-1">
					<span class="text-xs text-muted-foreground">404</span>
					<h1 class="text-xl font-semibold">页面未找到</h1>
					<p class="text-sm text-muted-foreground">
						未找到路径 <code>{props.path}</code> 对应的工具页面
					</p>
				</div>

				<Show when={props.similar.length > 0}>
					<div class="space-y-2 text-sm">
						<div class="text-xs text-muted-foreground">相近工具</div>
						<div class="flex flex-wrap gap-2">
							<For each={props.similar}>
								{id => (
									<a
										href={`/${id}/page`}
										class="border px-2.5 py-1 font-mono text-xs hover:border-primary hover:text-primary transition-colors"
									>
										/{id}/page
									</a>
								)}
							</For>
						</div>
					</div>
				</Show>

				<div class="pt-1 flex items-center gap-3 text-sm">
					<a
						href="/"
						class="border px-3 py-1.5 hover:border-primary hover:text-primary transition-colors"
					>
						返回首页
					</a>
					<a
						href="/llms.txt"
						class="border px-3 py-1.5 hover:border-primary hover:text-primary transition-colors"
					>
						查看 /llms.txt
					</a>
				</div>
			</div>
		</div>
	)
}
