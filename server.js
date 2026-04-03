import express from 'express';
import fetch from 'node-fetch';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json());
app.use(express.static('public'));

const GROQ_KEY = process.env.GROQ_API_KEY;
const WALLET   = process.env.OWS_WALLET_NAME || 'my-agent';

function getWalletAddresses() {
  const out = execSync('ows wallet list', { encoding: 'utf8' });
  const addresses = {};
  for (const line of out.split('\n')) {
    if (!line.includes('→')) continue;
    const addr = line.split('→')[1].trim();
    if (line.includes('ethereum') || line.includes('eip155')) addresses['evm'] = addr;
    else if (line.includes('solana')) addresses['solana'] = addr;
    else if (line.includes('bitcoin')) addresses['bitcoin'] = addr;
    else if (line.includes('cosmos')) addresses['cosmos'] = addr;
    else if (line.includes('tron')) addresses['tron'] = addr;
    else if (line.includes('ton')) addresses['ton'] = addr;
    else if (line.includes('filecoin')) addresses['filecoin'] = addr;
    else if (line.includes('sui')) addresses['sui'] = addr;
  }
  return addresses;
}

async function parseCmd(text) {
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${GROQ_KEY}` },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile', temperature: 0,
      messages: [
        { role: 'system', content: 'Parse wallet commands to JSON only. No markdown. Actions: balance={action,chain}, send={action,chain,to,amount,token}, address={action,chain}, unknown={action,reply}' },
        { role: 'user', content: text }
      ]
    })
  });
  const d = await r.json();
  try { return JSON.parse(d.choices[0].message.content.trim()); }
  catch { return { action: 'unknown', reply: d.choices[0].message.content }; }
}

app.get('/api/info', (req, res) => {
  try {
    res.json({ ok: true, wallet: getWalletAddresses() });
  } catch(e) { res.json({ ok: false, error: e.message }); }
});

app.post('/api/command', async (req, res) => {
  const { text } = req.body;
  const p = await parseCmd(text);

  if (p.action === 'balance' || p.action === 'address') {
    try {
      const addresses = getWalletAddresses();
      const chain = (p.chain || 'evm').toLowerCase();
      const addr = addresses[chain] || addresses['evm'];
      if (addr) {
        return res.json({ reply: `📍 ${chain.toUpperCase()} address:\n\`${addr}\``, parsed: p });
      }
      const all = Object.entries(addresses).map(([c,a]) => `• ${c.toUpperCase()}: \`${a}\``).join('\n');
      return res.json({ reply: `🗂 All addresses:\n${all}`, parsed: p });
    } catch(e) { return res.json({ reply: '⚠️ ' + e.message, parsed: p }); }
  }

  if (p.action === 'send') {
    if (parseFloat(p.amount) > 0.1 && ['ETH','SOL'].includes(p.token))
      return res.json({ reply: `🚫 Policy blocked: max 0.1 ${p.token}/tx`, parsed: p, blocked: true });
    return res.json({
      reply: `✅ Intent parsed → OWS would sign:\n• To: \`${p.to}\`\n• Amount: ${p.amount} ${p.token}\n• Chain: ${p.chain?.toUpperCase()}\n\n🔐 Private key never exposed.`,
      parsed: p, simulated: true
    });
  }

  res.json({ reply: p.reply || "Didn't understand.", parsed: p });
});

app.listen(3000, () => console.log('🚀 http://localhost:3000'));
