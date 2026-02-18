"use client"

import { useChatHandler } from "@/components/chat/chat-hooks/use-chat-handler"
import { ChatInput } from "@/components/chat/chat-input"
import { ChatMessages } from "@/components/chat/chat-messages"
import { PreviousChatsSidebar } from "@/components/chat/previous-chats-sidebar"
import { ChatbotUIContext } from "@/context/context"
import { getAssistantToolsByAssistantId } from "@/db/assistant-tools"
import { getChatFilesByChatId } from "@/db/chat-files"
import { getChatById } from "@/db/chats"
import { getMessageFileItemsByMessageId } from "@/db/message-file-items"
import { getMessagesByChatId } from "@/db/messages"
import { getMessageImageFromStorage } from "@/db/storage/message-images"
import { convertBlobToBase64 } from "@/lib/blob-to-b64"
import useHotkey from "@/lib/hooks/use-hotkey"
import { supabase } from "@/lib/supabase/browser-client"
import { LLMID, MessageImage } from "@/types"
import { useRouter, useSearchParams } from "next/navigation"
import { useContext, useEffect } from "react"

export default function ChatPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const chatId = searchParams.get("chatid")

  useHotkey("o", () => handleNewChat())
  useHotkey("l", () => {
    handleFocusChatInput()
  })

  const {
    chatMessages,
    assistants,
    setSelectedAssistant,
    setSelectedTools,
    setSelectedChat,
    setChatSettings,
    setChatMessages,
    setChatImages,
    setChatFileItems,
    setChatFiles,
    setUseRetrieval,
    setShowFilesDisplay
  } = useContext(ChatbotUIContext)

  const { handleNewChat, handleFocusChatInput } = useChatHandler()

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push("/login")
    router.refresh()
  }

  useEffect(() => {
    if (!chatId) {
      setSelectedChat(null)
      setChatMessages([])
      setChatImages([])
      setChatFileItems([])
      setChatFiles([])
      setUseRetrieval(false)
      setShowFilesDisplay(false)
      return
    }

    let isCancelled = false

    const loadSelectedChat = async () => {
      const fetchedMessages = await getMessagesByChatId(chatId)

      const imagePromises: Promise<MessageImage>[] = fetchedMessages.flatMap(
        message =>
          message.image_paths
            ? message.image_paths.map(async imagePath => {
                const url = await getMessageImageFromStorage(imagePath)

                if (url) {
                  try {
                    const response = await fetch(url)
                    const blob = await response.blob()
                    const base64 = await convertBlobToBase64(blob)

                    return {
                      messageId: message.id,
                      path: imagePath,
                      base64,
                      url,
                      file: null
                    }
                  } catch {
                    return {
                      messageId: message.id,
                      path: imagePath,
                      base64: "",
                      url,
                      file: null
                    }
                  }
                }

                return {
                  messageId: message.id,
                  path: imagePath,
                  base64: "",
                  url,
                  file: null
                }
              })
            : []
      )

      const images: MessageImage[] = await Promise.all(imagePromises.flat())

      const messageFileItemPromises = fetchedMessages.map(
        async message => await getMessageFileItemsByMessageId(message.id)
      )
      const messageFileItems = await Promise.all(messageFileItemPromises)
      const uniqueFileItems = messageFileItems.flatMap(item => item.file_items)

      const chatFiles = await getChatFilesByChatId(chatId)
      const chat = await getChatById(chatId)

      if (isCancelled) return

      setChatImages(images)
      setChatFileItems(uniqueFileItems)
      setChatFiles(
        chatFiles.files.map(file => ({
          id: file.id,
          name: file.name,
          type: file.type,
          file: null
        }))
      )
      setUseRetrieval(true)
      setShowFilesDisplay(true)

      const fetchedChatMessages = fetchedMessages.map(message => {
        return {
          message,
          fileItems: messageFileItems
            .filter(messageFileItem => messageFileItem.id === message.id)
            .flatMap(messageFileItem =>
              messageFileItem.file_items.map(fileItem => fileItem.id)
            )
        }
      })
      setChatMessages(fetchedChatMessages)

      if (!chat) return

      if (chat.assistant_id) {
        const assistant = assistants.find(
          assistant => assistant.id === chat.assistant_id
        )

        if (assistant) {
          setSelectedAssistant(assistant)
          const assistantTools = (
            await getAssistantToolsByAssistantId(assistant.id)
          ).tools
          setSelectedTools(assistantTools)
        }
      }

      setSelectedChat(chat)
      setChatSettings({
        model: chat.model as LLMID,
        prompt: chat.prompt,
        temperature: chat.temperature,
        contextLength: chat.context_length,
        includeProfileContext: chat.include_profile_context,
        includeWorkspaceInstructions: chat.include_workspace_instructions,
        embeddingsProvider: chat.embeddings_provider as "openai" | "local"
      })
    }

    loadSelectedChat().catch(error => {
      console.error("Failed to load chat in main UI:", error)
    })

    return () => {
      isCancelled = true
    }
  }, [
    assistants,
    chatId,
    setChatFileItems,
    setChatFiles,
    setChatImages,
    setChatMessages,
    setSelectedChat,
    setShowFilesDisplay,
    setUseRetrieval
  ])

  return (
    <div className="relative flex h-full flex-col items-center justify-center">
      <div className="absolute left-2 top-2">
        <PreviousChatsSidebar />
      </div>

      <div className="absolute m-3 right-2 top-2 flex items-center space-x-2">
        <button
          className="font-semibold bg-primary text-primary-foreground rounded-md border border-DEFAULT px-5 py-3 text-xl hover:opacity-80"
          onClick={handleLogout}
          aria-label="Logout"
          title="Logout"
        >
          <span className="sr-only">Logout</span>
          <img
            src="/icons/logout.svg"
            alt=""
            className="block size-6"
            aria-hidden="true"
          />
        </button>
      </div>

      {chatMessages.length > 0 ? (
        <div className="flex h-full w-full justify-center overflow-y-auto">
          <div className="w-full md:w-1/2">
            <ChatMessages />
          </div>
        </div>
      ) : null}

      <div className="w-full min-w-[300px] items-end px-2 pb-3 pt-0 sm:w-[600px] sm:pb-8 sm:pt-5 md:w-[700px] lg:w-[700px] xl:w-[800px]">
        <ChatInput />
      </div>

    </div>
  )
}
