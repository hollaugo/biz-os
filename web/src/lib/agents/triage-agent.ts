/**
 * Triage Agent - Routes emails to specialized agents based on AI classification
 *
 * Uses AI SDK's generateObject with Zod schema for structured classification output
 */

import { generateObject } from 'ai';
import { openai } from '@ai-sdk/openai';
import {
  ClassificationSchema,
  type Email,
  type ClassifiedEmail,
  type TriageResult,
  type EmailCategory,
} from './types';

const CLASSIFICATION_PROMPT = `You are an email classification expert. Analyze the following email and classify it into one of these categories:

- **lead**: Sales inquiries, partnership opportunities, demo requests, pricing questions, business development
- **vendor**: Invoices, receipts, contracts, renewals, payments, subscriptions, vendor communications
- **support**: Help requests, bug reports, technical issues, how-to questions, complaints, support tickets
- **other**: Newsletters, notifications, automated messages, spam, or anything that doesn't fit above

Consider the sender, subject line, and body content when classifying.

EMAIL DETAILS:
From: {from_name} <{from_email}>
Subject: {subject}
Body:
{body_text}

Classify this email with a confidence score and brief reasoning.`;

/**
 * Classify a single email using AI with structured output
 */
async function classifyEmail(email: Email): Promise<ClassifiedEmail> {
  try {
    const prompt = CLASSIFICATION_PROMPT
      .replace('{from_name}', email.from_name || 'Unknown')
      .replace('{from_email}', email.from_email)
      .replace('{subject}', email.subject)
      .replace('{body_text}', email.body_text.slice(0, 2000)); // Limit body length

    console.log(`[TriageAgent] Classifying email: ${email.subject}`);

    const { object } = await generateObject({
      model: openai('gpt-4o-mini'),
      schema: ClassificationSchema,
      prompt,
    });

    console.log(`[TriageAgent] Classified as ${object.category} (${object.confidence.toFixed(2)}): ${object.reasoning}`);

    return {
      ...email,
      category: object.category as EmailCategory,
      confidence: object.confidence,
    };
  } catch (error) {
    console.error(`[TriageAgent] Classification failed for ${email.id}:`, error);
    // Default to 'other' on error
    return {
      ...email,
      category: 'other',
      confidence: 0,
    };
  }
}

/**
 * Run the Triage Agent to classify and group emails
 */
export async function runTriageAgent(emails: Email[]): Promise<TriageResult> {
  const result: TriageResult = {
    leads: [],
    vendors: [],
    support: [],
    other: [],
  };

  console.log(`[TriageAgent] Classifying ${emails.length} emails...`);

  // Classify each email using AI
  for (const email of emails) {
    const classified = await classifyEmail(email);

    switch (classified.category) {
      case 'lead':
        result.leads.push(classified);
        break;
      case 'vendor':
        result.vendors.push(classified);
        break;
      case 'support':
        result.support.push(classified);
        break;
      default:
        result.other.push(classified);
    }
  }

  console.log(
    `[TriageAgent] Classification complete: ` +
      `${result.leads.length} leads, ${result.vendors.length} vendors, ` +
      `${result.support.length} support, ${result.other.length} other`
  );

  return result;
}
