import { redirect } from "next/navigation"

interface ChatIdPageProps {
  params: {
    locale: string
    workspaceid: string
    chatid: string
  }
}

export default function ChatIDPage({ params }: ChatIdPageProps) {
  redirect(
    `/${params.locale}/${params.workspaceid}/chat?chatid=${params.chatid}`
  )
}
