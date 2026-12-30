import { createApp } from "@/app"
import codecBase32Decode from "@/tools/codec/base32/decode"
import codecBase32Encode from "@/tools/codec/base32/encode"
import codecBase58Decode from "@/tools/codec/base58/decode"
import codecBase58Encode from "@/tools/codec/base58/encode"
import codecBase62Decode from "@/tools/codec/base62/decode"
import codecBase62Encode from "@/tools/codec/base62/encode"
import codecBase64Decode from "@/tools/codec/base64/decode"
import codecBase64Encode from "@/tools/codec/base64/encode"
import codecHexDecode from "@/tools/codec/hex/decode"
import codecHexEncode from "@/tools/codec/hex/encode"
import codecHtmlDecode from "@/tools/codec/html/decode"
import codecHtmlEncode from "@/tools/codec/html/encode"
import codecUrlDecode from "@/tools/codec/url/decode"
import codecUrlEncode from "@/tools/codec/url/encode"
import hashDigest from "@/tools/hash/digest"
import hashHmac from "@/tools/hash/hmac"
import idRandom from "@/tools/id/random"
import idUuid from "@/tools/id/uuid"
import jsonFormat from "@/tools/json/format"
import jwtDecode from "@/tools/jwt/decode"
import textCase from "@/tools/text/case"
import textJoin from "@/tools/text/join"
import textSet from "@/tools/text/set"
import textStats from "@/tools/text/stats"
import timeConvert from "@/tools/time/convert"
import timeDiff from "@/tools/time/diff"
import timeNow from "@/tools/time/now"
import urlParse from "@/tools/url/parse"
import urlToRegex from "@/tools/url/to-regex"

const app = createApp()

app.register(codecBase32Decode)
app.register(codecBase32Encode)
app.register(codecBase58Decode)
app.register(codecBase58Encode)
app.register(codecBase62Decode)
app.register(codecBase62Encode)
app.register(codecBase64Decode)
app.register(codecBase64Encode)
app.register(codecHexDecode)
app.register(codecHexEncode)
app.register(codecHtmlDecode)
app.register(codecHtmlEncode)
app.register(codecUrlDecode)
app.register(codecUrlEncode)
app.register(hashDigest)
app.register(hashHmac)
app.register(idRandom)
app.register(idUuid)
app.register(jsonFormat)
app.register(jwtDecode)
app.register(textCase)
app.register(textJoin)
app.register(textSet)
app.register(textStats)
app.register(timeConvert)
app.register(timeDiff)
app.register(timeNow)
app.register(urlParse)
app.register(urlToRegex)

export default app
