"use client"

import { ChatbotUIContext } from "@/context/context"
import { Tables } from "@/supabase/types"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { FC, useContext, useMemo } from "react"

interface PreviousChatsSidebarProps {}

export const PreviousChatsSidebar: FC<PreviousChatsSidebarProps> = ({}) => {
  const pathname = usePathname()
  const router = useRouter()
  const searchParams = useSearchParams()
  const activeChatId = searchParams.get("chatid") || undefined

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
    <div className="m-3 flex h-full w-[280px] flex-col rounded-md">
      <div className="border-DEFAULT border-b-4 px-2 pb-3 text-3xl font-semibold">
        Previous Chats
      </div>

      {recentChats.length === 0 ? (
        <div className="text-muted-foreground text-baseline px-2 pb-2 text-xl">
          No previous chats yet.
        </div>
      ) : (
        <div className="flex-1 space-y-1 overflow-y-auto">
          {recentChats.map((chat: Tables<"chats">) => {
            const isActive = activeChatId === chat.id

            return (
              <Link
                key={chat.id}
                href={`${pathname}?chatid=${chat.id}`}
                className={`block truncate rounded px-2 py-1 text-xl transition-colors ${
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

      <div className="px-2 pb-2 pt-3">
        <button
          type="button"
          onClick={() =>
            router.replace(pathname.replace("/?chatid=chatid", ""))
          }
          className="bg-primary text-primary-foreground block w-full rounded px-3 py-2 text-center text-lg font-semibold hover:opacity-90"
        >
          New Chat
        </button>
      </div>
    </div>
  )
}
