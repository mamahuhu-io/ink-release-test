import type { ReactNode } from 'react'

interface AiConversationSessionLayoutProps {
  active: boolean
  conversationId: string
  header: ReactNode
  guidance: ReactNode
  panel: ReactNode
}

export function AiConversationSessionLayout(options: AiConversationSessionLayoutProps) {
  return (
    <div
      className={options.active ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}
      data-testid={`ai-workspace-session-${options.conversationId}`}
    >
      {options.header}
      {options.guidance}
      <div className="flex min-h-0 flex-1">
        {options.panel}
      </div>
    </div>
  )
}
