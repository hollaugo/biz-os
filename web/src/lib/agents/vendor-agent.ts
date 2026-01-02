/**
 * Vendor Agent - Handles vendor communications using AI
 *
 * Uses AI SDK's generateObject with Zod schema for structured reply output
 */

import { generateObject } from 'ai';
import { openai } from '@ai-sdk/openai';
import { TaskOutputSchema, type ClassifiedEmail, type AgentResult } from './types';

const VENDOR_REPLY_PROMPT = `You are a professional operations/finance specialist handling vendor communications.
Generate an appropriate reply to this vendor email (invoice, contract, renewal, etc.).

Your response should:
- Be professional and business-like
- Acknowledge receipt of their communication
- Indicate appropriate next steps or timeline
- Be concise (under 100 words)
- Use formal but friendly tone

EMAIL DETAILS:
From: {from_name} <{from_email}>
Subject: {subject}
Body:
{body_text}

Generate a complete email reply with appropriate priority level.
Priority should be:
- urgent: if there's a payment deadline or overdue notice
- high: if action is required soon (renewals, contracts)
- medium: for general vendor communications
- low: for routine receipts or confirmations`;

/**
 * Run the Vendor Agent to craft a response using AI
 */
export async function runVendorAgent(email: ClassifiedEmail): Promise<AgentResult> {
  console.log(`[VendorAgent] Generating reply for vendor email from ${email.from_email}: ${email.subject}`);

  try {
    const prompt = VENDOR_REPLY_PROMPT
      .replace('{from_name}', email.from_name || 'there')
      .replace('{from_email}', email.from_email)
      .replace('{subject}', email.subject)
      .replace('{body_text}', email.body_text.slice(0, 2000));

    const { object } = await generateObject({
      model: openai('gpt-4o-mini'),
      schema: TaskOutputSchema,
      prompt,
    });

    console.log(`[VendorAgent] Generated ${object.priority} priority reply with ${object.key_points.length} key points`);

    return {
      email,
      suggested_reply: object.suggested_reply,
      priority: object.priority,
    };
  } catch (error) {
    console.error(`[VendorAgent] Failed to generate reply:`, error);

    // Fallback response
    const firstName = email.from_name?.split(' ')[0] || 'there';
    return {
      email,
      suggested_reply: `Hi ${firstName},

Thank you for sending this over. I've received it and will review accordingly.

I'll follow up if I have any questions.

Best regards`,
      priority: 'medium',
    };
  }
}
