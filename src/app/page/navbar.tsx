"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { type ReactNode, useMemo, useState } from "react"
import type { CatalogGroup } from "@/lib/catalog"
import { cn } from "@/lib/styles"

export default function Navbar(props: {
	groups: CatalogGroup[]
	className?: string
}) {
	const pathname = usePathname()
	const [query, setQuery] = useState("")

	const filteredGroups = useMemo(() => {
		const needle = query.trim().toLowerCase()
		if (!needle) return props.groups
		return props.groups
			.map(group => ({
				...group,
				items: group.items.filter(
					item =>
						item.title.toLowerCase().includes(needle) ||
						item.id.toLowerCase().includes(needle) ||
						item.summary.toLowerCase().includes(needle),
				),
			}))
			.filter(group => group.items.length > 0)
	}, [props.groups, query])

	return (
		<nav className={cn("flex flex-col justify-between", props.className)}>
			<header className="flex-none basis-16 border-b flex items-center justify-center px-4">
				<Link
					href="/"
					className="text-2xl font-bold tracking-tight hover:text-primary transition-colors"
				>
					USEFUL TOOLS
				</Link>
			</header>

			<div className="flex-none p-3 pb-2 border-b space-y-2">
				<div className="flex flex-col gap-1">
					<NavItem link="/" active={pathname === "/"}>
						首页引导
					</NavItem>
					<NavItem link="/page" active={pathname === "/page"}>
						工具总览
					</NavItem>
				</div>
				<input
					type="search"
					value={query}
					onChange={e => setQuery(e.target.value)}
					placeholder="筛选工具"
					className="w-full border bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary"
				/>
			</div>

			<div className="flex-auto overflow-auto flex flex-col p-3 gap-2">
				{filteredGroups.length === 0 ? (
					<p className="px-2 py-4 text-xs text-muted-foreground">
						没有匹配的工具
					</p>
				) : (
					filteredGroups.map(group => (
						<div key={group.group} className="flex flex-col gap-0.5">
							<NavTitle>{group.label}</NavTitle>
							{group.items.map(item => (
								<NavItem
									key={item.id}
									link={item.pagePath}
									active={pathname === item.pagePath}
									badge={item.apiPath === null ? "仅页面" : undefined}
								>
									{item.title}
								</NavItem>
							))}
						</div>
					))
				)}
			</div>

			<footer className="flex-none border-t p-3 flex flex-col gap-1 text-xs text-muted-foreground">
				<span className="px-2 pb-1 font-medium text-foreground/70">
					接口与文档
				</span>
				<a
					href="/api"
					className="px-2 py-1 hover:bg-primary/10 hover:text-foreground transition-colors"
				>
					API 目录 (/api)
				</a>
				<a
					href="/llms.txt"
					className="px-2 py-1 hover:bg-primary/10 hover:text-foreground transition-colors"
				>
					LLM 索引 (/llms.txt)
				</a>
				<a
					href="/api/openapi.json"
					className="px-2 py-1 hover:bg-primary/10 hover:text-foreground transition-colors"
				>
					OpenAPI 3.1 (/api/openapi.json)
				</a>
			</footer>
		</nav>
	)
}

function NavTitle(props: { children: ReactNode }) {
	return (
		<h4 className="px-2 pt-2 pb-0.5 text-foreground/60 text-xs font-medium">
			{props.children}
		</h4>
	)
}

function NavItem(props: {
	link: string
	active?: boolean
	badge?: string
	children?: ReactNode
}) {
	return (
		<Link
			href={props.link}
			className={cn(
				"flex-none h-9 px-2 gap-2 text-sm",
				"flex items-center justify-between",
				"hover:bg-primary/10 transition-colors",
				props.active && "bg-primary/15 text-primary font-medium",
			)}
		>
			<span className="truncate">{props.children}</span>
			{props.badge && (
				<span className="text-[11px] px-1.5 py-0.5 border text-muted-foreground shrink-0">
					{props.badge}
				</span>
			)}
		</Link>
	)
}
