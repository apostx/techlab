interface Props {
  text: string;
  /** Every place where one of these parts appears is marked. */
  parts: string[];
}

/** Text with marked parts, such as the input of a visitor inside a statement. */
export function Marked({ text, parts }: Props) {
  const patterns = parts.filter(Boolean).sort((a, b) => b.length - a.length).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (patterns.length === 0) return text;
  // With a group in the pattern, split() keeps the parts. They have the odd positions.
  return text.split(new RegExp(`(${patterns.join('|')})`)).map((piece, i) => (i % 2 === 1 ? <mark key={i}>{piece}</mark> : piece));
}
