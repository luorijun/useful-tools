import Link from "next/link"
import { Page } from "@/components/page/Page"
import { groupCatalogItems } from "@/lib/catalog"

export default function PagesHome() {
	const groups = groupCatalogItems()

	return (
		<Page
			title="Web 工具"
			classNames={{
				main: "overflow-auto py-8 space-y-8",
			}}
		>
			<div className="flex flex-wrap items-center justify-between gap-4 border p-4 bg-muted/30">
				<div className="space-y-1">
					<h3 className="font-semibold">交互式工具工作台</h3>
					<p className="text-sm text-muted-foreground">
						每个接口均提供同名 /page
						页面，适合在浏览器中直接粘贴、预览和下载结果
					</p>
				</div>
				<div className="flex items-center gap-3 text-sm">
					<Link
						href="/"
						className="border px-3 py-1.5 bg-background hover:border-primary hover:text-primary transition-colors"
					>
						返回首页引导
					</Link>
					<a
						href="/api"
						className="border px-3 py-1.5 bg-background hover:border-primary hover:text-primary transition-colors"
					>
						查看 API 目录
					</a>
				</div>
			</div>

			{groups.map(group => (
				<section key={group.group} className="space-y-3">
					<h3 className="text-sm font-medium text-muted-foreground">
						{group.label}
					</h3>
					<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
						{group.items.map(item => (
							<Link
								key={item.id}
								href={item.pagePath}
								className="border p-4 flex flex-col gap-2 bg-card hover:border-primary transition-colors"
							>
								<div className="flex items-center justify-between gap-2">
									<span className="font-medium truncate">{item.title}</span>
									<span className="text-[11px] px-1.5 py-0.5 border bg-muted/40 text-muted-foreground shrink-0">
										{item.apiPath ? "API" : "仅页面"}
									</span>
								</div>
								<code className="text-xs text-muted-foreground truncate">
									{item.pagePath}
								</code>
								<p className="text-sm text-muted-foreground">{item.summary}</p>
							</Link>
						))}
					</div>
				</section>
			))}
		</Page>
	)
}
