import Link from "next/link"

export default function SetupPage() {
  return (
    <div className="flex h-full items-center justify-center px-6">
      <div className="w-full max-w-md space-y-6 rounded-lg border border-DEFAULT bg-background p-6">
        <div className="space-y-4">
          <div>Welcome to AI Chatbot!</div>
          <div>Click continue to start chatting.</div>
        </div>

        <Link
          href="/login"
          className="bg-primary text-primary-foreground inline-flex w-full items-center justify-center rounded-md px-4 py-2 text-sm font-medium hover:opacity-90"
        >
          Continue
        </Link>
      </div>
    </div>
  )
}
