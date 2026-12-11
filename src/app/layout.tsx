import "./globals.css"
import type { Metadata } from "next"
import type { ReactNode } from "react"

export const metadata: Metadata = {
	title: "Useful Tools",
	description: "面向程序调用与日常使用的无状态工具服务",
	alternates: {
		types: {
			"text/plain": "/llms.txt",
		},
	},
}

export default function RootLayout(props: { children: ReactNode }) {
	return (
		<html lang="zh-Hans">
			<body>{props.children}</body>
		</html>
	)
}
