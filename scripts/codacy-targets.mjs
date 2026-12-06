import { classifyChanges } from './hook-check-scope.mjs'

const STATIC_REVIEW_FILE = /^internal\/(?:audits|qa)\/.+\.(?:sarif|log|txt|csv|png|jpe?g|webp)$/u

function isUnsupportedReviewMetadata(path) {
  return STATIC_REVIEW_FILE.test(path) && !classifyChanges([path]).app
}

/** Explicit non-executable metadata has no supported Opengrep language. */
export function hasOpengrepTargets(paths) {
  return paths.some(path => path !== 'lara.lock' && !/\.(?:md|json)$/u.test(path)
    && !isUnsupportedReviewMetadata(path))
}

export function hasIncompleteOpengrepTargets(output) {
  return /Some files were skipped or only partially analyzed|Scan skipped:|Partially scanned:/u.test(output)
}
