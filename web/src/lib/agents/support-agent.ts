/**
 * Support Agent - Handles support and help requests using AI
 *
 * Uses AI SDK's generateObject with Zod schema for structured reply output
 */

import { generateObject } from 'ai';
import { openai } from '@ai-sdk/openai';
import { TaskOutputSchema, type ClassifiedEmail, type AgentResult } from './types';

const SUPPORT_REPLY_PROMPT = `You are a friendly and helpful customer support specialist.
Generate a helpful reply to this support request/question.

Your response should:
- Be empathetic and helpful
- Acknowledge their issue or question
- Provide helpful information or ask clarifying questions
- Set appropriate expectations for resolution
- Be concise but thorough (under 150 words)
- Use a friendly, supportive tone

EMAIL DETAILS:
From: {from_name} <{from_email}>
Subject: {subject}
Body:
{body_text}

Generate a complete email reply with appropriate priority level.
Priority should be:
- urgent: if service is down, user is blocked, or critical issue
- high: if there's a bug or significant problem affecting work
- medium: for general questions or minor issues
- low: for feature requests or nice-to-have questions`;

/**
 * Run the Support Agent to craft a response using AI
 */
export async function runSupportAgent(email: ClassifiedEmail): Promise<AgentResult> {
  console.log(`[SupportAgent] Generating reply for support request from ${email.from_email}: ${email.subject}`);

  try {
    const prompt = SUPPORT_REPLY_PROMPT
      .replace('{from_name}', email.from_name || 'there')
      .replace('{from_email}', email.from_email)
      .replace('{subject}', email.subject)
      .replace('{body_text}', email.body_text.slice(0, 2000));

    const { object } = await generateObject({
      model: openai('gpt-4o-mini'),
      schema: TaskOutputSchema,
      prompt,
    });

    console.log(`[SupportAgent] Generated ${object.priority} priority reply with ${object.key_points.length} key points`);

    return {
      email,
      suggested_reply: object.suggested_reply,
      priority: object.priority,
    };
  } catch (error) {
    console.error(`[SupportAgent] Failed to generate reply:`, error);

    // Fallback response
    const firstName = email.from_name?.split(' ')[0] || 'there';
    return {
      email,
      suggested_reply: `Hi ${firstName},

Thank you for reaching out! I've received your message and am looking into this.

I'll get back to you with a helpful response as soon as possible.

Thanks for your patience!

Best regards`,
      priority: 'medium',
    };
  }
}
