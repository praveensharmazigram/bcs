// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.15: a lead's voice recordings with a player, length, language, transcript and summary.
 * Used in the lead view (Voice tab) and in lead edit, so a recording can be heard while the lead is changed.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import { AudioBlob } from './MediaThumb';
import VoiceTranscript from './VoiceTranscript';
import { deleteVoice } from '../../db/repos/leads'; // v0.20
import { ConfirmDelete } from './LeadMedia'; // v0.20

const len = (s?: number) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '');

export default function VoiceList({ leadId, empty }: { leadId: string; empty?: string }) {
  const voice = useLiveQuery(() => db.voice.where('leadId').equals(leadId).sortBy('seq'), [leadId], []);
  if (!voice.length) return empty ? <p className="muted small center">{empty}</p> : null;
  return (
    <div className="timeline">
      {voice.map((v) => (
        <div key={v.id} className="note voice-card">
          {/* v0.15: <div className="mono small">{v.fileName}{v.durationSec ? ' · ' + len(v.durationSec) : ''}</div> */}
          {/* v0.20: with a delete button */}
          <div className="mono small voice-head"><span className="grow">{v.fileName}{v.durationSec ? ' · ' + len(v.durationSec) : ''}</span>
            <ConfirmDelete label={'Delete ' + v.fileName} title="Delete this voice note?" text={v.fileName + ' and its transcript are removed from this lead on every linked phone. This cannot be undone.'} onYes={() => deleteVoice(v.id)} /></div>
          <AudioBlob blob={v.blob} />
          <VoiceTranscript v={v} />
        </div>
      ))}
    </div>
  );
}
