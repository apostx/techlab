/** Writes elements and texts as an indented list, similar to the developer tools of a browser. */
export function outline(node: Node, depth = 0): string {
  const lines: string[] = [];
  for (const child of node.childNodes) {
    const indent = '  '.repeat(depth);
    if (child.nodeType === 3) {
      const text = child.textContent!.replace(/\s+/g, ' ').trim();
      if (text) lines.push(`${indent}“${text}”`);
    } else if (child.nodeType === 1) {
      const element = child as Element;
      lines.push([indent + element.localName, ...[...element.attributes].map(({ name, value }) => `${indent}  ${name} = ${value}`)].join('\n'));
      const inside = outline(element, depth + 1);
      if (inside) lines.push(inside);
    }
  }
  return lines.join('\n');
}
