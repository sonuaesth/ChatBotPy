import { supabase } from "@/lib/supabase/browser-client"
import { Tables, TablesInsert, TablesUpdate } from "@/supabase/types"

export const getLatestOutfitVersionByChatId = async (chatId: string) => {
  const { data, error } = await supabase
    .from("outfit_versions")
    .select("*")
    .eq("chat_id", chatId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) {
    throw new Error(error.message)
  }

  return data
}

export const createOutfitVersion = async (
  version: TablesInsert<"outfit_versions">
): Promise<Tables<"outfit_versions">> => {
  const { data, error } = await supabase
    .from("outfit_versions")
    .insert(version)
    .select("*")
    .single()

  if (error) throw new Error(error.message)
  return data
}

export const updateOutfitVersion = async (
  id: string,
  patch: TablesUpdate<"outfit_versions">
): Promise<Tables<"outfit_versions">> => {
  const { data, error } = await supabase
    .from("outfit_versions")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single()

  if (error) throw new Error(error.message)
  return data
}
