'use client';

import * as React from 'react';

function renderInlineFormatting(line: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const regex = /(\*[^*\n]+\*|_[^_\n]+_)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold">
          {token.slice(1, -1)}
        </strong>
      );
    } else if (token.startsWith('_') && token.endsWith('_')) {
      nodes.push(
        <em key={`${keyPrefix}-i-${idx}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = match.index + token.length;
    idx += 1;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }
  return nodes;
}

export function WhatsAppPreview({ text }: { text: string }) {
  const segments = text.split(/(```[\s\S]*?```)/g);

  return (
    <div className="rounded-lg border border-line bg-subtle p-3">
      <div className="ml-auto max-w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-xs leading-relaxed text-ink shadow-xs">
        {segments.map((seg, sIdx) => {
          if (seg.startsWith('```') && seg.endsWith('```')) {
            const inner = seg.slice(3, -3).replace(/^\n|\n$/g, '');
            return (
              <pre
                key={`mono-${sIdx}`}
                className="my-1.5 overflow-x-auto rounded bg-subtle p-2 font-mono text-[11px] leading-snug text-ink"
              >
                {inner}
              </pre>
            );
          }
          const lines = seg.split('\n');
          return (
            <React.Fragment key={`txt-${sIdx}`}>
              {lines.map((line, lIdx) => (
                <React.Fragment key={`l-${sIdx}-${lIdx}`}>
                  {renderInlineFormatting(line, `${sIdx}-${lIdx}`)}
                  {lIdx < lines.length - 1 && <br />}
                </React.Fragment>
              ))}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
