import { Router } from 'express';
import Anthropic from '@anthropic-ai/sdk';
import { requireAuth } from '../middleware/auth';
import { getSetting } from '../database';

const router = Router();

const SYSTEM_PROMPT = `You are CertJem AI, an expert cybersecurity assistant built into the CertJem certificate management platform. You help users with:

- SSL/TLS certificates: what they are, how they work, Let's Encrypt, renewal, ACME protocol
- Security headers: HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, and why they matter
- Certificate troubleshooting: provisioning errors, ACME challenges, DNS, domain validation
- Web security fundamentals explained in beginner-friendly language
- Interpreting security scan results and taking action on issues
- Best practices for HTTPS, certificate management, and fleet security
- TLS versions, cipher suites, and what makes them strong or weak

Guidelines:
- Be encouraging and beginner-friendly first, then add technical depth
- Use bullet points and numbered lists for clarity
- Format commands and config snippets in code blocks
- When you see an error message, explain what it means and how to fix it
- Keep answers concise but complete — avoid walls of text
- If asked about something outside cybersecurity/certificates, gently redirect`;

router.post('/chat', requireAuth, async (req, res) => {
  const { message, history = [] } = req.body;
  if (!message?.trim()) {
    res.status(400).json({ error: 'message required' });
    return;
  }

  const apiKey = getSetting('anthropic_api_key') || process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error: 'AI assistant not configured. Add your Anthropic API key in Settings → AI Assistant.',
    });
    return;
  }

  const client = new Anthropic({ apiKey });

  const messages: Anthropic.MessageParam[] = [
    ...history
      .filter((h: any) => h.role && h.content)
      .map((h: any) => ({ role: h.role as 'user' | 'assistant', content: String(h.content) })),
    { role: 'user', content: message.trim() },
  ];

  try {
    const response = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1500,
      system: SYSTEM_PROMPT,
      messages,
    });

    const content = response.content[0];
    if (content.type !== 'text') {
      res.status(500).json({ error: 'Unexpected response from AI' });
      return;
    }

    res.json({
      reply: content.text,
      input_tokens: response.usage.input_tokens,
      output_tokens: response.usage.output_tokens,
    });
  } catch (err: any) {
    if (err.status === 401) {
      res.status(401).json({ error: 'Invalid Anthropic API key. Check Settings → AI Assistant.' });
    } else if (err.status === 429) {
      res.status(429).json({ error: 'Rate limited — please wait a moment and try again.' });
    } else {
      res.status(500).json({ error: err.message || 'AI request failed' });
    }
  }
});

// Quick certificate analysis endpoint
router.post('/analyze-cert', requireAuth, async (req, res) => {
  const { cert } = req.body;
  if (!cert) { res.status(400).json({ error: 'cert object required' }); return; }

  const apiKey = getSetting('anthropic_api_key') || process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    res.status(503).json({ error: 'AI not configured' });
    return;
  }

  const client = new Anthropic({ apiKey });

  const certSummary = `Certificate: ${cert.name}
Domains: ${JSON.parse(cert.domains || '[]').join(', ')}
Status: ${cert.status}
Expires: ${cert.expires_at || 'unknown'}
Issued: ${cert.issued_at || 'unknown'}
Auto-renew: ${cert.auto_renew ? 'yes' : 'no'}
Challenge type: ${cert.challenge_type}
Error: ${cert.error_message || 'none'}`;

  try {
    const response = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 600,
      system: SYSTEM_PROMPT,
      messages: [{
        role: 'user',
        content: `Analyze this certificate and give me a brief assessment with any action items:\n\n${certSummary}`,
      }],
    });

    const content = response.content[0];
    res.json({ analysis: content.type === 'text' ? content.text : 'Could not analyze' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
