import { checkApiKey, getServerProfile } from "@/lib/server/server-chat-helpers"
import { createClient } from "@/lib/supabase/server"
import { getBase64FromDataURL, getMediaTypeFromDataURL } from "@/lib/utils"
import { ChatSettings } from "@/types"
import { GoogleGenerativeAI } from "@google/generative-ai"
import { cookies } from "next/headers"

export const runtime = "nodejs"

type ChatMode = "chat" | "image"

export async function POST(request: Request) {
  const json = await request.json()
  const {
    mode = "chat",
    chatSettings,
    messages,
    prompt,
    images,
    chatId
  } = json as {
    mode?: ChatMode
    chatSettings: ChatSettings
    messages?: any[]
    prompt?: string
    images?: string[]
    chatId?: string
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
      let imageParts = (images || [])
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
      let historySummary = ""

      if (chatId) {
        const supabase = createClient(cookies())
        const supabaseAny = supabase as any
        const {
          data: { user }
        } = await supabase.auth.getUser()

        if (user) {
          const { data: baseAsset, error: baseAssetError } = await supabaseAny
            .from("user_image_assets")
            .select("bucket, storage_path, mime_type")
            .eq("user_id", user.id)
            .eq("chat_id", chatId)
            .eq("purpose", "outfit_person_base")
            .eq("is_primary", true)
            .maybeSingle()

          if (baseAssetError) {
            return new Response(
              JSON.stringify({ message: baseAssetError.message }),
              { status: 500 }
            )
          }

          const { data: latestResultAsset, error: latestResultAssetError } =
            await supabaseAny
              .from("user_image_assets")
              .select("bucket, storage_path, mime_type")
              .eq("user_id", user.id)
              .eq("chat_id", chatId)
              .eq("purpose", "outfit_result")
              .order("created_at", { ascending: false })
              .limit(1)
              .maybeSingle()

          if (latestResultAssetError) {
            return new Response(
              JSON.stringify({ message: latestResultAssetError.message }),
              { status: 500 }
            )
          }

          const { data: latestOutfitItems, error: latestOutfitItemsError } =
            await supabaseAny
              .from("user_image_assets")
              .select("bucket, storage_path, mime_type")
              .eq("user_id", user.id)
              .eq("chat_id", chatId)
              .eq("purpose", "outfit_item")
              .order("created_at", { ascending: false })
              .limit(3)

          if (latestOutfitItemsError) {
            return new Response(
              JSON.stringify({ message: latestOutfitItemsError.message }),
              { status: 500 }
            )
          }

          const { data: versions, error: versionsError } = await supabaseAny
            .from("outfit_versions")
            .select("summary")
            .eq("user_id", user.id)
            .eq("chat_id", chatId)
            .order("created_at", { ascending: false })
            .limit(3)

          if (versionsError) {
            return new Response(
              JSON.stringify({ message: versionsError.message }),
              { status: 500 }
            )
          }

          historySummary = (versions || [])
            .map((version: { summary?: string }) => version.summary || "")
            .filter(Boolean)
            .reverse()
            .join("\n")

          const assetsToLoad = [
            baseAsset,
            latestResultAsset,
            ...(latestOutfitItems || [])
          ].filter(Boolean) as {
            bucket: string
            storage_path: string
            mime_type: string | null
          }[]

          // Backward compatibility for chats without outfit-version assets.
          if (assetsToLoad.length === 0 && imageParts.length === 0) {
            const { data: fallbackAsset } = await supabaseAny
              .from("user_image_assets")
              .select("bucket, storage_path, mime_type")
              .eq("user_id", user.id)
              .eq("chat_id", chatId)
              .order("created_at", { ascending: false })
              .limit(1)
              .maybeSingle()

            if (fallbackAsset) assetsToLoad.push(fallbackAsset)
          }

          for (const asset of assetsToLoad) {
            const { data: signedData, error: signedError } =
              await supabase.storage
                .from(asset.bucket)
                .createSignedUrl(asset.storage_path, 60)

            if (!signedError && signedData?.signedUrl) {
              const binary = await fetch(signedData.signedUrl)
              if (binary.ok) {
                const arrayBuffer = await binary.arrayBuffer()
                imageParts.push({
                  inlineData: {
                    data: Buffer.from(arrayBuffer).toString("base64"),
                    mimeType: asset.mime_type || "image/jpeg"
                  }
                })
              }
            }
          }
        }
      }

      if (imageParts.length === 0) {
        return new Response(
          JSON.stringify({
            message:
              "No reference image found for this chat. Upload one user photo first."
          }),
          { status: 400 }
        )
      }

      const styledPrompt = `${historySummary ? `Outfit history:\n${historySummary}\n\n` : ""}${prompt}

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
