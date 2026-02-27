import { createClient } from "@/lib/supabase/server"
import { cookies } from "next/headers"

export const runtime = "nodejs"

type Body = {
  chatId: string
  messageId?: string
  instruction?: string
  summary?: string
}

export async function POST(request: Request) {
  const supabase = createClient(cookies())
  const supabaseAny = supabase as any

  const {
    data: { user }
  } = await supabase.auth.getUser()

  if (!user) {
    return new Response("Unauthorized", { status: 401 })
  }

  const {
    chatId,
    messageId,
    instruction = "",
    summary = ""
  } = (await request.json()) as Body

  if (!chatId) {
    return new Response("chatId is required", { status: 400 })
  }

  const { data: parent, error: parentError } = await supabaseAny
    .from("outfit_versions")
    .select("id")
    .eq("user_id", user.id)
    .eq("chat_id", chatId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()

  if (parentError) {
    return new Response(parentError.message, { status: 500 })
  }

  const { data: created, error: createError } = await supabaseAny
    .from("outfit_versions")
    .insert({
      user_id: user.id,
      chat_id: chatId,
      parent_id: parent?.id,
      message_id: messageId,
      instruction,
      summary
    })
    .select("*")
    .single()

  if (createError) {
    return new Response(createError.message, { status: 500 })
  }

  return new Response(JSON.stringify(created), { status: 200 })
}
