import { createClient } from "@/lib/supabase/middleware"
import { i18nRouter } from "next-i18n-router"
import { NextResponse, type NextRequest } from "next/server"
import i18nConfig from "./i18nConfig"

export async function middleware(request: NextRequest) {
  const i18nResult = i18nRouter(request, i18nConfig)
  if (i18nResult) return i18nResult

  try {
    const { supabase, response } = createClient(request)

    const session = await supabase.auth.getSession()
    const pathname = request.nextUrl.pathname
    const pathSegments = pathname.split("/").filter(Boolean)
    const firstSegment = pathSegments[0] || ""
    const isLocaleRootPath =
      pathSegments.length === 1 && i18nConfig.locales.includes(firstSegment)
    const isRootPath = pathname === "/"
    const localePrefix = isLocaleRootPath ? `/${firstSegment}` : ""

    const redirectToChat =
      !!session.data.session && (isRootPath || isLocaleRootPath)

    if (redirectToChat) {
      const { data: homeWorkspace, error } = await supabase
        .from("workspaces")
        .select("*")
        .eq("user_id", session.data.session?.user.id)
        .eq("is_home", true)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle()

      if (error || !homeWorkspace) {
        return NextResponse.redirect(
          new URL(`${localePrefix}/setup`, request.url)
        )
      }

      return NextResponse.redirect(
        new URL(`${localePrefix}/${homeWorkspace.id}/chat`, request.url)
      )
    }

    return response
  } catch (e) {
    return NextResponse.next({
      request: {
        headers: request.headers
      }
    })
  }
}

export const config = {
  matcher: "/((?!api|static|.*\\..*|_next|auth).*)"
}
