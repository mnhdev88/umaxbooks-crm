/**
 * Canned SMS bodies the agent can drop into the composer (SmsConversation).
 *
 * Placeholders, filled in on insert by fillSmsTemplate():
 *   {FirstName}  the lead's first name (first word of leads.name)
 *   {AgentName}  the sending agent's profiles.full_name
 * A placeholder with no value is left as-is so the agent sees it and fills it in by
 * hand before sending. The text stays editable after insert.
 */
export interface SmsTemplate {
  id: string
  label: string
  body: string
}

export const SMS_TEMPLATES: SmsTemplate[] = [
  {
    id: 'scope-of-work',
    label: 'Scope of Work link',
    body:
      'Hi {FirstName}, this is {AgentName}. As discussed, here is the link to your Scope of Work. ' +
      'View the details in our secure portal at https://nda123.pages.dev and use your phone number to open your documents.\n' +
      'Please don’t reply you can , In case needed Reply on +1 (657) 220-6978\n' +
      'Reply STOP to opt out.',
  },
]

export function fillSmsTemplate(
  body: string,
  vars: { firstName?: string | null; agentName?: string | null }
): string {
  const firstName = (vars.firstName || '').trim().split(/\s+/)[0] || ''
  const agentName = (vars.agentName || '').trim()
  return body
    .replace(/\{FirstName\}/g, firstName || '{FirstName}')
    .replace(/\{AgentName\}/g, agentName || '{AgentName}')
}
