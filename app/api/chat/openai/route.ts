import { checkApiKey, getServerProfile } from "@/lib/server/server-chat-helpers"
import { ChatSettings } from "@/types"
import { OpenAIStream, StreamingTextResponse } from "ai"
import { ServerRuntime } from "next"
import OpenAI from "openai"
import { ChatCompletionCreateParamsBase } from "openai/resources/chat/completions.mjs"

export const runtime: ServerRuntime = "edge"

type ChatMode = "chat" | "image"

const FORCED_CHAT_MODEL = "gpt-4o"
const FORCED_IMAGE_MODEL = "gpt-image-1"

type OpenAIChatRequest = {
  // text chat
  mode?: ChatMode
  chatSettings?: ChatSettings
  messages?: any[]
  // image
  prompt?: string
  size?:
    | "1024x1024"
    | "256x256"
    | "512x512"
    | "1792x1024"
    | "1024x1792"
    | null
    | undefined
  quality?: "standard" | "hd" | undefined
  n?: number
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as OpenAIChatRequest
    const mode: ChatMode = body.mode ?? "chat"

    const profile = await getServerProfile()
    checkApiKey(profile.openai_api_key, "OpenAI")

    const openai = new OpenAI({
      apiKey: profile.openai_api_key || "",
      organization: profile.openai_organization_id || undefined
    })

    if (mode === "image") {
      if (!body.prompt?.trim()) {
        return new Response(
          JSON.stringify({ message: "Image prompt is required" }),
          { status: 400 }
        )
      }

      const imageResponse = await openai.images.generate({
        model: FORCED_IMAGE_MODEL,
        prompt: body.prompt,
        size: body.size ?? "1024x1024",
        quality: body.quality ?? undefined,
        n: Math.min(Math.max(body.n ?? 1, 1), 4)
      })

      return new Response(
        JSON.stringify({
          mode: "image",
          created: imageResponse.created,
          data: imageResponse.data
        }),
        { status: 200 }
      )
    }

    const { chatSettings, messages } = body

    if (!chatSettings || !messages) {
      return new Response(
        JSON.stringify({ message: "chatSettings and messages are required" }),
        { status: 400 }
      )
    }

    const sanitizedMessages = (
      messages as ChatCompletionCreateParamsBase["messages"]
    ).map(message => {
      if (!Array.isArray(message.content) || message.role === "user") {
        return message
      }

      const content = message.content
        .filter(part => part.type !== "image_url")
        .map(part => part.content)
        .join("")

      return {
        ...message,
        content
      }
    })

    const response = await openai.chat.completions.create({
      model: FORCED_CHAT_MODEL as ChatCompletionCreateParamsBase["model"],
      messages: sanitizedMessages,
      temperature: chatSettings.temperature,
      max_tokens: 4096,
      stream: true
    })

    const stream = OpenAIStream(response)
    return new StreamingTextResponse(stream)
  } catch (error: any) {
    let errorMessage = error?.message || "An unexpected error occurred"
    const errorCode = error?.status || 500

    if (errorMessage.toLowerCase().includes("api key not found")) {
      errorMessage =
        "OpenAI API Key not found. Please set it in your profile settings."
    } else if (errorMessage.toLowerCase().includes("incorrect api key")) {
      errorMessage =
        "OpenAI API Key is incorrect. Please fix it in your profile settings."
    }

    return new Response(JSON.stringify({ message: errorMessage }), {
      status: errorCode
    })
  }
}
