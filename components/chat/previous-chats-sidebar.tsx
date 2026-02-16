"use client"

import { ChatbotUIContext } from "@/context/context"
import { Tables } from "@/supabase/types"
import Link from "next/link"
import { useParams } from "next/navigation"
import { FC, useContext, useMemo } from "react"

interface PreviousChatsSidebarProps {}

export const PreviousChatsSidebar: FC<PreviousChatsSidebarProps> = ({}) => {
  const params = useParams()
  const workspaceId = params.workspaceid as string
  const activeChatId = params.chatid as string | undefined

  const { chats } = useContext(ChatbotUIContext)

  const recentChats = useMemo(() => {
    return [...chats]
      .sort((a, b) => {
        const aTime = new Date(a.updated_at || a.created_at).getTime()
        const bTime = new Date(b.updated_at || b.created_at).getTime()
        return bTime - aTime
      })
      .slice(0, 12)
  }, [chats])

  return (
    <div className="w-[280px] rounded-md m-3">
      <div className="px-2 pb-2 text-3xl font-semibold">Previous Chats</div>

      {recentChats.length === 0 ? (
        <div className="text-muted-foreground px-2 pb-2 text-baseline">
          No previous chats yet.
        </div>
      ) : (
        <div className="max-h-[300px] space-y-1 overflow-y-auto">
          {recentChats.map((chat: Tables<"chats">) => {
            const isActive = activeChatId === chat.id

            return (
              <Link
                key={chat.id}
                href={`/${workspaceId}/chat/${chat.id}`}
                className={`block truncate rounded px-2 py-1 text-sm transition-colors ${
                  isActive
                    ? "bg-secondary font-medium"
                    : "hover:bg-secondary/60 text-muted-foreground hover:text-foreground"
                }`}
              >
                {chat.name || "Untitled Chat"}
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
