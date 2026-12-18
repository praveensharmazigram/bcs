// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/** v0.15: Settings › Lead form › Lead Source rules. Each source sets Quality and Lead Status when they are left empty. */
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import type { SourceRule } from '../../db/types';
import { saveSettings } from '../../services/settings';
import { editPicklist } from '../../sync/lists';
import { CARD_SCANNER_RULES } from '../../services/sourceRules';

export function SourceRulesEditor({ rules }: { rules: SourceRule[] }) {
  const picklists = useLiveQuery(() => db.picklists.toArray(), [], []);
  const pl = (k: string) => picklists.find((p) => p.key === k)?.values ?? [];
  const save = (next: SourceRule[]) => saveSettings({ sourceRules: next });
  const change = (i: number, patch: Partial<SourceRule>) => save(rules.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  /** Load the Card Scanner table and add its values to the dropdowns, so they can be picked on a lead. */
  async function loadPreset() {
    if (rules.length && !confirm('Replace your Lead Source rules with the Card Scanner table (21 sources)?')) return;
    await save(CARD_SCANNER_RULES.map((r) => ({ ...r })));
    const add = async (key: string, vals: string[]) => {
      const p = await db.picklists.get(key);
      const have = p?.values ?? [];
      const extra = vals.filter((v) => !have.some((h) => h.toLowerCase() === v.toLowerCase()));
      if (extra.length) await db.picklists.put(editPicklist(p ?? { key, values: [] }, [...have, ...extra]));
    };
    await add('source', CARD_SCANNER_RULES.map((r) => r.source));
    await add('leadQuality', [...new Set(CARD_SCANNER_RULES.map((r) => r.quality))]);
    await add('status', [...new Set(CARD_SCANNER_RULES.map((r) => r.status))]);
  }

  return (
    <div className="src-rules">
      <p className="muted small">When a lead has this Lead Source and its Quality or Status is empty, they are filled in on save and in the Zoho file. Values you pick on a lead always win.</p>
      <datalist id="dl-source">{pl('source').map((v) => <option key={v} value={v} />)}</datalist>
      <datalist id="dl-quality">{pl('leadQuality').map((v) => <option key={v} value={v} />)}</datalist>
      <datalist id="dl-status">{pl('status').map((v) => <option key={v} value={v} />)}</datalist>
      {rules.length > 0 && (
        <div className="src-rule head small muted"><span>Lead Source</span><span>Quality</span><span>Lead Status</span><span /></div>
      )}
      {rules.map((r, i) => (
        <div key={i + '|' + r.source} className="src-rule">
          <input list="dl-source" aria-label="Lead Source" defaultValue={r.source} onBlur={(e) => e.target.value !== r.source && change(i, { source: e.target.value.trim() })} />
          <input list="dl-quality" aria-label="Quality" defaultValue={r.quality} onBlur={(e) => e.target.value !== r.quality && change(i, { quality: e.target.value.trim() })} />
          <input list="dl-status" aria-label="Lead Status" defaultValue={r.status} onBlur={(e) => e.target.value !== r.status && change(i, { status: e.target.value.trim() })} />
          <button className="btn sm" aria-label="Remove rule" onClick={() => save(rules.filter((_, j) => j !== i))}>✕</button>
        </div>
      ))}
      <div className="actions">
        <button className="btn sm" onClick={() => save([...rules, { source: '', quality: '', status: '' }])}>＋ Add rule</button>
        <button className="btn sm" onClick={() => void loadPreset()}>Load Card Scanner table</button>
      </div>
    </div>
  );
}
