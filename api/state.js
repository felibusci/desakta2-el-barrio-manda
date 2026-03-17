// ═══════════════════════════════════════════════════════════
//  El Barrio Manda — API de estado
//  Estado en memoria (persiste mientras la función esté warm)
// ═══════════════════════════════════════════════════════════

function defS() {
  return {
    showActive: false,
    displayMode: 'presencia',
    arrivals: [],
    barrioCount: {},
    votingOpen: false,
    cdTotal: 45, cdStart: 0,
    candidates: [],
    votes: {},
    voters: [],
    voteWinner: null,
    consagStep: -1,
    reactions: [],
    messages: [],
    approvedMsgs: [],
    lastUpdate: 0
  };
}

let S = defS();

export default function handler(req, res) {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  // ── GET: devolver estado actual ──
  if (req.method === 'GET') {
    return res.status(200).json(S);
  }

  // ── POST: aplicar acción atómica ──
  if (req.method === 'POST') {
    const { action, payload } = req.body || {};

    switch (action) {

      // ─── Acciones de USUARIO (atómicas, seguras ante concurrencia) ───

      case 'enter': {
        const { id, name, barrio } = payload;
        if (!S.arrivals.some(a => a.id === id)) {
          S.arrivals.push({ id, name, barrio, ts: Date.now() });
          if (S.arrivals.length > 300) S.arrivals = S.arrivals.slice(-300);
          S.barrioCount[barrio] = (S.barrioCount[barrio] || 0) + 1;
        }
        break;
      }

      case 'vote': {
        const { voterId, song } = payload;
        if (S.votingOpen && !S.voters.includes(voterId) && S.candidates.includes(song)) {
          S.votes[song] = (S.votes[song] || 0) + 1;
          S.voters.push(voterId);
        }
        break;
      }

      case 'react': {
        S.reactions.push({ emoji: payload.emoji, ts: Date.now() });
        if (S.reactions.length > 80) S.reactions = S.reactions.slice(-80);
        break;
      }

      case 'message': {
        const { id, name, barrio, text } = payload;
        S.messages.push({ id, name, barrio, text, ts: Date.now(), approved: false });
        if (S.messages.length > 100) S.messages = S.messages.slice(-100);
        break;
      }

      // ─── Acciones de ADMIN ───

      case 'approve_msg': {
        const idx = S.messages.findIndex(m => m.id === payload.msgId);
        if (idx >= 0) {
          const msg = S.messages.splice(idx, 1)[0];
          S.approvedMsgs.push({ name: msg.name, barrio: msg.barrio, text: msg.text, ts: Date.now() });
          if (S.approvedMsgs.length > 30) S.approvedMsgs = S.approvedMsgs.slice(-30);
        }
        break;
      }

      case 'reject_msg': {
        S.messages = S.messages.filter(m => m.id !== payload.msgId);
        break;
      }

      case 'admin_set': {
        // Merge parcial — para toggleShow, openVote, closeVote, setMode, etc.
        Object.assign(S, payload);
        break;
      }

      case 'clear_approved': {
        S.approvedMsgs = [];
        break;
      }

      case 'full_reset': {
        S = defS();
        break;
      }

      default:
        return res.status(400).json({ error: 'Unknown action: ' + action });
    }

    S.lastUpdate = Date.now();
    return res.status(200).json(S);
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
