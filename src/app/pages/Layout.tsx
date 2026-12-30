import type { Child } from "hono/jsx"
import { Link, Script, ViteClient } from "vite-ssr-components/hono"

function Layout(props: { title: string; script?: boolean; children?: Child }) {
	return (
		<html lang="zh-Hans">
			<head>
				<meta charset="utf-8" />
				<meta name="viewport" content="width=device-width, initial-scale=1" />
				<meta
					name="description"
					content="面向程序调用与日常使用的无状态工具服务"
				/>
				<link rel="icon" href="/favicon.ico" />
				<link rel="alternate" type="text/plain" href="/llms.txt" />
				<Link href="/src/app/client/app.css" rel="stylesheet" />
				<title>{props.title}</title>
				{props.script && (
					<>
						<ViteClient />
						<Script src="/src/app/client/app.ts" />
					</>
				)}
			</head>
			<body>{props.children}</body>
		</html>
	)
}

export function renderPage(
	title: string,
	body: Child,
	opts?: { script?: boolean },
): string {
	return `<!doctype html>${(
		(
			<Layout title={title} script={opts?.script}>
				{body}
			</Layout>
		)
	).toString()}`
}
