// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.5: chips for details found in notes and voice transcripts. Tap one to use it, or use them all.
 * Facts that have no field of their own (budget, timeline, follow-up date) are shown as a line of text;
 * add a custom field named Budget, Timeline or Follow-up date in Settings and they fill it automatically.
 */
import type { CustomFieldDef } from '../../db/types';
import type { Detection } from '../../parse/noteDetector';
import { detectionLabel, showValue, FACT_LABELS } from '../../parse/noteDetector';
import { FIELD_LABELS } from '../../services/missing';

export default function NoteSuggestions({ dets, defs, onApply, title = 'Found in notes' }: {
  dets: Detection[];
  defs: CustomFieldDef[];
  onApply: (d: Detection[]) => void;
  title?: string;
}) {
  const fields = dets.filter((d) => !d.field.startsWith('fact.'));
  const facts = dets.filter((d) => d.field.startsWith('fact.'));
  if (!fields.length && !facts.length) return null;
  return (
    <div className="panel assist">
      <div className="row-between">
        <b>{title}</b>
        {fields.length > 1 && <button className="link" onClick={() => onApply(fields)}>Use all</button>}
      </div>
      <div className="chips">
        {fields.map((d) => (
          <button key={d.field} className={'chip ' + (d.confidence >= 0.75 ? 'ok' : '')} title={`From: "${d.evidence}"`} onClick={() => onApply([d])}>
            <span className="muted">{detectionLabel(d.field, defs, FIELD_LABELS)}:</span> {showValue(d.value)}
          </button>
        ))}
      </div>
      {facts.length > 0 && (
        <p className="muted small">Also noticed: {facts.map((f) => `${FACT_LABELS[f.field]} ${showValue(f.value)}`).join(' · ')}</p>
      )}
    </div>
  );
}
