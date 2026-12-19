/** Renders a bullet string, turning **double-asterisk** spans into <strong>. */
export function RichText({ text }: { text: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g); // odd indexes are the bolded spans
  return <>{parts.map((p, i) => (i % 2 ? <strong key={i}>{p}</strong> : p))}</>;
}
