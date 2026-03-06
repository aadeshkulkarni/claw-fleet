import OpenAI from 'openai';
import type { DraftEmailInput, DraftEmailOutput } from '@clawfleet/shared';
import { logger } from '../logger';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export async function draftEmail(input: DraftEmailInput): Promise<DraftEmailOutput> {
  const systemPrompt = `You are an email drafting assistant. Generate a professional email based on the user's request. Return ONLY valid JSON with the structure: {"subject": "...", "body": "..."}`;

  const userPrompt = buildPrompt(input);

  logger.info(`Drafting email for recipient: ${input.recipient || 'unspecified'}`);

  try {
    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.7,
      response_format: { type: 'json_object' },
    });

    const raw = completion.choices[0]?.message?.content || '{}';
    const parsed = JSON.parse(raw);

    return {
      subject: parsed.subject || 'No subject',
      body: parsed.body || '',
      optional_variants: parsed.variants,
    };
  } catch (err: any) {
    logger.error('OpenAI call failed, using fallback', err);
    return fallbackDraft(input);
  }
}

function buildPrompt(input: DraftEmailInput): string {
  let prompt = `Draft an email`;
  if (input.recipient) prompt += ` to ${input.recipient}`;
  if (input.tone) prompt += ` in a ${input.tone} tone`;
  prompt += `.\n\nContext: ${input.prompt_context}`;
  if (input.bullets?.length) {
    prompt += `\n\nKey points:\n${input.bullets.map((b) => `- ${b}`).join('\n')}`;
  }
  if (input.constraints) prompt += `\n\nConstraints: ${input.constraints}`;
  return prompt;
}

function fallbackDraft(input: DraftEmailInput): DraftEmailOutput {
  return {
    subject: `Re: ${input.prompt_context.substring(0, 50)}`,
    body: `Hi ${input.recipient || 'there'},\n\n${input.prompt_context}\n\nBest regards`,
  };
}
