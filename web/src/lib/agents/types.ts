/**
 * Shared types for the multi-agent email workflow
 */

import { z } from 'zod';

// ============================================
// Zod Schemas for Structured AI Output
// ============================================

/**
 * Classification Schema - Used by Triage Agent
 * AI returns structured classification for each email
 */
export const ClassificationSchema = z.object({
  category: z.enum(['lead', 'vendor', 'support', 'other']).describe(
    'The category of the email: lead (sales/partnership inquiries), vendor (invoices/contracts), support (help requests/bugs), or other'
  ),
  confidence: z.number().min(0).max(1).describe(
    'Confidence score from 0 to 1'
  ),
  reasoning: z.string().describe(
    'Brief explanation of why this category was chosen'
  ),
});

export type ClassificationOutput = z.infer<typeof ClassificationSchema>;

/**
 * Task Output Schema - Used by Specialist Agents
 * AI returns structured task with suggested reply
 */
export const TaskOutputSchema = z.object({
  suggested_reply: z.string().describe(
    'The complete email reply to send, including greeting and signature'
  ),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).describe(
    'Priority level based on urgency and importance'
  ),
  tone: z.string().describe(
    'The tone used in the reply (e.g., professional, friendly, formal)'
  ),
  key_points: z.array(z.string()).describe(
    'Key points addressed in the reply'
  ),
});

export type TaskOutput = z.infer<typeof TaskOutputSchema>;

// ============================================
// TypeScript Types
// ============================================

export type EmailCategory = 'lead' | 'vendor' | 'support' | 'other';

export interface Email {
  id: string;
  thread_id: string;
  from_email: string;
  from_name: string;
  to_email: string;
  subject: string;
  snippet: string;
  body_text: string;
  body_html?: string;
  received_at: string;
  is_read: boolean;
  is_starred: boolean;
  labels: string[];
}

export interface ClassifiedEmail extends Email {
  category: EmailCategory;
  confidence: number;
}

export interface AgentResult {
  email: ClassifiedEmail;
  suggested_reply: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
}

export interface TriageResult {
  leads: ClassifiedEmail[];
  vendors: ClassifiedEmail[];
  support: ClassifiedEmail[];
  other: ClassifiedEmail[];
}

export interface EmailConciergeResult {
  tasks_created: number;
  by_category: {
    lead: number;
    vendor: number;
    support: number;
  };
  errors: string[];
}

// MCP tool response types (matching email-mcp server)
export interface ListEmailsResponse {
  emails: Email[];
  total: number;
  has_more: boolean;
}

export interface ClassifyEmailResponse {
  email_id: string;
  category: EmailCategory;
  confidence: number;
  reasoning: string;
}

export interface GenerateReplyResponse {
  draft: {
    id: string;
    email_id: string;
    to_email: string;
    subject: string;
    body_text: string;
    created_at: string;
    status: string;
  };
  original_email: {
    id: string;
    thread_id: string;
    from_name: string;
    from_email: string;
    subject: string;
  };
  tone: string;
  category_used: string;
  generated_at: string;
}
