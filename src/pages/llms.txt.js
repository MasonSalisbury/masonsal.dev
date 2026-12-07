// /llms.txt: a plain-text index of the site for agents (see src/agent-text.js).
import { siteIndex } from '../agent-text.js';

export function GET({ site }) {
  return new Response(siteIndex(site), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}