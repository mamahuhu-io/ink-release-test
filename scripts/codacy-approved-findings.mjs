import { createHash } from 'node:crypto'

function matchesApproval(approval, file, message, identity) {
  return approval.path === identity.path
    && approval.sha256 === identity.sha256
    && approval.line === message.line
    && approval.rule === message.ruleId
    && approval.message === message.message
    && Date.parse(approval.expires) > identity.now
    && typeof file.source === 'string'
    && message.fatal !== true
}

function fileIdentity(file, root, now) {
  return {
    path: file.filePath?.startsWith(`${root}/`) ? file.filePath.slice(root.length + 1) : '',
    sha256: createHash('sha256').update(file.source ?? '').digest('hex'),
    now,
  }
}

/** Only the owner-approved exact file revision, diagnostic and time window qualify. */
export function applyApprovedFindings(report, root, approvals, now = Date.now()) {
  let approved = 0
  const reviewed = report.map(file => {
    const identity = fileIdentity(file, root, now)
    const messages = (file.messages ?? []).filter(message => {
      const accepted = approvals.some(approval => !approval.tool && matchesApproval(approval, file, message, identity))
      if (accepted) approved += 1
      return !accepted
    })
    return { ...file, messages }
  })
  return { report: reviewed, approved }
}

/** Sources must come from the changed-file manifest, never an analyzer-supplied path. */
export function applyApprovedSarifFailures(failures, root, approvals, sources, now = Date.now()) {
  let approved = 0
  const reviewed = failures.filter(finding => {
    const file = { filePath: finding.path, source: sources.get(finding.path) }
    const message = { line: finding.line, ruleId: finding.rule, message: finding.message }
    const identity = fileIdentity(file, root, now)
    const accepted = approvals.some(approval => typeof approval.tool === 'string'
      && approval.tool === finding.tool && matchesApproval(approval, file, message, identity))
    if (accepted) approved += 1
    return !accepted
  })
  return { failures: reviewed, approved }
}
