import { checkApiKey, getServerProfile } from "@/lib/server/server-chat-helpers"
import { getBase64FromDataURL, getMediaTypeFromDataURL } from "@/lib/utils"
import { ChatSettings } from "@/types"
import { GoogleGenerativeAI } from "@google/generative-ai"

export const runtime = "edge"

type ChatMode = "chat" | "image"

export async function POST(request: Request) {
  const json = await request.json()
  const {
    mode = "chat",
    chatSettings,
    messages,
    prompt,
    images
  } = json as {
    mode?: ChatMode
    chatSettings: ChatSettings
    messages?: any[]
    prompt?: string
    images?: string[]
  }

  try {
    const profile = await getServerProfile()

    checkApiKey(profile.google_gemini_api_key, "Google")
    const apiKey = profile.google_gemini_api_key || ""

    if (mode === "image") {
      if (!prompt?.trim()) {
        return new Response(
          JSON.stringify({ message: "Image prompt is required" }),
          { status: 400 }
        )
      }

      const model = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image"
      const imageParts = (images || [])
        .map(image => {
          const data = getBase64FromDataURL(image)
          const mimeType = getMediaTypeFromDataURL(image)

          if (!data || !mimeType) return null

          return {
            inlineData: {
              data,
              mimeType
            }
          }
        })
        .filter(Boolean)

      const styledPrompt = `${prompt}

      Style requirements:
      - plain pure white background (#FFFFFF)
      - no props, no environment, no shadows
      - centered subject
      - full body visible
      - studio product-photo style
`
      const geminiResp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [{ text: styledPrompt }, ...imageParts]
              }
            ],
            generationConfig: {
              responseModalities: ["IMAGE"]
            }
          })
        }
      )

      const data = await geminiResp.json()

      if (!geminiResp.ok) {
        return new Response(
          JSON.stringify({
            message: data?.error?.message || "Gemini image generation failed"
          }),
          { status: geminiResp.status }
        )
      }

      const candidates = data?.candidates ?? []
      const allParts = candidates.flatMap(
        (candidate: any) => candidate?.content?.parts ?? []
      )
      const imagePart = allParts.find((part: any) => part?.inlineData?.data)

      if (!imagePart?.inlineData?.data) {
        return new Response(
          JSON.stringify({
            message: "Gemini returned no image data",
            debug: {
              finishReason: candidates?.[0]?.finishReason,
              blockReason: data?.promptFeedback?.blockReason
            }
          }),
          { status: 502 }
        )
      }

      return new Response(
        JSON.stringify({
          mode: "image",
          data: [{ b64_json: imagePart.inlineData.data }]
        }),
        { status: 200 }
      )
    }

    const genAI = new GoogleGenerativeAI(apiKey)
    const googleModel = genAI.getGenerativeModel({ model: chatSettings.model })
    const lastMessage = (messages || []).pop()
    const chat = googleModel.startChat({
      history: messages || [],
      generationConfig: { temperature: chatSettings.temperature }
    })
    const response = await chat.sendMessageStream(lastMessage.parts)

    const encoder = new TextEncoder()
    const readableStream = new ReadableStream({
      async start(controller) {
        for await (const chunk of response.stream) {
          controller.enqueue(encoder.encode(chunk.text()))
        }
        controller.close()
      }
    })
    return new Response(readableStream, {
      headers: { "Content-Type": "text/plain" }
    })
  } catch (error: any) {
    return new Response(
      JSON.stringify({
        message: error?.message || "An unexpected error occurred"
      }),
      { status: error?.status || 500 }
    )
  }
}
