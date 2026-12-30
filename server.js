const express = require('express');
const path = require('path');

const app = express();
app.use(express.json({limit: '2mb'}));
app.use(express.static(__dirname));

let rr = 0;
function geminiKeys(){ return String(process.env.GEMINI_KEYS || '').split(',').map(x=>x.trim()).filter(Boolean); }

app.get('/health', (_req,res)=>res.json({ok:true,service:'forge-astral'}));

app.post('/api/ask', async (req,res)=>{
  const {message, prompt, history=[], mode='auto'} = req.body || {};
  const text = String(message || prompt || '').trim();
  if(!text) return res.status(400).json({error:'message is required'});
  const keys = geminiKeys();
  if(!keys.length) return res.status(503).json({error:'GEMINI_KEYS is not configured on Render'});
  const key = keys[rr++ % keys.length];
  const contents = [...(Array.isArray(history)?history:[]).slice(-8).map(x=>({role:x.role==='assistant'?'model':'user',parts:[{text:String(x.text||'')}]})),{role:'user',parts:[{text}]}];
  const model = mode === 'fast' ? 'gemini-2.0-flash' : 'gemini-2.5-flash';
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({contents,generationConfig:{temperature:0.35,maxOutputTokens:1800}})});
    const j = await r.json();
    if(!r.ok) return res.status(r.status).json({error:j.error?.message || 'Gemini request failed'});
    const answer = j.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('') || 'No answer returned.';
    res.json({text:answer, provider:'gemini', model});
  } catch(e){ res.status(502).json({error:e.message}); }
});

const port = Number(process.env.PORT || 10000);
app.listen(port,'0.0.0.0',()=>console.log(`Forge listening on ${port}`));
