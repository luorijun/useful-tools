import { getRequestEvent, HydrationScript, type JSX } from "@solidjs/web"

export default function Document(props: { children: JSX.Element }) {
	const title = getRequestEvent()?.locals.pageData?.title ?? "Useful Tools"

	return (
		<html lang="zh-Hans">
			<head>
				<meta charset="utf-8" />
				<meta name="viewport" content="width=device-width, initial-scale=1" />
				<meta
					name="description"
					content="面向程序调用与日常使用的无状态工具服务"
				/>
				<title>{title}</title>
				<link rel="icon" href="/favicon.ico" />
				<link rel="alternate" type="text/plain" href="/llms.txt" />
				<HydrationScript />
			</head>
			<body>{props.children}</body>
		</html>
	)
}
