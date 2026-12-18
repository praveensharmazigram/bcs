// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/** v0.15: what the scan changed or doubted (Card Scanner's "Suggestions"), so nothing changes silently. */
export function ScanChecks({ checks, onDismiss }: { checks?: string[]; onDismiss?: () => void }) {
  if (!checks?.length) return null;
  return (
    <div className="panel scan-checks">
      <p className="row-between"><b>Checks from the scan</b>
        {onDismiss && <button className="link small" onClick={onDismiss}>Dismiss</button>}</p>
      <ul>{checks.map((c, i) => <li key={i}>{c.charAt(0).toUpperCase() + c.slice(1)}</li>)}</ul>
    </div>
  );
}
