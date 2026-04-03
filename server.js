import express from 'express';
import fetch from 'node-fetch';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json());
app.use(express.static('public'));

const GROQ_KEY   = process.env.GROQ_API_KEY;
const WALLET     = process.env.OWS_WALLET_NAME || 'my-agent';

async function parseCmd(text) {
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type':'application/json', 'Authorization':`Bearer ${GROQ_KEY}` },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile', temperature: 0,
      messages: [
        { role:'system', content:`Parse wallet commands to JSON only. No markdown.
Actions: balance={action,chain}, send={action,chain,to,amount,token}, address={action,chain}, unknown={action,reply}` },
        { role:'user', content: text }
      ]
    })
  });
  const d = await r.json();
  try { return JSON.parse(d.choices[0].message.content.trim()); }
  catch { return { action:'unknown', reply: d.choices[0].message.content }; }
}

app.get('/api/info', (req, res) => {
  try {
    const out = execSync(`ows wallet info ${WALLET} --json 2>/dev/null`, {encoding:'utf8'});
    res.json({ ok:true, wallet: JSON.parse(out) });
  } catch(e) { res.json({ ok:false, error:e.message }); }
});

app.post('/api/command', async (req, res) => {
  const { text } = req.body;
  const p = await parseCmd(text);

  if (p.action === 'balance' || p.action === 'address') {
    try {
      const out = execSync(`ows wallet info ${WALLET} --json 2>/dev/null`, {encoding:'utf8'});
      const info = JSON.parse(out);
      const acc = info.accounts?.find(a => a.chainType?.toLowerCase() === (p.chain||'evm'));
      return res.json({ reply: acc
        ? `📍 ${(p.chain||'evm').toUpperCase()} address:\n\`${acc.address}\``
        : `No ${p.chain} account found`, parsed:p });
    } catch(e) { return res.json({ reply:'⚠️ '+e.message, parsed:p }); }
  }

  if (p.action === 'send') {
    if (parseFloat(p.amount) > 0.1 && ['ETH','SOL'].includes(p.token))
      return res.json({ reply:`🚫 Policy blocked: max 0.1 ${p.token}/tx`, parsed:p, blocked:true });
    return res.json({
      reply:`✅ Intent parsed by AI → OWS would sign:\n• To: \`${p.to}\`\n• Amount: ${p.amount} ${p.token}\n• Chain: ${p.chain?.toUpperCase()}\n\n🔐 Private key never exposed.`,
      parsed:p, simulated:true
    });
  }

  res.json({ reply: p.reply || "Didn't understand.", parsed:p });
});

app.listen(3000, () => console.log('🚀 http://localhost:3000'));
