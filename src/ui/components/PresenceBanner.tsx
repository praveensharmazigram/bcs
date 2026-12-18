// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// v0.6: tells this user when a teammate has the same lead open, and tells teammates about this user.
import { useEffect, useState } from 'react';
import { hub } from '../../sync/hub';

export default function PresenceBanner({ leadId, editing }: { leadId: string; editing?: boolean }) {
  const [, tick] = useState(0);
  useEffect(() => hub.subscribe(() => tick((n) => n + 1)), []);
  useEffect(() => {
    hub.setViewing(leadId);
    return () => hub.setViewing(null);
  }, [leadId]);
  const others = hub.othersOn(leadId);
  if (!others.length) return null;
  const names = others.map((p) => p.name).join(', ');
  return (
    <div className="presence">
      {names} {others.length === 1 ? 'has' : 'have'} this lead open too.{editing ? ' Your save keeps their changes and adds only the fields you changed.' : ' Changes appear here as they save them.'}
    </div>
  );
}
