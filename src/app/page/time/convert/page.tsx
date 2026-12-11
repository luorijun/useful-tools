"use client"

import { useState } from "react"
import { Button } from "@/components/Button"
import { InputText } from "@/components/form/InputText"
import { Select } from "@/components/form/Select"
import { Page } from "@/components/page/Page"

const PRESET_FORMATS = {
	input: [
		{ label: "自动识别", value: "auto" },
		{ label: "ISO 8601", value: "yyyy-MM-dd'T'HH:mm:ss" },
		{ label: "2006-01-02 15:04:05", value: "yyyy-MM-dd HH:mm:ss" },
		{ label: "2006/01/02 15:04:05", value: "yyyy/MM/dd HH:mm:ss" },
		{ label: "2006年1月2日 15时04分05秒", value: "yyyy年M月d日 HH时mm分ss秒" },
		{ label: "时间戳（毫秒）", value: "unix_ms" },
		{ label: "时间戳（秒）", value: "unix" },
	],
	output: [
		{ label: "ISO 8601", value: "iso" },
		{ label: "2006-01-02 15:04:05", value: "yyyy-MM-dd HH:mm:ss" },
		{ label: "2006/01/02 15:04:05", value: "yyyy/MM/dd HH:mm:ss" },
		{ label: "2006年1月2日 15时04分05秒", value: "yyyy年M月d日 HH时mm分ss秒" },
		{ label: "时间戳（毫秒）", value: "unix_ms" },
		{ label: "时间戳（秒）", value: "unix" },
	],
	timeZones: [
		{ label: "UTC", value: "UTC" },
		{ label: "Asia/Shanghai (北京时间)", value: "Asia/Shanghai" },
		{ label: "America/New_York", value: "America/New_York" },
		{ label: "Europe/London", value: "Europe/London" },
		{ label: "Asia/Tokyo", value: "Asia/Tokyo" },
	],
}

export default function TimeConvertPage() {
	const [inputText, setInputText] = useState("")
	const [inputSelect, setInputSelect] = useState("auto")
	const [inputFormat, setInputFormat] = useState("auto")

	const [outputText, setOutputText] = useState("")
	const [outputSelect, setOutputSelect] = useState("iso")
	const [outputFormat, setOutputFormat] = useState("iso")

	const [tzSelect, setTzSelect] = useState("UTC")
	const [tz, setTz] = useState("UTC")

	const [loading, setLoading] = useState(false)
	const [error, setError] = useState("")
	const [notice, setNotice] = useState("")

	const convert = async () => {
		setError("")
		setNotice("")
		setLoading(true)
		try {
			const response = await fetch("/api/time/convert", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					input: inputText,
					from: inputFormat || "auto",
					to: outputFormat || "iso",
					tz: tz || "UTC",
				}),
			})
			if (!response.ok) {
				const body = (await response.json()) as { error?: string }
				setError(body.error ?? "转换失败")
				return
			}
			setOutputText(await response.text())
		} catch (err) {
			setError(err instanceof Error ? err.message : "转换失败")
		} finally {
			setLoading(false)
		}
	}

	const copy = async () => {
		if (!outputText) return
		try {
			await navigator.clipboard.writeText(outputText)
			setNotice("已复制到剪贴板")
		} catch {
			setError("复制失败")
		}
	}

	const clear = () => {
		setInputText("")
		setOutputText("")
		setError("")
		setNotice("")
	}

	const timeCount = inputText.split(/\r?\n/).filter(line => line.trim()).length

	return (
		<Page
			title="时间格式转换"
			classNames={{
				main: "overflow-auto flex flex-col gap-6 p-6",
			}}
		>
			<div className="flex items-center justify-between gap-4 border p-3 bg-muted/20 text-sm">
				<span className="text-muted-foreground">
					支持批量时间戳与常见日期格式互转，服务端按指定时区解析和输出
				</span>
				<a
					href="/api/time/convert?help"
					target="_blank"
					rel="noreferrer"
					className="border px-2.5 py-1 bg-background hover:border-primary hover:text-primary transition-colors shrink-0"
				>
					API 文档
				</a>
			</div>

			{/* 格式与时区选择 */}
			<div className="grid grid-cols-1 md:grid-cols-3 gap-4">
				<div className="space-y-2">
					<Select
						name="inputFormat"
						label="输入预设"
						required
						options={PRESET_FORMATS.input}
						value={inputSelect}
						onChange={v => {
							const next = v || "auto"
							setInputSelect(next)
							setInputFormat(next)
						}}
					/>
					<InputText
						name="customInputFormat"
						label="输入格式"
						hint="例如：yyyy-MM-dd HH:mm:ss"
						value={inputFormat}
						onChange={v => setInputFormat(v ?? "")}
					/>
				</div>

				<div className="space-y-2">
					<Select
						name="outputFormat"
						label="输出预设"
						required
						options={PRESET_FORMATS.output}
						value={outputSelect}
						onChange={v => {
							const next = v || "iso"
							setOutputSelect(next)
							setOutputFormat(next)
						}}
					/>
					<InputText
						name="customOutputFormat"
						label="输出格式"
						hint="例如：yyyy-MM-dd HH:mm:ss"
						value={outputFormat}
						onChange={v => setOutputFormat(v ?? "")}
					/>
				</div>

				<div className="space-y-2">
					<Select
						name="tzPreset"
						label="时区预设"
						required
						options={PRESET_FORMATS.timeZones}
						value={tzSelect}
						onChange={v => {
							const next = v || "UTC"
							setTzSelect(next)
							setTz(next)
						}}
					/>
					<InputText
						name="tz"
						label="IANA 时区"
						hint="例如：Asia/Shanghai"
						value={tz}
						onChange={v => setTz(v ?? "")}
					/>
				</div>
			</div>

			{/* 输入 & 输出 */}
			<div className="flex flex-col md:flex-row gap-6">
				<div className="flex-1">
					<InputText
						name="inputTime"
						label={`输入时间（${timeCount} 行）`}
						hint="可以批量转换时间，每行一个"
						multiline={8}
						value={inputText}
						onChange={v => setInputText(v ?? "")}
					/>
				</div>

				<div className="flex-none basis-20 flex md:flex-col gap-3 justify-center">
					<Button type="primary" wait={loading} onClick={convert}>
						转换
					</Button>
					<Button wait={!outputText} onClick={copy}>
						复制
					</Button>
					<Button onClick={clear}>清空</Button>
				</div>

				<div className="flex-1">
					<InputText
						name="convertedTime"
						label="转换结果"
						multiline={8}
						value={outputText}
						readonly
						hint="转换结果将显示在这里"
					/>
				</div>
			</div>

			{error && (
				<div className="text-red-600 text-sm bg-red-50 border border-red-200 p-3 whitespace-pre-line">
					{error}
				</div>
			)}

			{notice && (
				<div className="text-green-700 text-sm bg-green-50 border border-green-200 p-3">
					{notice}
				</div>
			)}
		</Page>
	)
}
