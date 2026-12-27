interface Props {
  text: string;
  /** Every place where this part appears is marked. */
  part: string;
}

/** Text with a marked part, such as the input of a visitor inside a statement. */
export function Marked({ text, part }: Props) {
  if (!part) return text;
  return text.split(part).flatMap((piece, i) => (i === 0 ? [piece] : [<mark key={i}>{part}</mark>, piece]));
}
