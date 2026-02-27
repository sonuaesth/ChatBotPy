import { createClient } from "@/lib/supabase/server"
import { getBase64FromDataURL, getMediaTypeFromDataURL } from "@/lib/utils"
import { cookies } from "next/headers"

export const runtime = "nodejs"

type Body = {
  chatId: string
  messageId?: string
  images: string[]
  purpose?: "general" | "outfit_person_base" | "outfit_item" | "outfit_result"
  isPrimary?: boolean
  replace?: boolean
  outfitVersionId?: string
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
  const supabaseAny = supabase as any
  const { data: auth } = await supabase.auth.getUser()
  const user = auth?.user
  if (!user) {
    return new Response("Unauthorized", { status: 401 })
  }
  const {
    chatId,
    messageId,
    images,
    purpose = "general",
    isPrimary = false,
    replace = false,
    outfitVersionId
  } = (await request.json()) as Body

  if (!chatId || !Array.isArray(images) || images.length === 0) {
    return new Response("chatId and images are required", { status: 400 })
  }

  const uploadedPaths: string[] = []
  const insertedAssetIds: string[] = []

  if (purpose === "outfit_person_base" && isPrimary) {
    const { data: existingPrimary, error: existingPrimaryError } =
      await supabaseAny
        .from("user_image_assets")
        .select("id, storage_path")
        .eq("user_id", user.id)
        .eq("chat_id", chatId)
        .eq("purpose", "outfit_person_base")
        .eq("is_primary", true)
        .maybeSingle()

    if (existingPrimaryError) {
      return new Response(existingPrimaryError.message, { status: 500 })
    }

    if (existingPrimary && !replace) {
      return Response.json({
        paths: [existingPrimary.storage_path],
        assetIds: [existingPrimary.id],
        reused: true
      })
    }

    if (existingPrimary && replace) {
      const { error: clearPrimaryError } = await supabaseAny
        .from("user_image_assets")
        .update({ is_primary: false } as any)
        .eq("id", existingPrimary.id)
        .eq("user_id", user.id)

      if (clearPrimaryError) {
        return new Response(clearPrimaryError.message, { status: 500 })
      }
    }
  }

  for (const [index, image] of images.entries()) {
    const mimeType = getMediaTypeFromDataURL(image)
    const b64 = getBase64FromDataURL(image)
    if (!mimeType || !b64) continue

    const bytes = Buffer.from(b64, "base64")
    const filePath = `${user.id}/${chatId}/${messageId ?? "no-message"}/${crypto.randomUUID()}.${extFromMime(mimeType)}`

    const { error: uploadError } = await supabase.storage
      .from("message_images")
      .upload(filePath, bytes, { contentType: mimeType, upsert: false })

    if (uploadError) {
      return new Response(uploadError.message, { status: 500 })
    }

    const { data: asset, error: assetError } = await supabaseAny
      .from("user_image_assets")
      .insert({
        user_id: user.id,
        chat_id: chatId,
        message_id: messageId ?? null,
        bucket: "message_images",
        storage_path: filePath,
        mime_type: mimeType,
        size_bytes: bytes.byteLength,
        purpose,
        is_primary: isPrimary && index === 0,
        outfit_version_id: outfitVersionId ?? null
      })
      .select("id")
      .single()

    if (assetError) {
      return new Response(assetError.message, { status: 500 })
    }

    uploadedPaths.push(filePath)
    insertedAssetIds.push(asset.id)
  }

  return Response.json({ paths: uploadedPaths, assetIds: insertedAssetIds })
}
