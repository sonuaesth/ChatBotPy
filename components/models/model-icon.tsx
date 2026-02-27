import { cn } from "@/lib/utils"
import { ModelProvider } from "@/types"
import { IconSparkles } from "@tabler/icons-react"
import { FC, HTMLAttributes } from "react"

interface ModelIconProps extends HTMLAttributes<HTMLDivElement> {
  provider: ModelProvider
  height: number
  width: number
}

export const ModelIcon: FC<ModelIconProps> = ({
  provider,
  height,
  width,
  ...props
}) => {
  const labelMap: Record<ModelProvider, string> = {
    openai: "O",
    mistral: "M",
    groq: "G",
    anthropic: "A",
    google: "G",
    perplexity: "P",
    openrouter: "R",
    ollama: "L",
    azure: "Z",
    custom: "C"
  }

  const label = labelMap[provider as ModelProvider]
  if (!label) return <IconSparkles size={width} />

  return (
    <div
      className={cn(
        "bg-muted text-foreground flex items-center justify-center rounded-sm border border-DEFAULT font-semibold",
        props.className
      )}
      style={{
        width,
        height,
        fontSize: Math.max(10, Math.floor(width * 0.45))
      }}
    >
      {label}
    </div>
  )
}
