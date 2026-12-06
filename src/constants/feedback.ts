import { Bug, Chats as MessagesSquare, GitPullRequest, Lightbulb } from '@phosphor-icons/react'
import type { TranslationKey } from '../lib/i18n'
export const INK_DOCS_URL = import.meta.env.VITE_INK_DOCS_URL?.trim() ?? ''
export const INK_FIRST_LAUNCH_DOCS_URL = INK_DOCS_URL ? `${INK_DOCS_URL.replace(/\/$/, '')}/start/first-launch` : ''
export const INK_PRODUCT_BOARD_URL = import.meta.env.VITE_INK_FEEDBACK_URL?.trim() ?? ''
export const INK_GITHUB_DISCUSSIONS_URL = import.meta.env.VITE_INK_DISCUSSIONS_URL?.trim() ?? ''
export const INK_GITHUB_CONTRIBUTING_URL = import.meta.env.VITE_INK_CONTRIBUTING_URL?.trim() ?? ''
export const INK_GITHUB_ISSUES_URL = import.meta.env.VITE_INK_ISSUES_URL?.trim() ?? ''
export const INK_GITHUB_PULL_REQUESTS_URL = import.meta.env.VITE_INK_CONTRIBUTIONS_URL?.trim() ?? ''

export type ContributionTone = 'blue' | 'green' | 'yellow' | 'purple' | 'red'
export type ContributionIcon = typeof Lightbulb
export type ContributionAnalyticsAction =
  | 'feature_requests'
  | 'discussions'
  | 'pull_requests'
  | 'contributing_guide'
  | 'issues'
  | 'copy_diagnostics'

export interface ContributionLink {
  analyticsAction: ContributionAnalyticsAction
  ctaLabelKey: TranslationKey
  labelKey: TranslationKey
  url: string
}

export interface ContributionPath extends ContributionLink {
  titleKey: TranslationKey
  descriptionKey: TranslationKey
  icon: ContributionIcon
  tone: ContributionTone
  secondaryLink?: ContributionLink
}

export const CONTRIBUTION_ANALYTICS_EVENT = 'contribution_action_clicked'
export const CONTRIBUTION_ANALYTICS_SURFACE = 'contribute_dialog'

export const CONTRIBUTION_PATHS = [
  {
    analyticsAction: 'feature_requests',
    titleKey: 'feedback.featureRequests.title',
    descriptionKey: 'feedback.featureRequests.description',
    ctaLabelKey: 'feedback.featureRequests.cta',
    labelKey: 'feedback.featureRequests.linkLabel',
    url: INK_PRODUCT_BOARD_URL,
    icon: Lightbulb,
    tone: 'green',
  },
  {
    analyticsAction: 'discussions',
    titleKey: 'feedback.discussions.title',
    descriptionKey: 'feedback.discussions.description',
    ctaLabelKey: 'feedback.discussions.cta',
    labelKey: 'feedback.discussions.linkLabel',
    url: INK_GITHUB_DISCUSSIONS_URL,
    icon: MessagesSquare,
    tone: 'purple',
  },
  {
    analyticsAction: 'pull_requests',
    titleKey: 'feedback.contributeCode.title',
    descriptionKey: 'feedback.contributeCode.description',
    ctaLabelKey: 'feedback.contributeCode.cta',
    labelKey: 'feedback.contributeCode.linkLabel',
    url: INK_GITHUB_PULL_REQUESTS_URL,
    icon: GitPullRequest,
    tone: 'yellow',
    secondaryLink: {
      analyticsAction: 'contributing_guide',
      ctaLabelKey: 'feedback.contributingGuide.cta',
      labelKey: 'feedback.contributingGuide.linkLabel',
      url: INK_GITHUB_CONTRIBUTING_URL,
    },
  },
] satisfies ContributionPath[]

export const BUG_REPORT_PATH = {
  analyticsAction: 'issues',
  titleKey: 'feedback.reportBug.title',
  descriptionKey: 'feedback.reportBug.description',
  ctaLabelKey: 'feedback.reportBug.cta',
  labelKey: 'feedback.reportBug.linkLabel',
  url: INK_GITHUB_ISSUES_URL,
  icon: Bug,
  tone: 'red',
} satisfies ContributionPath
