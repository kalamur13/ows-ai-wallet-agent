# OWS AI Wallet Agent

A simple interface where users control their crypto wallet using plain English commands.

Type "send 0.01 ETH to 0x..." or "check my balance on Solana" — the AI parses the intent and OWS executes the transaction without ever exposing the private key.

## Features
- Natural language crypto commands
- Keyless agent signing via OWS
- Policy rules cap max spend per transaction
- AI can act but never drain the wallet

## Setup

1. Clone the repo
2. Run `npm install`
3. Get a Groq API key → console.groq.com
4. Set environment variables:

\`\`\`bash
export GROQ_API_KEY="your_groq_key_here"
export OWS_WALLET_NAME="my-agent"
node server.js
\`\`\`

5. Open `http://localhost:3000`

## Built With
- [OWS](https://ows.network) — secure, keyless agent signing
- [Groq](https://groq.com) — fast AI inference
