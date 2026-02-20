import { createClient } from "@/lib/supabase/server"
import { getBase64FromDataURL, getMediaTypeFromDataURL } from "@/lib/utils"
import { cookies } from "next/headers"

export const runtime = "nodejs"

type Body = {
  chatId: string
  messageId?: string
  images: string[]
}

function extFromMime(mime: string) {
  if (mime === "image/png") {
    return "png"
  }
  if (mime === "image/webp") {
    return "webp"
  }
  return "jpg"
}

export async function POST(request: Request) {
  const supabase = createClient(cookies())
  const { data: auth } = await supabase.auth.getUser()
  const user = auth?.user
  if (!user) {
    return new Response("Unauthorized", { status: 401 })
  }
  const { chatId, messageId, images } = (await request.json()) as Body
  if (!chatId || !Array.isArray(images) || images.length === 0) {
    return new Response("chatId and images are required", { status: 400 })
  }

  const uploadedPaths: string[] = []
  const insertedMessages: any[] = []

  for (const image of images) {
    const mimeType = getMediaTypeFromDataURL(image)
    const b64 = getBase64FromDataURL(image)
    if (!mimeType || !b64) continue

    const bytes = Buffer.from(b64, "base64")
    const filePath = `${user.id}/${chatId}/${messageId ?? Date.now()}.${extFromMime(mimeType)}`

    const { error: uploadError } = await supabase.storage
      .from("message_images")
      .upload(filePath, bytes, { contentType: mimeType, upsert: false })

    if (uploadError) {
      return new Response(uploadError.message, { status: 500 })
    }

    const { data: asset, error: assetError } = await supabase
      .from("user_image_assets")
      .insert({
        user_id: user.id,
        chat_id: chatId,
        message_id: messageId ?? null,
        bucket: "message_images",
        storage_path: filePath,
        mime_type: mimeType,
        size_bytes: bytes.byteLength
      })
      .select("id")
      .single()

    if (assetError) {
      return new Response(assetError.message, { status: 500 })
    }

    uploadedPaths.push(filePath)
    insertedMessages.push(asset.id)
  }

  return Response.json({ path: uploadedPaths, assetsIds: insertedMessages })
}
