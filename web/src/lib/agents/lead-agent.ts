/**
 * Lead Agent - Crafts professional sales/partnership responses using AI
 *
 * Uses AI SDK's generateObject with Zod schema for structured reply output
 */

import { generateObject } from 'ai';
import { openai } from '@ai-sdk/openai';
import { TaskOutputSchema, type ClassifiedEmail, type AgentResult } from './types';

const LEAD_REPLY_PROMPT = `You are a professional sales and business development specialist.
Generate a warm, professional reply to this lead/sales inquiry email.

Your response should:
- Be friendly yet professional
- Show genuine interest in their needs
- Propose a clear next step (usually a call or meeting)
- Be concise (under 150 words)
- Include appropriate greeting using their first name if available

EMAIL DETAILS:
From: {from_name} <{from_email}>
Subject: {subject}
Body:
{body_text}

Generate a complete email reply with appropriate priority level.`;

/**
 * Run the Lead Agent to craft a response using AI
 */
export async function runLeadAgent(email: ClassifiedEmail): Promise<AgentResult> {
  console.log(`[LeadAgent] Generating reply for lead from ${email.from_email}: ${email.subject}`);

  try {
    const prompt = LEAD_REPLY_PROMPT
      .replace('{from_name}', email.from_name || 'there')
      .replace('{from_email}', email.from_email)
      .replace('{subject}', email.subject)
      .replace('{body_text}', email.body_text.slice(0, 2000));

    const { object } = await generateObject({
      model: openai('gpt-4o-mini'),
      schema: TaskOutputSchema,
      prompt,
    });

    console.log(`[LeadAgent] Generated ${object.priority} priority reply with ${object.key_points.length} key points`);

    return {
      email,
      suggested_reply: object.suggested_reply,
      priority: object.priority,
    };
  } catch (error) {
    console.error(`[LeadAgent] Failed to generate reply:`, error);

    // Fallback response
    const firstName = email.from_name?.split(' ')[0] || 'there';
    return {
      email,
      suggested_reply: `Hi ${firstName},

Thank you for reaching out! I'd love to learn more about your needs and how we can help.

Are you available for a quick call this week to discuss further?

Looking forward to connecting!

Best regards`,
      priority: 'medium',
    };
  }
}
