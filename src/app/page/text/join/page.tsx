"use client"

import { useMemo, useState } from "react"
import { Button } from "@/components/Button"
import { InputText } from "@/components/form/InputText"
import { Page } from "@/components/page/Page"

export default function TextJoinPage() {
	const [textInput, setTextInput] = useState("")
	const [separator, setSeparator] = useState(",")
	const [quote, setQuote] = useState("'")
	const [textJoined, setTextJoined] = useState("")
	const [loading, setLoading] = useState(false)
	const [error, setError] = useState("")

	const textInputList = useMemo(
		() =>
			textInput
				.split(/\r?\n/)
				.map(v => v.trim())
				.filter(Boolean),
		[textInput],
	)

	const joinText = async () => {
		setError("")
		setLoading(true)
		try {
			const response = await fetch("/api/text/join", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ input: textInput, separator, quote }),
			})
			if (!response.ok) {
				const body = (await response.json()) as { error?: string }
				setError(body.error ?? "合并失败")
				return
			}
			setTextJoined(await response.text())
		} catch (err) {
			setError(err instanceof Error ? err.message : "合并失败")
		} finally {
			setLoading(false)
		}
	}

	return (
		<Page title="文本合并" classNames={{ main: "overflow-auto" }}>
			<div className="flex flex-col gap-6 py-6">
				<div className="flex items-center justify-between gap-4 border p-3 bg-muted/20 text-sm">
					<span className="text-muted-foreground">
						为每行文本添加包裹符号并按指定分隔符拼接
					</span>
					<a
						href="/api/text/join?help"
						target="_blank"
						rel="noreferrer"
						className="border px-2.5 py-1 bg-background hover:border-primary hover:text-primary transition-colors shrink-0"
					>
						API 文档
					</a>
				</div>

				<InputText
					name="text"
					label={`文本（${textInputList.length} 行）`}
					multiline={10}
					value={textInput}
					onChange={v => setTextInput(v ?? "")}
				/>
				<div className="flex gap-4">
					<InputText
						name="separator"
						label="分隔符号"
						value={separator}
						onChange={v => setSeparator(v ?? "")}
					/>
					<InputText
						name="quote"
						label="包裹符号"
						value={quote}
						onChange={v => setQuote(v ?? "")}
					/>
				</div>
				<Button type="primary" wait={loading} onClick={joinText}>
					合并
				</Button>
				{error && (
					<div className="text-red-600 text-sm bg-red-50 border border-red-200 p-3">
						{error}
					</div>
				)}
				<InputText
					name="textJoined"
					label="合并后"
					multiline={10}
					value={textJoined}
					readonly
				/>
			</div>
		</Page>
	)
}
