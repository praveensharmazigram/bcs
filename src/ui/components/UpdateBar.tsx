// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/** v0.35: a small bar while a newer version is fetched; the app restarts into it by itself */
import { useEffect, useState } from 'react';
import { onUpdateState, updateState } from '../../services/update';

export default function UpdateBar() {
  const [s, setS] = useState(updateState());
  useEffect(() => onUpdateState(setS), []);
  if (!s.updating) return null;
  return <div className="update-bar" role="status">Updating BCS to v{s.to}… it restarts by itself</div>;
}
