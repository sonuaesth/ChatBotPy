import { Database } from "@/supabase/types"
import { createServerClient } from "@supabase/ssr"
import { IconArrowRight } from "@tabler/icons-react"
import Link from "next/link"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"

interface HomePageProps {
  params: {
    locale: string
  }
}

export default async function HomePage({ params: { locale } }: HomePageProps) {
  const cookieStore = cookies()
  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return cookieStore.get(name)?.value
        }
      }
    }
  )

  const session = (await supabase.auth.getSession()).data.session
  if (session) {
    const { data: homeWorkspace } = await supabase
      .from("workspaces")
      .select("*")
      .eq("user_id", session.user.id)
      .eq("is_home", true)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle()

    if (homeWorkspace) {
      redirect(`/${locale}/${homeWorkspace.id}/chat`)
    }

    redirect(`/${locale}/setup`)
  }

  return (
    <div className="flex size-full flex-col items-center justify-center">
      <div className="mt-2 text-4xl font-bold">AI Chatbot</div>

      <Link
        className="mt-4 flex w-[200px] items-center justify-center rounded-md bg-blue-500 p-2 font-semibold"
        href="/login"
      >
        Start Chatting
        <IconArrowRight className="ml-1" size={20} />
      </Link>
    </div>
  )
}
